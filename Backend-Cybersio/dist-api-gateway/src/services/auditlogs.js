const { query, getStreamingClient } = require("../database/db");
const { ENDPOINT_LABELS } = require("../utils/apiEndpointLabels");
const QueryStream = require("pg-query-stream");




function normalizePath(endpoint = '') {
  let path = endpoint.trim().split('?')[0];

  // Normalize dynamic UUID or ID segments at the end, optionally followed by an action
  // Examples:
  //   /tbsiem/reportSchedule/<uuid>/pause   -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>/resume  -> /tbsiem/reportSchedule
  //   /tbsiem/reportSchedule/<uuid>         -> /tbsiem/reportSchedule
  path = path.replace(/\/[0-9a-fA-F-]+(\/(pause|resume))?$/, '');

  return path;
}

function getEndpointLabel(method = '', endpoint = '') {
    const requestPath = (endpoint || '').trim().split('?')[0];
    const normalizedPath = normalizePath(endpoint);
    const methodKey = method.toUpperCase().trim();
    let lookupPath = normalizedPath;

    // Exact match first
    let key = `${methodKey} ${lookupPath}`;
    if (ENDPOINT_LABELS[key]) {
      return ENDPOINT_LABELS[key];
    }

    // Fallback: trim trailing dynamic segments until a base route matches.
    // Example: /tbsiem/indexManagement/policy/<id> -> /tbsiem/indexManagement/policy
    while (lookupPath.includes('/')) {
      lookupPath = lookupPath.replace(/\/[^/]+$/, '');
      if (!lookupPath) break;
      key = `${methodKey} ${lookupPath}`;
      if (ENDPOINT_LABELS[key]) {
        return ENDPOINT_LABELS[key];
      }
    }

    if (normalizedPath.startsWith('/api/')) {
      const fallbackKey = `${methodKey} /api/`;
      return ENDPOINT_LABELS[fallbackKey] || null;
    }

    // Match route labels that use Express-style params, e.g. /path/:id/action
    for (const [labelKey, label] of Object.entries(ENDPOINT_LABELS)) {
      if (!labelKey.startsWith(`${methodKey} `)) continue;
      const routePath = labelKey.slice(methodKey.length + 1);
      if (!routePath.includes(":")) continue;
      const matcher = new RegExp(
        `^${routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[^/]+/g, "[^/]+")}$`,
      );
      if (matcher.test(requestPath)) {
        return label;
      }
    }

    return null;
}


function buildSummary(method = '', endpoint = '', statusCode = 0) {
  const label = getEndpointLabel(method, endpoint) || `${(method || '').toUpperCase()} ${(endpoint || '').trim()}`;
  const outcome = statusCode >= 200 && statusCode < 300 ? 'Success' : 'Failed';
  return `${label} - ${outcome} `;
}

const auditLogs = {};
// auditLogs.insertLog = async (payload = {}) => {
//     const {
//         userId = null,
//         username = null,
//         productId = null,
//         serviceName = null,
//         method = null,
//         endpoint = null,
//         statusCode = null,
//         ipAddress = null,
//         userAgent = null,
//         responseTimeMs = null,
//         metadata = {},
//         summary = null
//     } = payload;

//     const result = await query(
//         `
//         INSERT INTO cybersio_audit_logs
//         (user_id, username, product_id, service_name, method, endpoint, status_code,
//          ip_address, user_agent, response_time_ms, metadata, summary)
//         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
//         RETURNING *;
//         `,
//         [
//             userId,
//             username,
//             productId,
//             serviceName,
//             method,
//             endpoint,
//             statusCode,
//             ipAddress,
//             userAgent,
//             responseTimeMs,
//             metadata,
//             summary
//         ],
//         { isWrite: true }
//     );

//     return result.rows[0];
// };

auditLogs.getLogs = async (page, limit, search) => {
    const offset = page * limit;
    const result = await query(
        `
       SELECT *
        FROM cybersio_audit_logs 
        WHERE
        created_at::TEXT ILIKE $3 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $3 OR
        username ILIKE $3 OR
        service_name ILIKE $3 OR
        ip_address ILIKE $3 OR
        user_agent ILIKE $3 OR
        COALESCE(summary, '') ILIKE $3
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2;
        `,
        [limit, offset, `%${search}%`]
    );
    const totalResult = await query(
        `
        SELECT COUNT(*) FROM cybersio_audit_logs
        WHERE
        created_at::TEXT ILIKE $1 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $1 OR
        username ILIKE $1 OR
        service_name ILIKE $1 OR
        ip_address ILIKE $1 OR
        user_agent ILIKE $1 OR
        COALESCE(summary, '') ILIKE $1
        `,
        [`%${search}%`]
    );
    const pagination = {
        page,
        limit,
        total: parseInt(totalResult.rows[0].count),
        totalPages: Math.ceil(totalResult.rows[0].count / limit)
    }
    return { data: result.rows, pagination };

}


const DOWNLOAD_SQL = `
    SELECT 
        created_at,
        username,
        service_name,
        ip_address,
        summary
    FROM cybersio_audit_logs
    WHERE
        created_at::TEXT ILIKE $1 OR
        to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'DD/MM/YYYY, HH24:MI:SS') ILIKE $1 OR
        username ILIKE $1 OR
        service_name ILIKE $1 OR
        ip_address ILIKE $1 OR
        COALESCE(summary, '') ILIKE $1
    ORDER BY created_at DESC
`;

auditLogs.downloadLogsStream = async (search = "") => {
    const client = await getStreamingClient();
    const queryStream = new QueryStream(DOWNLOAD_SQL, [`%${search}%`]);
    const stream = client.query(queryStream);
    const release = () => client.release();
    stream.on("error", release);
    stream.on("end", release);
    return { stream, release };
};
module.exports = auditLogs;
module.exports.buildSummary = buildSummary;
module.exports.getEndpointLabel = getEndpointLabel;
module.exports.ENDPOINT_LABELS = ENDPOINT_LABELS; 