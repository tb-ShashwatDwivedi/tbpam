const aiSocOpenSearchClient = require('../Utils/opensearch');
const { buildPaginationMeta } = require('../Utils/pagination');

const logger = console;
const RARE_SCORE_THRESHOLD = 80;
const EXTREME_RARE_SCORE_THRESHOLD = 95;
const HIGH_CONFIDENCE_THRESHOLD = 80;
const MAX_TERMS_FETCH = 10000;

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DETECTOR_DISPLAY = {
    ueba_user_activity_v2: 'Unusual User Activity',
    ueba_auth_failures_v2: 'Failed Login Surge',
    ueba_host_activity_v2: 'Unusual Host Activity',
    ueba_process_execution_v1: 'Suspicious Process Execution',
    network_traffic_spike_v1: 'Network Traffic Spike',
    auth_activity_spike_v1: 'Authentication Spike',
    file_integrity_anomaly_v1: 'File Integrity Anomaly',
    ueba_process_activity_v2 : 'Unusual Process Activity',
    ueba_source_ip_activity_v2 : 'Unusual Source IP Activity',
  };
function normalizeDateBound(value, bound) {
    if (value == null || value === '') return value;
    const raw = String(value).trim();
    if (!DATE_ONLY_RE.test(raw)) return raw;
    return bound === 'to' ? `${raw}T23:59:59.999Z` : `${raw}T00:00:00.000Z`;
}

function buildDateRangeQuery(date_from, date_to, dateField = '@timestamp') {
    if (!date_from && !date_to) return null;
    const range = {};
    if (date_from) range.gte = normalizeDateBound(date_from, 'from');
    if (date_to) range.lte = normalizeDateBound(date_to, 'to');
    return { range: { [dateField]: range } };
}

function withDateFilter(query, date_from, date_to, dateField = '@timestamp') {
    const dateRange = buildDateRangeQuery(date_from, date_to, dateField);
    // OpenSearch rejects `query: null` — use match_all when there is no filter.
    if (!dateRange) return query || { match_all: {} };
    if (!query) return { bool: { filter: [dateRange] } };
    if (query.bool) {
        return {
            bool: {
                ...query.bool,
                filter: [...(query.bool.filter || []), dateRange]
            }
        };
    }
    return { bool: { must: [query], filter: [dateRange] } };
}

function withPagination(body, pagination) {
    const total = Number(pagination?.total) || 0;
    return {
        data: body,
        pagination: buildPaginationMeta(pagination.page, pagination.limit, total)
    };
}

function getDetectorCatalogIndex() {
    return process.env.DETECTOR_CATALOG_INDEX_NAME || process.env.DETECTORS_INDEX_NAME;
}

function mapBucketRows(buckets = [], { labelKey = 'key', countKey = 'doc_count' } = {}) {
    return buckets.map((bucket) => ({
        id: String(bucket.key),
        key: bucket.key,
        label: String(bucket.key),
        count: Number(bucket[countKey]) || 0,
        docCount: Number(bucket[countKey]) || 0,
        avgScore: bucket.avg_score?.value ?? bucket.avg_rarity?.value ?? bucket.avg_anomaly?.value ?? null,
        maxRisk: bucket.max_risk?.value ?? null,
        drillable: true
    }));
}

function sliceTermsBuckets(buckets, from, limit) {
    const total = buckets.length;
    return {
        rows: buckets.slice(from, from + limit),
        total
    };
}

const drilldownService = {};

drilldownService.rarityBreakdown = async (date_from, date_to) => {
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter(null, date_from, date_to),
            aggs: {
                by_type: {
                    terms: { field: 'entity_type', size: 20 },
                    aggs: {
                        avg_rarity: { avg: { field: 'rarity_score' } },
                        distinct_entities: { cardinality: { field: 'entity_value' } }
                    }
                }
            }
        }
    });

    const buckets = response.body.aggregations?.by_type?.buckets || [];
    const rows = buckets.map((bucket) => ({
        id: bucket.key,
        key: bucket.key,
        label: bucket.key,
        count: bucket.distinct_entities?.value ?? bucket.doc_count,
        docCount: bucket.doc_count,
        avgScore: bucket.avg_rarity?.value ?? null,
        drillable: true
    }));

    return {
        view: 'rarity-breakdown',
        rows,
        total: rows.length
    };
};

drilldownService.rarityEntities = async (
    date_from,
    date_to,
    { entity_type, min_score, page, limit, from } = {}
) => {
    const minScore = min_score != null ? Number(min_score) : RARE_SCORE_THRESHOLD;
    const must = [{ range: { rarity_score: { gte: minScore } } }];
    if (entity_type) must.push({ term: { entity_type } });

    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_value',
                'entity_type',
                'occurrences',
                'historical_average',
                'rarity_score'
            ],
            query: withDateFilter({ bool: { must } }, date_from, date_to),
            sort: [{ rarity_score: { order: 'desc' } }],
            collapse: { field: 'entity_value' },
            aggs: {
                distinct_entities: { cardinality: { field: 'entity_value' } }
            }
        }
    });

    const total = response.body.aggregations?.distinct_entities?.value
        ?? response.body.hits?.total?.value
        ?? 0;

    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: hit._id,
        key: hit._source?.entity_value ?? '',
        label: hit._source?.entity_value ?? '',
        entityValue: hit._source?.entity_value ?? '',
        entityType: hit._source?.entity_type ?? '',
        rarityScore: hit._source?.rarity_score ?? null,
        occurrences: hit._source?.occurrences ?? null,
        historicalAverage: hit._source?.historical_average ?? null,
        count: hit._source?.occurrences ?? null,
        drillable: true
    }));

    return withPagination({ view: 'rarity-entities', rows, total }, { page, limit, total });
};

drilldownService.rarityRecords = async (
    date_from,
    date_to,
    { entity_type, entity_value, page, limit, from } = {}
) => {
    const must = [{ term: { entity_value: entity_value } }];
    if (entity_type) must.push({ term: { entity_type } });

    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_value',
                'entity_type',
                'occurrences',
                'historical_average',
                'rarity_score'
            ],
            query: withDateFilter({ bool: { must } }, date_from, date_to),
            sort: [{ '@timestamp': { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: hit._id,
        key: hit._id,
        label: hit._source?.entity_value ?? '',
        timestamp: hit._source?.['@timestamp'] ?? null,
        entityValue: hit._source?.entity_value ?? '',
        entityType: hit._source?.entity_type ?? '',
        rarityScore: hit._source?.rarity_score ?? null,
        occurrences: hit._source?.occurrences ?? null,
        historicalAverage: hit._source?.historical_average ?? null,
        // Click through to underlying feature events for this entity.
        drillable: true
    }));

    return withPagination({ view: 'rarity-records', rows, total }, { page, limit, total });
};

function processPathQuery(entity_value) {
    const raw = String(entity_value || '').trim();
    if (!raw) return null;

    const should = [
        { term: { 'process.path': raw } },
        { term: { 'process.name': raw } }
    ];

    // Rarity index often stores single-backslash paths; features index may double them.
    if (raw.includes('\\')) {
        const doubled = raw.replace(/\\/g, '\\\\');
        should.push({ term: { 'process.path': doubled } });
        should.push({ term: { 'process.name': doubled } });
    }

    const fileName = raw.replace(/\\/g, '/').split('/').pop();
    if (fileName) {
        should.push({ wildcard: { 'process.path': `*${fileName}` } });
        should.push({ wildcard: { 'process.name': `*${fileName}` } });
    }

    return { bool: { should, minimum_should_match: 1 } };
}

function rarityEntityFeatureQuery(entity_type, entity_value) {
    if (!entity_value) return null;
    const type = String(entity_type || '').toLowerCase();

    if (type === 'host') {
        return { term: { 'host.name': entity_value } };
    }
    if (type === 'user') {
        return { term: { 'user.name': entity_value } };
    }
    if (type === 'source_ip') {
        return {
            bool: {
                should: [
                    { term: { 'source.ip': entity_value } },
                    { term: { 'host.ip': entity_value } }
                ],
                minimum_should_match: 1
            }
        };
    }
    if (type === 'process') {
        return processPathQuery(entity_value);
    }

    // Unknown type: try common entity fields.
    return {
        bool: {
            should: [
                { term: { 'host.name': entity_value } },
                { term: { 'user.name': entity_value } },
                { term: { 'process.path': entity_value } },
                { term: { 'source.ip': entity_value } },
                ...(processPathQuery(entity_value)?.bool?.should || [])
            ],
            minimum_should_match: 1
        }
    };
}

async function fetchEntityFeatureSample(entity_type, entity_value) {
    const entityQuery = rarityEntityFeatureQuery(entity_type, entity_value);
    if (!entityQuery) return null;

    const index = process.env.FEATURES_INDEX_NAME || process.env.ACTIVITY_INDEX_NAME;
    const response = await aiSocOpenSearchClient.search({
        index,
        body: {
            size: 1,
            _source: ['@timestamp', 'host', 'user', 'process', 'event', 'source_type'],
            query: entityQuery,
            sort: [{ '@timestamp': { order: 'desc' } }]
        }
    });

    return response.body.hits?.hits?.[0]?._source ?? null;
}

function machineAccountMeta(entity_value) {
    const name = String(entity_value || '');
    if (!name.endsWith('$')) return null;
    return {
        accountType: 'machine',
        accountLabel: 'Machine account (Windows computer)',
        linkedHost: name.replace(/\$$/, '')
    };
}

async function fetchRaritySummaryRow(entity_type, entity_value, date_from, date_to) {
    const must = [{ term: { entity_value } }];
    if (entity_type) must.push({ term: { entity_type } });

    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            size: 1,
            _source: [
                '@timestamp',
                'entity_type',
                'entity_value',
                'occurrences',
                'historical_average',
                'rarity_score'
            ],
            query: withDateFilter({ bool: { must } }, date_from, date_to),
            sort: [{ rarity_score: { order: 'desc' } }]
        }
    });

    const hit = response.body.hits?.hits?.[0];
    if (!hit?._source) return null;

    const src = hit._source;
    const machine = machineAccountMeta(src.entity_value ?? entity_value);
    const sample = await fetchEntityFeatureSample(entity_type, entity_value);

    return {
        id: hit._id,
        key: hit._id,
        label: machine ? `${machine.linkedHost} (machine account)` : 'UEBA rarity summary',
        timestamp: src['@timestamp'] ?? null,
        entityValue: src.entity_value ?? entity_value,
        entityType: src.entity_type ?? entity_type,
        accountType: machine?.accountLabel ?? null,
        linkedHost: machine?.linkedHost ?? null,
        hostName: sample?.host?.name ?? machine?.linkedHost ?? '',
        hostIp: sample?.host?.ip ?? '',
        username: sample?.user?.name ?? src.entity_value ?? entity_value,
        userDomain: sample?.user?.domain ?? '',
        sampleEvent: sample?.event?.description ?? '',
        sampleEventCode: sample?.event?.code ?? '',
        rarityScore: src.rarity_score ?? null,
        occurrences: src.occurrences ?? null,
        historicalAverage: src.historical_average ?? null,
        isRaritySummary: true,
        drillable: false
    };
}

function mapFeatureEventRow(hit, entity_value, entity_type) {
    const src = hit._source || {};
    const description =
        src.event?.description
        || src.process?.path
        || src.process?.name
        || src.user?.name
        || src.host?.name
        || entity_value
        || hit._id;
    const eventCode = src.event?.code ?? '';
    const processCommand = src.process?.command_line || src.process?.path || src.process?.name || '';
    const codeSuffix = eventCode ? String(eventCode).slice(-10) : '';

    const machine = machineAccountMeta(entity_value);

    return {
        id: hit._id,
        key: hit._id,
        label: codeSuffix ? `${description} · …${codeSuffix}` : description,
        timestamp: src['@timestamp'] ?? null,
        entityValue: entity_value,
        entityType: entity_type,
        accountType: machine?.accountLabel ?? null,
        linkedHost: machine?.linkedHost ?? null,
        hostName: src.host?.name ?? '',
        hostIp: src.host?.ip ?? '',
        username: src.user?.name ?? '',
        userDomain: src.user?.domain ?? '',
        processPath: src.process?.path || src.process?.name || '',
        processCommand,
        sourceIp: src.source?.ip ?? '',
        eventCode,
        eventAction: src.event?.action ?? '',
        eventCategory: src.event?.category ?? '',
        ruleId: src.event?.rule_id ?? '',
        severity: src.event?.severity ?? null,
        sourceType: src.source_type ?? '',
        drillable: false
    };
}

/**
 * List underlying feature events for a rarity entity.
 * Rarity docs store occurrences as a count; event rows live in FEATURES_INDEX.
 */
drilldownService.rarityOccurrences = async (
    date_from,
    date_to,
    { entity_type, entity_value, page, limit, from } = {}
) => {
    const entityQuery = rarityEntityFeatureQuery(entity_type, entity_value);
    if (!entityQuery) {
        return withPagination(
            { view: 'rarity-occurrences', rows: [], total: 0 },
            { page, limit, total: 0 }
        );
    }

    const index = process.env.FEATURES_INDEX_NAME || process.env.ACTIVITY_INDEX_NAME;
    const response = await aiSocOpenSearchClient.search({
        index,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'host',
                'user',
                'process',
                'source',
                'event',
                'source_type',
                'feature'
            ],
            query: withDateFilter(entityQuery, date_from, date_to),
            sort: [{ '@timestamp': { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    let rows = (response.body.hits?.hits || []).map((hit) =>
        mapFeatureEventRow(hit, entity_value, entity_type)
    );
    let outsideTimeframe = false;

    // No events in selected timeframe — retry without date filter (all pages, same offset).
    if (total === 0) {
        const unbounded = await aiSocOpenSearchClient.search({
            index,
            body: {
                from,
                size: limit,
                track_total_hits: true,
                _source: [
                    '@timestamp',
                    'host',
                    'user',
                    'process',
                    'source',
                    'event',
                    'source_type',
                    'feature'
                ],
                query: entityQuery,
                sort: [{ '@timestamp': { order: 'desc' } }]
            }
        });

        const unboundedTotal = unbounded.body.hits?.total?.value ?? 0;
        if (unboundedTotal > 0) {
            rows = (unbounded.body.hits?.hits || []).map((hit) =>
                mapFeatureEventRow(hit, entity_value, entity_type)
            );
            outsideTimeframe = true;
            return withPagination(
                { view: 'rarity-occurrences', rows, total: unboundedTotal, outsideTimeframe },
                { page, limit, total: unboundedTotal }
            );
        }

        if (from === 0) {
            const summary = await fetchRaritySummaryRow(entity_type, entity_value, date_from, date_to);
            if (summary) {
                return withPagination(
                    { view: 'rarity-occurrences', rows: [summary], total: 1, summaryOnly: true },
                    { page, limit, total: 1 }
                );
            }
        }
    }

    return withPagination(
        { view: 'rarity-occurrences', rows, total, outsideTimeframe },
        { page, limit, total }
    );
};

drilldownService.anomalyBreakdown = async (date_from, date_to, { high_confidence } = {}) => {
    let query = null;
    if (high_confidence === 'true' || high_confidence === true) {
        query = withDateFilter(
            { range: { confidence: { gte: HIGH_CONFIDENCE_THRESHOLD } } },
            date_from,
            date_to
        );
    } else {
        query = withDateFilter(null, date_from, date_to);
    }

    const response = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                by_detector: {
                    terms: { field: 'detector_id', size: 50 },
                    aggs: {
                        name: { terms: { field: 'detector_name', size: 1 } },
                        avg_anomaly: { avg: { field: 'anomaly_score' } },
                        distinct_entities: { cardinality: { field: 'entity_value' } }
                    }
                }
            }
        }
    });

    const buckets = response.body.aggregations?.by_detector?.buckets || [];
    const rows = buckets.map((bucket) => ({
        id: bucket.key,
        key: bucket.key,
        label: DETECTOR_DISPLAY[bucket.name?.buckets?.[0]?.key] || bucket.name?.buckets?.[0]?.key || bucket.key,
        detectorId: bucket.key,
        detectorName: DETECTOR_DISPLAY[bucket.name?.buckets?.[0]?.key] || bucket.name?.buckets?.[0]?.key || bucket.key,
        count: bucket.distinct_entities?.value ?? bucket.doc_count,
        docCount: bucket.doc_count,
        avgScore: bucket.avg_anomaly?.value ?? null,
        drillable: true
    }));

    return {
        view: 'anomaly-breakdown',
        rows,
        total: rows.length
    };
};

drilldownService.anomalyEntities = async (
    date_from,
    date_to,
    { detector_id, entity_type, high_confidence, page, limit, from } = {}
) => {
    const must = [];
    if (detector_id) must.push({ term: { detector_id } });
    if (entity_type) must.push({ term: { entity_type } });
    if (high_confidence === 'true' || high_confidence === true) {
        must.push({ range: { confidence: { gte: HIGH_CONFIDENCE_THRESHOLD } } });
    }

    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);
    const response = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter(must.length ? { bool: { must } } : null, date_from, date_to),
            aggs: {
                unique_entities: { cardinality: { field: 'entity_value' } },
                entities: {
                    terms: {
                        field: 'entity_value',
                        size: termsSize,
                        order: { max_score: 'desc' }
                    },
                    aggs: {
                        max_score: { max: { field: 'anomaly_score' } },
                        entity_type: { terms: { field: 'entity_type', size: 1 } },
                        count: { value_count: { field: 'anomaly_score' } }
                    }
                }
            }
        }
    });

    const allBuckets = response.body.aggregations?.entities?.buckets || [];
    const total = response.body.aggregations?.unique_entities?.value ?? allBuckets.length;
    const pageBuckets = allBuckets.slice(from, from + limit);

    const rows = pageBuckets.map((bucket) => ({
        id: bucket.key,
        key: bucket.key,
        label: bucket.key,
        entityValue: bucket.key,
        entityType: bucket.entity_type?.buckets?.[0]?.key ?? '',
        count: bucket.doc_count,
        docCount: bucket.doc_count,
        avgScore: bucket.max_score?.value ?? null,
        drillable: true
    }));

    return withPagination({ view: 'anomaly-entities', rows, total }, { page, limit, total });
};

drilldownService.anomalyRecords = async (
    date_from,
    date_to,
    { detector_id, entity_value, entity_type, high_confidence, page, limit, from } = {}
) => {
    const must = [];
    if (detector_id) must.push({ term: { detector_id } });
    if (entity_value) must.push({ term: { entity_value } });
    if (entity_type) must.push({ term: { entity_type } });
    if (high_confidence === 'true' || high_confidence === true) {
        must.push({ range: { confidence: { gte: HIGH_CONFIDENCE_THRESHOLD } } });
    }

    const response = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_type',
                'entity_value',
                'detector_id',
                'detector_name',
                'anomaly_score',
                'confidence',
                'feature_name',
                'feature_value'
            ],
            query: withDateFilter(must.length ? { bool: { must } } : null, date_from, date_to),
            sort: [{ anomaly_score: { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: hit._id,
        key: hit._id,
        label: DETECTOR_DISPLAY[hit._source?.detector_name] || DETECTOR_DISPLAY[hit._source?.entity_value] || hit._id,
        timestamp: hit._source?.['@timestamp'] ?? null,
        entityValue: hit._source?.entity_value ?? '',
        entityType: hit._source?.entity_type ?? '',
        detectorName: DETECTOR_DISPLAY[hit._source?.detector_name] || '',
        anomalyScore: hit._source?.anomaly_score ?? null,
        confidence: hit._source?.confidence ?? null,
        featureName: hit._source?.feature_name ?? '',
        featureValue: hit._source?.feature_value ?? null,
        drillable: false
    }));

    return withPagination({ view: 'anomaly-records', rows, total }, { page, limit, total });
};

drilldownService.riskBreakdown = async (date_from, date_to) => {
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RISK_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter(null, date_from, date_to),
            aggs: {
                by_level: {
                    terms: { field: 'risk_level', size: 10 },
                    aggs: {
                        avg_confidence: { avg: { field: 'confidence_score' } },
                        avg_risk: { avg: { field: 'risk_score' } },
                        distinct_entities: { cardinality: { field: 'entity_value' } }
                    }
                }
            }
        }
    });

    const buckets = response.body.aggregations?.by_level?.buckets || [];
    const rows = buckets.map((bucket) => ({
        id: bucket.key,
        key: bucket.key,
        label: bucket.key,
        riskLevel: bucket.key,
        count: bucket.distinct_entities?.value ?? bucket.doc_count,
        docCount: bucket.doc_count,
        avgScore: bucket.avg_confidence?.value ?? bucket.avg_risk?.value ?? null,
        drillable: true
    }));

    return {
        view: 'risk-breakdown',
        rows,
        total: rows.length
    };
};

/** Entity names/scores per risk tier — used for Risk Distribution hover details. */
drilldownService.riskDistributionDetails = async (date_from, date_to) => {
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RISK_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter(null, date_from, date_to),
            aggs: {
                by_level: {
                    terms: { field: 'risk_level', size: 10 },
                    aggs: {
                        entities: {
                            terms: {
                                field: 'entity_value',
                                size: 50,
                                order: { max_risk: 'desc' }
                            },
                            aggs: {
                                max_risk: { max: { field: 'risk_score' } },
                                entity_type: { terms: { field: 'entity_type', size: 1 } }
                            }
                        }
                    }
                }
            }
        }
    });

    const tiers = {};
    for (const bucket of response.body.aggregations?.by_level?.buckets || []) {
        tiers[bucket.key] = (bucket.entities?.buckets || []).map((entity) => ({
            entityValue: entity.key,
            entityType: entity.entity_type?.buckets?.[0]?.key ?? '',
            riskScore: entity.max_risk?.value ?? null
        }));
    }

    return {
        view: 'risk-distribution-details',
        tiers
    };
};

drilldownService.riskEntities = async (
    date_from,
    date_to,
    { risk_level, entity_type, page, limit, from } = {}
) => {
    const must = [];
    if (risk_level) must.push({ term: { risk_level } });
    if (entity_type) must.push({ term: { entity_type } });

    const response = await aiSocOpenSearchClient.search({
        index: process.env.RISK_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                'entity_type',
                'entity_value',
                'risk_score',
                'risk_level',
                'confidence_score',
                'anomaly_count'
            ],
            query: withDateFilter(must.length ? { bool: { must } } : null, date_from, date_to),
            sort: [{ risk_score: { order: 'desc' } }],
            collapse: { field: 'entity_value' },
            aggs: {
                distinct_entities: { cardinality: { field: 'entity_value' } }
            }
        }
    });

    const total = response.body.aggregations?.distinct_entities?.value
        ?? response.body.hits?.total?.value
        ?? 0;

    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: `${hit._source?.entity_value}-${hit._source?.entity_type}`,
        key: hit._source?.entity_value ?? '',
        label: hit._source?.entity_value ?? '',
        entityValue: hit._source?.entity_value ?? '',
        entityType: hit._source?.entity_type ?? '',
        riskScore: hit._source?.risk_score ?? null,
        riskLevel: hit._source?.risk_level ?? '',
        confidenceScore: hit._source?.confidence_score ?? null,
        anomalyCount: hit._source?.anomaly_count ?? null,
        drillable: true
    }));

    return withPagination({ view: 'risk-entities', rows, total }, { page, limit, total });
};

drilldownService.riskRecords = async (
    date_from,
    date_to,
    { entity_value, entity_type, page, limit, from } = {}
) => {
    const must = [{ term: { entity_value } }];
    if (entity_type) must.push({ term: { entity_type } });

    const response = await aiSocOpenSearchClient.search({
        index: process.env.RISK_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_type',
                'entity_value',
                'risk_score',
                'risk_level',
                'confidence_score',
                'anomaly_score',
                'detector_name',
                'feature_name'
            ],
            query: withDateFilter({ bool: { must } }, date_from, date_to),
            sort: [{ risk_score: { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: hit._id,
        key: hit._id,
        label: DETECTOR_DISPLAY[hit._source?.detector_name] || hit._source?.detector_name || hit._id,
        timestamp: hit._source?.['@timestamp'] ?? null,
        entityValue: hit._source?.entity_value ?? '',
        entityType: hit._source?.entity_type ?? '',
        riskScore: hit._source?.risk_score ?? null,
        riskLevel: hit._source?.risk_level ?? '',
        confidenceScore: hit._source?.confidence_score ?? null,
        anomalyScore: hit._source?.anomaly_score ?? null,
        detectorName: DETECTOR_DISPLAY[hit._source?.detector_name]|| '',
        featureName: hit._source?.feature_name ?? '',
        drillable: false
    }));

    return withPagination({ view: 'risk-records', rows, total }, { page, limit, total });
};



drilldownService.entityRiskList = async (
    date_from,
    date_to,
    { entity_type, page, limit, from } = {}
) => {
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);
    const must = entity_type ? [{ term: { entity_type } }] : [];

    const response = await aiSocOpenSearchClient.search({
        index: process.env.ENTITY_RISK_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter(must.length ? { bool: { must } } : null, date_from, date_to),
            aggs: {
                unique_entities: { cardinality: { field: 'entity_value' } },
                entities: {
                    terms: {
                        field: 'entity_value',
                        size: termsSize,
                        order: { max_risk: 'desc' }
                    },
                    aggs: {
                        max_risk: { max: { field: 'risk_score' } },
                        max_anomalies: { max: { field: 'anomaly_count' } },
                        entity_type: { terms: { field: 'entity_type', size: 1 } }
                    }
                }
            }
        }
    });

    const allBuckets = response.body.aggregations?.entities?.buckets || [];
    const total = response.body.aggregations?.unique_entities?.value ?? allBuckets.length;
    const pageBuckets = allBuckets.slice(from, from + limit);

    const rows = pageBuckets.map((bucket) => ({
        id: bucket.key,
        key: bucket.key,
        label: bucket.key,
        entityValue: bucket.key,
        entityType: bucket.entity_type?.buckets?.[0]?.key ?? entity_type ?? '',
        count: bucket.doc_count,
        riskScore: bucket.max_risk?.value ?? null,
        maxRisk: bucket.max_risk?.value ?? null,
        anomalyCount: bucket.max_anomalies?.value ?? null,
        drillable: true
    }));

    return withPagination({ view: 'entity-risk-list', rows, total }, { page, limit, total });
};

drilldownService.baselineList = async (
    date_from,
    date_to,
    { baseline_type, page, limit, from } = {}
) => {
    const indexMap = {
        host: process.env.HOST_BASELINE_INDEX_NAME,
        ip: process.env.IP_BASELINE_INDEX_NAME,
        process: process.env.PROCESS_BASELINE_INDEX_NAME
    };
    const fieldMap = {
        host: 'host_name',
        ip: 'source_ip',
        process: 'process_name'
    };

    const index = indexMap[baseline_type];
    const nameField = fieldMap[baseline_type];
    if (!index || !nameField) {
        return withPagination({ view: 'baseline-list', rows: [], total: 0 }, { page, limit, total: 0 });
    }

    const response = await aiSocOpenSearchClient.search({
        index,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [nameField, 'first_seen', 'last_seen', 'event_count', 'execution_count'],
            query: withDateFilter(null, date_from, date_to, 'last_seen'),
            sort: [{ last_seen: { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    const rows = (response.body.hits?.hits || []).map((hit) => {
        const name = hit._source?.[nameField] ?? '';
        const count = hit._source?.event_count ?? hit._source?.execution_count ?? null;
        return {
            id: hit._id,
            key: name,
            label: name,
            entityValue: name,
            eventCount: count,
            count,
            firstSeen: hit._source?.first_seen ?? null,
            lastSeen: hit._source?.last_seen ?? null,
            drillable: false
        };
    });

    return withPagination({ view: 'baseline-list', rows, total }, { page, limit, total });
};

drilldownService.baselineRecord = async (date_from, date_to, { baseline_type, entity_value } = {}) => {
    const indexMap = {
        host: process.env.HOST_BASELINE_INDEX_NAME,
        ip: process.env.IP_BASELINE_INDEX_NAME,
        process: process.env.PROCESS_BASELINE_INDEX_NAME
    };
    const fieldMap = {
        host: 'host_name',
        ip: 'source_ip',
        process: 'process_name'
    };

    const index = indexMap[baseline_type];
    const nameField = fieldMap[baseline_type];
    if (!index || !nameField || !entity_value) {
        return { view: 'baseline-record', rows: [], total: 0 };
    }

    const response = await aiSocOpenSearchClient.search({
        index,
        body: {
            size: 1,
            _source: true,
            query: withDateFilter({ term: { [nameField]: entity_value } }, date_from, date_to, 'last_seen')
        }
    });

    const hit = response.body.hits?.hits?.[0];
    if (!hit) {
        return { view: 'baseline-record', rows: [], total: 0 };
    }

    const rows = [{
        id: hit._id,
        key: hit._source?.[nameField] ?? entity_value,
        label: hit._source?.[nameField] ?? entity_value,
        ...hit._source,
        drillable: false
    }];

    return { view: 'baseline-record', rows, total: 1 };
};

drilldownService.detectorList = async (date_from, date_to, { page, limit, from } = {}) => {
    const catalogResponse = await aiSocOpenSearchClient.search({
        index: getDetectorCatalogIndex(),
        body: {
            size: 100,
            _source: ['detector_id', 'detector_name', 'detector_category', 'entity_type']
        }
    });

    const catalogDetectors = (catalogResponse.body.hits?.hits || [])
        .map((hit) => hit._source)
        .filter((source) => source?.detector_id);

    const catalogIds = catalogDetectors.map((source) => source.detector_id);
    let activeById = {};

    if (catalogIds.length > 0) {
        const activeResponse = await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                query: withDateFilter({ terms: { detector_id: catalogIds } }, date_from, date_to),
                aggs: {
                    active: {
                        terms: { field: 'detector_id', size: catalogIds.length },
                        aggs: {
                            avg_score: { avg: { field: 'anomaly_score' } }
                        }
                    }
                }
            }
        });

        activeById = Object.fromEntries(
            (activeResponse.body.aggregations?.active?.buckets || []).map((bucket) => [bucket.key, bucket])
        );
    }

    const allRows = catalogDetectors.map((catalog) => {
        const active = activeById[catalog.detector_id];
        return {
            id: catalog.detector_id,
            key: catalog.detector_id,
            label: DETECTOR_DISPLAY[catalog.detector_name] || catalog.detector_id,
            detectorId: catalog.detector_id,
            detectorName: DETECTOR_DISPLAY[catalog.detector_name] || catalog.detector_id,
            category: catalog.detector_category || '',
            entityType: catalog.entity_type || '',
            count: active?.doc_count || 0,
            docCount: active?.doc_count || 0,
            avgScore: active?.avg_score?.value ?? null,
            active: Boolean(active?.doc_count),
            drillable: true
        };
    });

    const total = allRows.length;
    const rows = allRows.slice(from, from + limit);

    return withPagination({ view: 'detector-list', rows, total }, { page, limit, total });
};

drilldownService.loginUsers = async (date_from, date_to, { page, limit, from } = {}) => {
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);
    const query = withDateFilter(null, date_from, date_to);

    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                unique_users: { cardinality: { field: 'user.name' } },
                users: {
                    terms: { field: 'user.name', size: termsSize, order: { _count: 'desc' } },
                    // aggs: {
                    //     failed_attempts: {
                    //         filter: { term: { 'authentication.status': 'Failed' } }
                    //     },
                    //     successful_attempts: {
                    //         filter: { term: { 'authentication.status': 'Success' } }
                    //     },
                    //     last_seen: { max: { field: '@timestamp' } }
                    // }
                }
            }
        }
    });

    console.log("unusual login attempts",JSON.stringify(response.body,null,2));
    const allBuckets = response.body.aggregations?.users?.buckets || [];
    const total = response.body.aggregations?.unique_users?.value ?? allBuckets.length;
    const pageBuckets = allBuckets.slice(from, from + limit);

    const rows = pageBuckets.map((user) => ({
        id: user.key,
        key: user.key,
        label: user.key,
        entityValue: user.key,
        count: user.doc_count,
        docCount: user.doc_count,
        // failedAttempts: user.failed_attempts?.doc_count || 0,
        // successfulAttempts: user.successful_attempts?.doc_count || 0,
        lastSeen: user.last_seen?.value_as_string || null,
        drillable: true
    }));

    return withPagination({ view: 'login-users', rows, total }, { page, limit, total });
};

drilldownService.loginRecords = async (
    date_from,
    date_to,
    { username, page, limit, from } = {}
) => {
    const must = [{ term: { 'user.name': username } }];
    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'user.name',
                'host.name',
                'authentication.status',
                'detection.message',
                'feature.hour'
            ],
            query: withDateFilter({ bool: { must } }, date_from, date_to),
            sort: [{ '@timestamp': { order: 'desc' } }]
        }
    });

    const total = response.body.hits?.total?.value ?? 0;
    const rows = (response.body.hits?.hits || []).map((hit) => ({
        id: hit._id,
        key: hit._id,
        label: hit._source?.['user.name'] ?? username,
        timestamp: hit._source?.['@timestamp'] ?? null,
        username: hit._source?.['user.name'] ?? username,
        hostName: hit._source?.host?.name ?? '',
        authStatus: hit._source?.authentication?.status ?? '',
        message: hit._source?.detection?.message ?? '',
        hour: hit._source?.feature?.hour ?? null,
        drillable: false
    }));

    return withPagination({ view: 'login-records', rows, total }, { page, limit, total });
};

drilldownService.efficiencyBreakdown = async () => ({
    view: 'insight',
    rows: [],
    total: 0,
    message: 'Efficiency metrics are aggregated from tbSOAR incident workflows.'
});

drilldownService.dispatch = async (view, date_from, date_to, query = {}, pagination = {}) => {
    const { page, limit, from } = pagination;
    const filters = { ...query, page, limit, from };

    switch (view) {
        case 'rarity-breakdown':
            return drilldownService.rarityBreakdown(date_from, date_to);
        case 'rarity-entities':
            return drilldownService.rarityEntities(date_from, date_to, filters);
        case 'rarity-records':
            return drilldownService.rarityRecords(date_from, date_to, filters);
        case 'rarity-occurrences':
            return drilldownService.rarityOccurrences(date_from, date_to, filters);
        case 'anomaly-breakdown':
            return drilldownService.anomalyBreakdown(date_from, date_to, filters);
        case 'anomaly-entities':
            return drilldownService.anomalyEntities(date_from, date_to, filters);
        case 'anomaly-records':
            return drilldownService.anomalyRecords(date_from, date_to, filters);
        case 'risk-breakdown':
            return drilldownService.riskBreakdown(date_from, date_to);
        case 'risk-distribution-details':
            return drilldownService.riskDistributionDetails(date_from, date_to);
        case 'risk-entities':
            return drilldownService.riskEntities(date_from, date_to, filters);
        case 'risk-records':
            return drilldownService.riskRecords(date_from, date_to, filters);
        case 'entity-risk-list':
            return drilldownService.entityRiskList(date_from, date_to, filters);
        case 'baseline-list':
            return drilldownService.baselineList(date_from, date_to, filters);
        case 'baseline-record':
            return drilldownService.baselineRecord(date_from, date_to, filters);
        case 'detector-list':
            return drilldownService.detectorList(date_from, date_to, filters);
        case 'login-users':
            return drilldownService.loginUsers(date_from, date_to, filters);
        case 'login-records':
            return drilldownService.loginRecords(date_from, date_to, filters);
        default:
            throw new Error(`Unknown drill-down view: ${view}`);
    }
};

module.exports = drilldownService;
