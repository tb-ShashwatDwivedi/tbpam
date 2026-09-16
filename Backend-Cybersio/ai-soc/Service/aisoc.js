const aiSocOpenSearchClient = require("../Utils/opensearch");
const { buildPaginationMeta } = require("../Utils/pagination");
const logger = console;
const RARE_SCORE_THRESHOLD = 80;
const EXTREME_RARE_SCORE_THRESHOLD = 95;
const MAX_TERMS_FETCH = 10000;

// Prefer detector-catalog (correct names) over stale tbsiem-detectors-v8.
function getDetectorCatalogIndex() {
    return (
        process.env.DETECTOR_CATALOG_INDEX_NAME ||
        process.env.DETECTORS_INDEX_NAME
    );
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

// OpenSearch treats bare YYYY-MM-DD as midnight UTC, so date_to=YYYY-MM-DD
// would exclude the selected day unless we expand to end-of-day.
function normalizeDateBound(value, bound) {
    if (value == null || value === '') return value;
    const raw = String(value).trim();
    if (!DATE_ONLY_RE.test(raw)) return raw;
    return bound === 'to'
        ? `${raw}T23:59:59.999Z`
        : `${raw}T00:00:00.000Z`;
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
    if (!dateRange) return query;

    if (!query) {
        return { bool: { filter: [dateRange] } };
    }

    if (query.bool) {
        return {
            bool: {
                ...query.bool,
                filter: [...(query.bool.filter || []), dateRange]
            }
        };
    }

    return {
        bool: {
            must: [query],
            filter: [dateRange]
        }
    };
}

function withPagination(body, pagination) {
    const total = Number(pagination?.total) || 0;
    return {
        data: body,
        pagination: buildPaginationMeta(
            pagination.page,
            pagination.limit,
            total
        )
    };
}

// Rarity entity cards: apply dashboard date range to @timestamp, collapse to
// one hit per entity, and return distinct count via cardinality agg.
async function searchRareEntities(entityType, date_from, date_to, { page, limit, from } = {}) {
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_value',
                'occurrences',
                'historical_average',
                'rarity_score'
            ],
            query: withDateFilter({
                bool: {
                    must: [
                        { term: { entity_type: entityType } },
                        {
                            range: {
                                rarity_score: { gte: RARE_SCORE_THRESHOLD }
                            }
                        }
                    ]
                }
            }, date_from, date_to),
            sort: [{ rarity_score: { order: 'desc' } }],
            collapse: { field: 'entity_value' },
            aggs: {
                distinct_entities: {
                    cardinality: { field: 'entity_value' }
                }
            }
        }
    });

    const total = response.body.aggregations?.distinct_entities?.value
        ?? response.body.hits?.total?.value
        ?? 0;

    return withPagination(response.body, { page, limit, total });
}

async function searchTopAnomalousEntities(
    entityType,
    bucketsKey,
    date_from,
    date_to,
    { page, limit, from } = {}
) {
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);
    const response = await aiSocOpenSearchClient.search({
        index: process.env.ENTITY_RISK_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                term: { entity_type: entityType }
            }, date_from, date_to),
            aggs: {
                unique_entities: {
                    cardinality: { field: 'entity_value' }
                },
                [bucketsKey]: {
                    terms: {
                        field: 'entity_value',
                        size: termsSize,
                        order: { max_risk: 'desc' }
                    },
                    aggs: {
                        max_risk: { max: { field: 'risk_score' } },
                        max_anomalies: { max: { field: 'anomaly_count' } }
                    }
                }
            }
        }
    });

    const body = response.body;
    const allBuckets = body.aggregations?.[bucketsKey]?.buckets || [];
    const total = body.aggregations?.unique_entities?.value ?? allBuckets.length;
    const pageBuckets = allBuckets.slice(from, from + limit);

    if (body.aggregations?.[bucketsKey]) {
        body.aggregations[bucketsKey].buckets = pageBuckets;
    }

    return withPagination(body, { page, limit, total });
}

async function searchTopRiskEntitiesByType(
    entityType,
    bucketsKey,
    date_from,
    date_to,
    { page, limit, from } = {}
) {
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RISK_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                term: { entity_type: entityType }
            }, date_from, date_to),
            aggs: {
                unique_entities: {
                    cardinality: { field: 'entity_value' }
                },
                [bucketsKey]: {
                    terms: {
                        field: 'entity_value',
                        size: termsSize,
                        order: { max_risk: 'desc' }
                    },
                    aggs: {
                        max_risk: {
                            max: { field: 'risk_score' }
                        }
                    }
                }
            }
        }
    });

    const body = response.body;
    const allBuckets = body.aggregations?.[bucketsKey]?.buckets || [];
    const total = body.aggregations?.unique_entities?.value ?? allBuckets.length;
    const pageBuckets = allBuckets.slice(from, from + limit);

    if (body.aggregations?.[bucketsKey]) {
        body.aggregations[bucketsKey].buckets = pageBuckets;
    }

    return withPagination(body, { page, limit, total });
}

const aisocService = {};
aisocService.AverageRarityScore = async (date_from, date_to) => {
    try {
        const query = withDateFilter(null, date_from, date_to);

        const response = await aiSocOpenSearchClient.search({
            index: process.env.RARITY_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_rarity: {
                        avg: {
                            field: 'rarity_score'
                        }
                    }
                }
            }
        });

        return response.body;
    } catch (error) {
        logger.error('Error in AverageRarityScore:', error);
        throw error;
    }
};

aisocService.RareEventsCount = async (date_from, date_to) => {
    try {
        const query = withDateFilter({
            range: {
                rarity_score: {
                    gte: RARE_SCORE_THRESHOLD
                }
            }
        }, date_from, date_to);
        return (
            await aiSocOpenSearchClient.count({
                index: process.env.RARITY_INDEX_NAME,
                ...(query && { body: { query } })
            })
        ).body;
    } catch (error) {
        logger.error('Error in RareEventsCount:', error);
        throw error;
    }
};
aisocService.ExtremelyRareEvents = async (date_from, date_to, pagination = {}) => {
    const { page, limit, from } = pagination;
    const response = await aiSocOpenSearchClient.search({
        index: process.env.RARITY_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            _source: [
                '@timestamp',
                'entity_type',
                'entity_value',
                'occurrences',
                'historical_average',
                'rarity_score'
            ],
            query: withDateFilter({
                range: {
                    rarity_score: {
                        gte: EXTREME_RARE_SCORE_THRESHOLD
                    }
                }
            }, date_from, date_to),
            sort: [
                {
                    rarity_score: {
                        order: "desc"
                    }
                }
            ],
            collapse: { field: 'entity_value' },
            aggs: {
                distinct_entities: {
                    cardinality: { field: 'entity_value' }
                }
            }
        }
    });

    const total = response.body.aggregations?.distinct_entities?.value
        ?? response.body.hits?.total?.value
        ?? 0;

    return withPagination(response.body, { page, limit, total });
};

aisocService.RareUsers = async (date_from, date_to, pagination) =>
    searchRareEntities('user', date_from, date_to, pagination);

aisocService.RareHosts = async (date_from, date_to, pagination) =>
    searchRareEntities('host', date_from, date_to, pagination);

aisocService.RareProcesses = async (date_from, date_to, pagination) =>
    searchRareEntities('process', date_from, date_to, pagination);

aisocService.RareIPs = async (date_from, date_to, pagination) =>
    searchRareEntities('source_ip', date_from, date_to, pagination);

aisocService.HostBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.HOST_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.IPBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.IP_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.ProcessBaselines = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to, 'last_seen');
    return (
        await aiSocOpenSearchClient.count({
            index: process.env.PROCESS_BASELINE_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};

aisocService.TotalAnomaliesDetected = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);

    return (
        await aiSocOpenSearchClient.count({
            index: process.env.ANOMALIES_INDEX_NAME,
            ...(query && { body: { query } })
        })
    ).body;
};
aisocService.AverageAnomalyScore = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.ANOMALIES_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_anomaly_score: {
                        avg: {
                            field: "anomaly_score"
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.HighConfidenceAnomalies = async (date_from, date_to) => {
    const response = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            query: withDateFilter(
                {
                    range: {
                        confidence_score: {
                            gte: 80
                        }
                    }
                },
                date_from,
                date_to
            )
        }
    });

    return response.body;
};

aisocService.TopAnomalousUsers = async (date_from, date_to, pagination) =>
    searchTopAnomalousEntities('user', 'top_users', date_from, date_to, pagination);

aisocService.TopAnomalousHosts = async (date_from, date_to, pagination) =>
    searchTopAnomalousEntities('host', 'top_hosts', date_from, date_to, pagination);

aisocService.TopAnomalousProcesses = async (date_from, date_to, pagination) =>
    searchTopAnomalousEntities('process', 'top_processes', date_from, date_to, pagination);

aisocService.RiskDistribution = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    risk_distribution: {
                        terms: {
                            field: "risk_level",
                            size: 10
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.TopRiskUsers = async (date_from, date_to, pagination) =>
    searchTopRiskEntitiesByType('user', 'users', date_from, date_to, pagination);

aisocService.TopRiskHosts = async (date_from, date_to, pagination) =>
    searchTopRiskEntitiesByType('host', 'hosts', date_from, date_to, pagination);

aisocService.TopRiskProcesses = async (date_from, date_to, pagination) =>
    searchTopRiskEntitiesByType('process', 'processes', date_from, date_to, pagination);

aisocService.TopRiskEntities = async (date_from, date_to, pagination = {}) => {
    const { page, limit, from } = pagination;
    const query = withDateFilter(null, date_from, date_to);
    const response = await aiSocOpenSearchClient.search({
        index: process.env.ENTITY_RISK_INDEX_NAME,
        body: {
            from,
            size: limit,
            track_total_hits: true,
            ...(query && { query }),
            _source: [
                "entity_type",
                "entity_value",
                "risk_score",
                "risk_level",
                "anomaly_count",
                "rarity_score"
            ],
            sort: [
                {
                    risk_score: {
                        order: "desc"
                    }
                }
            ],
            collapse: { field: "entity_value" },
            aggs: {
                unique_entities: {
                    cardinality: {
                        field: "entity_value"
                    }
                }
            }
        }
    });

    const total = response.body.aggregations?.unique_entities?.value
        ?? response.body.hits?.total?.value
        ?? 0;

    return withPagination(response.body, { page, limit, total });
};

aisocService.DetectorPerformance = async (date_from, date_to) => {
    const catalogResponse = await aiSocOpenSearchClient.search({
        index: getDetectorCatalogIndex(),
        body: {
            size: 100,
            _source: ["detector_id", "detector_name", "detector_category", "entity_type"]
        }
    });
    const catalogDetectors = (catalogResponse.body.hits?.hits || [])
        .map((hit) => hit._source)
        .filter((source) => source?.detector_id);
    const catalogById = Object.fromEntries(
        catalogDetectors.map((source) => [source.detector_id, source])
    );
    const catalogIds = catalogDetectors.map((source) => source.detector_id);

    if (catalogIds.length === 0) {
        return {
            hits: { total: { value: 0, relation: "eq" }, hits: [] },
            aggregations: { detectors: { buckets: [] } }
        };
    }

    // Restrict to catalog detector IDs only (ignore stale/orphan anomaly detector_ids).
    const activeResponse = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                terms: { detector_id: catalogIds }
            }, date_from, date_to),
            aggs: {
                detectors: {
                    terms: {
                        field: "detector_id",
                        size: catalogIds.length
                    },
                    aggs: {
                        name: {
                            terms: {
                                field: "detector_name",
                                size: 1
                            }
                        },
                        avg_score: {
                            avg: {
                                field: "anomaly_score"
                            }
                        },
                        avg_conf: {
                            avg: {
                                field: "confidence"
                            }
                        },
                        high_conf: {
                            filter: {
                                range: {
                                    confidence: { gte: 80 }
                                }
                            }
                        }
                    }
                }
            }
        }
    });

    const activeById = Object.fromEntries(
        (activeResponse.body.aggregations?.detectors?.buckets || []).map((bucket) => [
            bucket.key,
            bucket
        ])
    );

    const buckets = catalogDetectors
        .map((catalog) => {
            const bucket = activeById[catalog.detector_id];
            const detectorName =
                bucket?.name?.buckets?.[0]?.key ||
                catalog.detector_name ||
                catalog.detector_id;
            return {
                key: detectorName,
                detector_id: catalog.detector_id,
                detector_name: detectorName,
                detector_category: catalog.detector_category || null,
                entity_type: catalog.entity_type || null,
                doc_count: bucket?.doc_count || 0,
                avg_score: { value: bucket?.avg_score?.value ?? null },
                avg_conf: { value: bucket?.avg_conf?.value ?? null },
                high_conf: { doc_count: bucket?.high_conf?.doc_count || 0 }
            };
        })
        .sort((left, right) => right.doc_count - left.doc_count);

    return {
        hits: activeResponse.body.hits,
        aggregations: {
            detectors: {
                buckets
            }
        }
    };
};

aisocService.DetectorCoverage = async (date_from, date_to) => {
    const catalogResponse = await aiSocOpenSearchClient.search({
        index: getDetectorCatalogIndex(),
        body: {
            size: 100,
            _source: ["detector_id", "detector_name"]
        }
    });

    const catalogHits = catalogResponse.body.hits?.hits || [];
    const catalogDetectorIds = catalogHits
        .map((hit) => hit._source?.detector_id)
        .filter(Boolean);
    const totalDetectors = catalogDetectorIds.length;
    const uniqueDetectorNames = new Set(
        catalogHits
            .map((hit) => hit._source?.detector_name)
            .filter(Boolean)
    ).size;

    if (totalDetectors === 0) {
        return {
            active_detectors: 0,
            total_detectors: 0,
            unique_detector_names: 0,
            coverage: 0
        };
    }

    const activeResponse = await aiSocOpenSearchClient.search({
        index: process.env.ANOMALIES_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            query: withDateFilter({
                terms: { detector_id: catalogDetectorIds }
            }, date_from, date_to),
            aggs: {
                active_detectors: {
                    terms: {
                        field: "detector_id",
                        size: 20
                    }
                },
                active_count: {
                    cardinality: {
                        field: "detector_id"
                    }
                }
            }
        }
    });

    const activeDetectors =
        activeResponse.body.aggregations?.active_count?.value ||
        (activeResponse.body.aggregations?.active_detectors?.buckets || []).length;

    const coverage =
        totalDetectors > 0
            ? Number(((activeDetectors / totalDetectors) * 100).toFixed(2))
            : 0;

    return {
        active_detectors: activeDetectors,
        total_detectors: totalDetectors,
        unique_detector_names: uniqueDetectorNames,
        coverage
    };
};

aisocService.AICconfidenceScore = async (date_from, date_to) => {
    const query = withDateFilter(null, date_from, date_to);
    return (
        await aiSocOpenSearchClient.search({
            index: process.env.RISK_INDEX_NAME,
            body: {
                size: 0,
                track_total_hits: true,
                ...(query && { query }),
                aggs: {
                    avg_confidence: {
                        avg: {
                            field: "confidence_score"
                        }
                    }
                }
            }
        })
    ).body;
};

aisocService.DetectionEfficiency = async (date_from, date_to) => {
    // efficiency = (high-confidence anomalies / total anomalies) * 100
    const highConfidenceQuery = withDateFilter({
        range: { confidence: { gte: 80 } }
    }, date_from, date_to);
    const anomaliesQuery = withDateFilter(null, date_from, date_to);

    const highConfidence = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        ...(highConfidenceQuery && { body: { query: highConfidenceQuery } })
    });

    const anomalies = await aiSocOpenSearchClient.count({
        index: process.env.ANOMALIES_INDEX_NAME,
        ...(anomaliesQuery && { body: { query: anomaliesQuery } })
    });

    const highConfidenceCount = highConfidence.body.count;
    const anomalyCount = anomalies.body.count;

    return {
        high_confidence_count: highConfidenceCount,
        anomaly_count: anomalyCount,
        // legacy alias kept for older UI builds
        incident_count: highConfidenceCount,
        efficiency:
            anomalyCount > 0
                ? Number(((highConfidenceCount / anomalyCount) * 100).toFixed(2))
                : 0
    };
};

// aisocService.LoginAttempts =async (date_from, date_to) => {
//     const query = withDateFilter(null, date_from, date_to);

//     const response = await aiSocOpenSearchClient.search({
//         index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
//         body: {
//             size: 0,
//             track_total_hits: true,
//             ...(query && { query }),
//             aggs: {
//                 total_attempts: {
//                     value_count: {
//                         field: "@timestamp"
//                     }
//                 },
//                 unique_users: {
//                     cardinality: {
//                         field: "user.name"
//                     }
//                 },
//                 users: {
//                     terms: {
//                         field: "user.name",
//                         size: 10000,
//                         order: {
//                             _count: "desc"
//                         }
//                     },
//                     aggs: {
//                         failed_attempts: {
//                             filter: {
//                                 term: {
//                                     "authentication.status": "Failed"
//                                 }
//                             }
//                         },
//                         successful_attempts: {
//                             filter: {
//                                 term: {
//                                     "authentication.status": "Success"
//                                 }
//                             }
//                         },
//                         latest_login: {
//                             max: {
//                                 field: "@timestamp"
//                             }
//                         }
//                     }
//                 }
//             }
//         }
//     });

//     return {
//         total_attempts:
//             response.body.aggregations.total_attempts.value,

//         unique_users:
//             response.body.aggregations.unique_users.value,

//         users: response.body.aggregations.users.buckets.map(user => ({
//             username: user.key,
//             total_attempts: user.doc_count,
//             failed_attempts: user.failed_attempts.doc_count,
//             successful_attempts: user.successful_attempts.doc_count,
//             last_seen: user.latest_login.value_as_string
//         }))
//     };
// };

aisocService.LoginAttempts = async (date_from, date_to, pagination = {}) => {
    const { page, limit, from } = pagination;
    const query = withDateFilter(null, date_from, date_to);
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);

    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                total_attempts: {
                    value_count: {
                        field: '@timestamp'
                    }
                },
                unique_users: {
                    cardinality: {
                        field: 'user.name',
                        precision_threshold: 40000
                    }
                },
                users: {
                    terms: {
                        field: 'user.name',
                        size: termsSize,
                        order: {
                            _count: 'desc'
                        }
                    },
                    aggs: {
                        failed_attempts: {
                            filter: {
                                term: {
                                    'authentication.status': 'Failed'
                                }
                            }
                        },
                        successful_attempts: {
                            filter: {
                                term: {
                                    'authentication.status': 'Success'
                                }
                            }
                        },
                        last_seen: {
                            max: {
                                field: '@timestamp'
                            }
                        }
                    }
                }
            }
        }
    });

    const aggregations = response.body.aggregations;
    const allBuckets = aggregations?.users?.buckets || [];
    const total = aggregations?.unique_users?.value ?? allBuckets.length;
    const users = allBuckets.slice(from, from + limit).map((user) => ({
        username: user.key,
        total_attempts: user.doc_count,
        successful_attempts: user.successful_attempts.doc_count,
        failed_attempts: user.failed_attempts.doc_count,
        last_seen: user.last_seen.value_as_string
    }));

    return withPagination(
        {
            total_attempts: aggregations?.total_attempts?.value || 0,
            unique_users: total,
            users
        },
        { page, limit, total }
    );
};

aisocService.LoginAttemptsCount = async (date_from, date_to, pagination = {}) => {
    const { page, limit, from } = pagination;
    const query = withDateFilter(null, date_from, date_to);
    const termsSize = Math.min(from + limit, MAX_TERMS_FETCH);

    const response = await aiSocOpenSearchClient.search({
        index: process.env.LOGIN_ATTEMPTS_INDEX_NAME,
        body: {
            size: 0,
            track_total_hits: true,
            ...(query && { query }),
            aggs: {
                total_attempts: {
                    value_count: {
                        field: '@timestamp'
                    }
                },
                unique_users: {
                    cardinality: {
                        field: 'user.name',
                        precision_threshold: 40000
                    }
                },
                users: {
                    terms: {
                        field: 'user.name',
                        size: termsSize,
                        order: {
                            _count: 'desc'
                        }
                    },
                    aggs: {
                        failed_attempts: {
                            filter: {
                                term: {
                                    'authentication.status': 'Failed'
                                }
                            }
                        },
                        successful_attempts: {
                            filter: {
                                term: {
                                    'authentication.status': 'Success'
                                }
                            }
                        },
                        last_seen: {
                            max: {
                                field: '@timestamp'
                            }
                        }
                    }
                }
            }
        }
    });

    const aggregations = response.body.aggregations;
    const allBuckets = aggregations?.users?.buckets || [];
    const total = aggregations?.unique_users?.value ?? allBuckets.length;

    const users = allBuckets.slice(from, from + limit).map((user) => ({
        username: user.key,
        total_attempts: user.doc_count,
        successful_attempts: user.successful_attempts.doc_count,
        failed_attempts: user.failed_attempts.doc_count,
        last_seen: user.last_seen.value_as_string
    }));

    return withPagination(
        {
            total_attempts: aggregations?.total_attempts?.value || 0,
            unique_users: total,
            users
        },
        { page, limit, total }
    );
};
module.exports = aisocService;