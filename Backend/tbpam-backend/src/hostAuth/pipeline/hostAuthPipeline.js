import { initReady } from '../../config/db.js';
import { hostAuthConfig } from '../config/hostAuthConfig.js';
import { parseBySource } from '../parsers/parserRegistry.js';
import { normalizeHostAuthEvent, buildRawFingerprint } from '../normalizer/hostAuthNormalizer.js';
import { hostAuthRepository } from '../repository/hostAuthRepository.js';
import { correlationService } from '../correlation/correlationService.js';
import { bypassAlertService } from '../alerts/bypassAlertService.js';

/**
 * Async bounded queue for non-blocking log ingestion.
 */
class AsyncJobQueue {
    constructor({ maxSize, concurrency, handler }) {
        this.maxSize = maxSize;
        this.concurrency = concurrency;
        this.handler = handler;
        this.queue = [];
        this.active = 0;
        this.dropped = 0;
        this.processed = 0;
        this.errors = 0;
    }

    enqueue(job) {
        if (this.queue.length >= this.maxSize) {
            this.dropped += 1;
            if (this.dropped === 1 || this.dropped % 100 === 0) {
                console.warn('[HostAuth][Queue] backpressure — dropping messages', {
                    dropped: this.dropped,
                    queueSize: this.queue.length,
                });
            }
            return false;
        }
        this.queue.push(job);
        this._pump();
        return true;
    }

    _pump() {
        while (this.active < this.concurrency && this.queue.length > 0) {
            const job = this.queue.shift();
            this.active += 1;
            Promise.resolve()
                .then(() => this.handler(job))
                .catch((err) => {
                    this.errors += 1;
                    console.error('[HostAuth][Queue] job failed:', err.message);
                })
                .finally(() => {
                    this.active -= 1;
                    this.processed += 1;
                    this._pump();
                });
        }
    }

    stats() {
        return {
            queueSize: this.queue.length,
            active: this.active,
            processed: this.processed,
            dropped: this.dropped,
            errors: this.errors,
        };
    }
}

let jobQueue = null;

const processIngestJob = async (job) => {
    await initReady;

    const {
        sourceOs,
        collectorType,
        payload,
        receivedAt = new Date(),
    } = job;

    const rawMessage = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const rawFingerprint = buildRawFingerprint(sourceOs, collectorType, rawMessage);

    const rawLog = await hostAuthRepository.insertRawLog({
        sourceOs,
        collectorType,
        rawMessage,
        rawPayload: typeof payload === 'object' ? payload : { message: rawMessage },
        parseStatus: 'pending',
        ingestFingerprint: rawFingerprint,
    });

    if (!rawLog) {
        return { status: 'duplicate_raw' };
    }

    const parsed = parseBySource(sourceOs, collectorType, payload, receivedAt);
    if (!parsed.ok) {
        await hostAuthRepository.updateRawLogStatus(rawLog.id, 'failed', parsed.error);
        return { status: 'parse_failed', error: parsed.error };
    }

    const normalized = normalizeHostAuthEvent(parsed);
    if (!normalized.ok) {
        await hostAuthRepository.updateRawLogStatus(rawLog.id, 'failed', normalized.reason);
        return { status: 'normalize_failed', error: normalized.reason };
    }

    if (normalized.skip) {
        await hostAuthRepository.updateRawLogStatus(rawLog.id, 'ignored', normalized.reason);
        return { status: 'ignored', reason: normalized.reason };
    }

    const eventRow = await hostAuthRepository.insertEvent({
        rawLogId: rawLog.id,
        ...normalized.data,
    });

    if (!eventRow) {
        await hostAuthRepository.updateRawLogStatus(rawLog.id, 'duplicate', 'duplicate_event_fingerprint');
        return { status: 'duplicate_event' };
    }

    await hostAuthRepository.updateRawLogStatus(rawLog.id, 'parsed', null);

    const correlation = await correlationService.correlateEvent(eventRow);

    if (correlation.status === 'bypass_suspected') {
        await bypassAlertService.handleBypassSuspected(eventRow, correlation);
    }

    return { status: 'processed', correlation: correlation.status, eventId: eventRow.id };
};

export const hostAuthPipeline = {
    enqueue(payload, options = {}) {
        if (!jobQueue) {
            throw new Error('Host auth pipeline not started');
        }
        return jobQueue.enqueue({
            sourceOs: options.sourceOs || 'linux',
            collectorType: options.collectorType || 'rsyslog_udp',
            payload,
            receivedAt: options.receivedAt || new Date(),
        });
    },

    processNow(payload, options = {}) {
        return processIngestJob({
            sourceOs: options.sourceOs || 'linux',
            collectorType: options.collectorType || 'rsyslog_udp',
            payload,
            receivedAt: options.receivedAt || new Date(),
        });
    },

    getStats() {
        return jobQueue?.stats() || null;
    },
};

export const startHostAuthPipeline = () => {
    if (jobQueue) return jobQueue;

    jobQueue = new AsyncJobQueue({
        maxSize: hostAuthConfig.queueMaxSize,
        concurrency: hostAuthConfig.workerConcurrency,
        handler: processIngestJob,
    });

    console.log('[HostAuth] pipeline started', {
        concurrency: hostAuthConfig.workerConcurrency,
        queueMaxSize: hostAuthConfig.queueMaxSize,
        correlationWindowSec: hostAuthConfig.correlationWindowSec,
    });

    return jobQueue;
};

export default hostAuthPipeline;
