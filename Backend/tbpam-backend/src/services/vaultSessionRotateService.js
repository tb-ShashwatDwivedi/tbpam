import dns from 'dns/promises';
import net from 'net';
import { query } from '../config/db.js';
import { script } from '../constants/Scripts.js';
import { rotateLinuxCreds, validateIp } from '../vault/vaultBroker.js';
import { isVaultInfrastructureError } from '../vault/vaultConnectionFallback.js';

const WATCH_MS = 10_000;
const MAX_WATCH_MS = 6 * 60 * 60 * 1000;

/** connection_id -> { hostOrIp, protocol, sawActive, since } */
const pending = new Map();

export const resolveVaultTargetHost = async (host) => {
    const h = String(host || '').trim();
    if (!h) return '';
    if (net.isIP(h)) return h;
    try {
        const { address } = await dns.lookup(h, { family: 4 });
        return address;
    } catch {
        return '';
    }
};

const resolveHostToIp = resolveVaultTargetHost;

/** After vault checkout, rotate Linux creds once all Guacamole sessions on that connection end. */
export const queueVaultRotateOnSessionEnd = (connectionId, hostOrIp, protocol) => {
    const id = Number(connectionId);
    if (!Number.isFinite(id)) return;
    const proto = String(protocol || '').toLowerCase();
    if (proto === 'rdp') return;
    const entry = {
        hostOrIp: String(hostOrIp || '').trim(),
        protocol: proto,
        sawActive: false,
        since: Date.now(),
    };
    pending.set(id, entry);
    console.log(`[vaultRotate] queued connection ${id} target=${entry.hostOrIp} protocol=${proto}`);
};

const tick = async () => {
    for (const [connectionId, state] of pending.entries()) {
        if (Date.now() - state.since > MAX_WATCH_MS) {
            pending.delete(connectionId);
            continue;
        }

        const { rows } = await query(script.COUNT_ACTIVE_CONNECTION_SESSIONS, [connectionId]);
        const active = (rows[0]?.count ?? 0) > 0;
        const sinceTs = new Date(state.since);
        const { rows: recentRows } = await query(script.COUNT_CONNECTION_SESSIONS_SINCE, [
            connectionId,
            sinceTs,
        ]);
        const hadSessionSinceCheckout = (recentRows[0]?.count ?? 0) > 0;
        if (active) {
            state.sawActive = true;
        }
        const shouldRotate = !active && (state.sawActive || hadSessionSinceCheckout);
        if (!shouldRotate) {
            continue;
        }

        pending.delete(connectionId);
        const ip = await resolveHostToIp(state.hostOrIp);
        if (!ip) {
            console.warn(`[vaultRotate] skip connection ${connectionId}: no IPv4 for ${state.hostOrIp}`);
            continue;
        }

        try {
            validateIp(ip);
            await rotateLinuxCreds(ip, {
                connectionId,
                source: 'vault_session_close',
            });
            console.log(`[vaultRotate] rotated credentials for connection ${connectionId} (${ip})`);
        } catch (err) {
            if (err?.code === 'VAULT_OFFLINE_SKIP' || isVaultInfrastructureError(err)) {
                console.log(
                    `[vaultRotate] skipped connection ${connectionId} (${ip}): vault offline; Guacamole keeps last-synced password`,
                );
            } else {
                console.error(`[vaultRotate] failed connection ${connectionId} (${ip}): ${err.message}`);
            }
        }
    }
};

export const startVaultSessionRotateWatcher = () => {
    setInterval(() => {
        void tick().catch((err) => console.error('[vaultRotate] watcher error:', err?.message || err));
    }, WATCH_MS);
};