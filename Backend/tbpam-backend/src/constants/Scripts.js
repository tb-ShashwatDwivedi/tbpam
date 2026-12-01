/**
 * Guacamole stores no role column: a user's effective PAM role is derived from its
 * system permissions, held directly or inherited from a user group. An explicit
 * `user_profiles.role` override stays authoritative when present.
 * Requires `guacamole_user gu` and `user_profiles up` in scope.
 */
const PAM_EFFECTIVE_ROLE = `
    COALESCE(
        up.role,
        CASE
            WHEN EXISTS (
                SELECT 1
                FROM guacamole_system_permission gsp
                WHERE gsp.entity_id = gu.entity_id
                  AND gsp.permission = 'ADMINISTER'
            ) OR EXISTS (
                SELECT 1
                FROM guacamole_user_group_member ugm
                INNER JOIN guacamole_user_group ug
                    ON ug.user_group_id = ugm.user_group_id
                INNER JOIN guacamole_system_permission gsp
                    ON gsp.entity_id = ug.entity_id
                   AND gsp.permission = 'ADMINISTER'
                WHERE ugm.member_entity_id = gu.entity_id
            ) THEN 'ADMINISTER'
            WHEN EXISTS (
                SELECT 1
                FROM guacamole_system_permission gsp
                WHERE gsp.entity_id = gu.entity_id
                  AND gsp.permission = 'AUDIT'
            ) OR EXISTS (
                SELECT 1
                FROM guacamole_user_group_member ugm
                INNER JOIN guacamole_user_group ug
                    ON ug.user_group_id = ugm.user_group_id
                INNER JOIN guacamole_system_permission gsp
                    ON gsp.entity_id = ug.entity_id
                   AND gsp.permission = 'AUDIT'
                WHERE ugm.member_entity_id = gu.entity_id
            ) THEN 'AUDIT'
            ELSE 'USER'
        END
    )`;

/**
 * Guacamole: connection_name (asset) ↔ hostname parameter (IP or DNS).
 * Used for account discovery target resolution.
 */
export const script = {
    TOTAL_USERS: `SELECT COUNT(*) FROM guacamole_user`,
    TOTAL_CONNECTIONS: `SELECT COUNT(*) FROM guacamole_connection`,
    CURRENT_ASSETS: `SELECT COUNT(connection_name) AS current_asset FROM guacamole_connection`,
    TOTAL_ACTIVE_CONNECTIONS: `SELECT COUNT(*) FROM guacamole_connection WHERE disabled = false AND expired = false`,
    
    /** $1 = text[] of connection_name values; LEFT JOIN surfaces missing hostname rows */
    GET_HOSTNAMES_BY_CONNECTION_NAMES: `
        SELECT c.connection_id,
               c.connection_name,
               p.parameter_value AS hostname
        FROM guacamole_connection c
        LEFT JOIN guacamole_connection_parameter p
          ON p.connection_id = c.connection_id
         AND p.parameter_name = 'hostname'
        WHERE c.connection_name = ANY($1::text[])
    `,

    /** All non-empty hostname parameters for connections (deduplicated). */
    GET_ALL_HOSTIPS_FROM_GUACAMOLE: `
        SELECT DISTINCT TRIM(p.parameter_value) AS hostname
        FROM guacamole_connection c
        INNER JOIN guacamole_connection_parameter p
          ON p.connection_id = c.connection_id
         AND p.parameter_name = 'hostname'
        WHERE TRIM(COALESCE(p.parameter_value, '')) <> ''
    `,

    GET_CONNECTION_IP: `
        SELECT parameter_value
        FROM guacamole_connection_parameter
        WHERE connection_id = $1::int
          AND parameter_name = 'hostname'
        LIMIT 1`,

    COUNT_ACTIVE_CONNECTION_SESSIONS: `
        SELECT COUNT(*)::int AS count
        FROM guacamole_connection_history
        WHERE connection_id = $1::int
          AND end_date IS NULL`,

    COUNT_CONNECTION_SESSIONS_SINCE: `
        SELECT COUNT(*)::int AS count
        FROM guacamole_connection_history
        WHERE connection_id = $1::int
          AND start_date >= $2::timestamptz`,

    GET_CONNECTION_IPS_BY_IDS: `
        SELECT connection_id,
               NULLIF(TRIM(parameter_value), '') AS hostname
        FROM guacamole_connection_parameter
        WHERE parameter_name = 'hostname'
          AND connection_id = ANY($1::int[])
    `,

    GET_CONNECTION_NAMES_BY_IDS: (ids) =>
        `SELECT connection_id, connection_name 
            FROM guacamole_connection 
         WHERE connection_id = ANY(ARRAY[${ids.map(Number).join(',')}]::int[])`,

    /** All Guacamole connections for asset request / browse UIs */
    LIST_CONNECTION_ASSETS: `
        SELECT
            gc.connection_id,
            gc.connection_name,
            COALESCE(gc.protocol, '') AS protocol
        FROM guacamole_connection gc
        ORDER BY gc.connection_name ASC
    `,

    REMOVE_CONNECTION_FROM_ACL_POLICIES: (id) => `
        UPDATE acl_policy
        SET devices = (
            SELECT jsonb_agg(value)
            FROM jsonb_array_elements(devices) AS value
            WHERE value <> '"${id}"'
        )
        WHERE devices ? '${id}'`,

    SET_CONNECTION_VAULT_PASSWORD: `
        INSERT 
            INTO guacamole_connection_parameter
        (connection_id, parameter_name, parameter_value)
            VALUES ($1 , 'password', $2)
        ON CONFLICT (connection_id, parameter_name)
            DO UPDATE SET parameter_value = EXCLUDED.parameter_value;
        `,
    SET_CONNECTION_VAULT_USERNAME: `
        INSERT 
            INTO guacamole_connection_parameter
        (connection_id, parameter_name, parameter_value)
            VALUES ($1 , 'username', $2)
        ON CONFLICT (connection_id, parameter_name)
            DO UPDATE SET parameter_value = EXCLUDED.parameter_value;
        `,
            /** Guacamole/tbPAM users with ADMINISTER (direct or via admin user group) */
    PAM_KPI_TOTAL_PRIVILEGED_ACCOUNTS: `
    SELECT COUNT(DISTINCT gu.user_id)::int AS count
    FROM guacamole_user gu
    INNER JOIN guacamole_entity ue
        ON ue.entity_id = gu.entity_id
       AND ue.type = 'USER'
    WHERE gu.disabled = false
      AND gu.expired = false
      AND (
          EXISTS (
              SELECT 1
              FROM guacamole_system_permission gsp
              WHERE gsp.entity_id = ue.entity_id
                AND gsp.permission = 'ADMINISTER'
          )
          OR EXISTS (
              SELECT 1
              FROM guacamole_user_group_member ugm
              INNER JOIN guacamole_user_group ug
                  ON ug.user_group_id = ugm.user_group_id
              INNER JOIN guacamole_system_permission gsp
                  ON gsp.entity_id = ug.entity_id
                 AND gsp.permission = 'ADMINISTER'
              WHERE ugm.member_entity_id = ue.entity_id
          )
      )
`,

PAM_KPI_APPROVED_REQUESTS: `
    SELECT COUNT(*)::int AS count
    FROM asset_requests
    WHERE LOWER(status) = 'approved'
`,

PAM_KPI_DENIED_REQUESTS: `
    SELECT COUNT(*)::int AS count
    FROM asset_requests
    WHERE LOWER(status) IN ('rejected', 'denied')
`,

PAM_KPI_SESSION_RECORDING_COVERAGE: `
    SELECT
        COUNT(*)::int AS total_sessions,
        COUNT(*) FILTER (
            WHERE EXISTS (
                SELECT 1
                FROM guacamole_connection_parameter p
                WHERE p.connection_id = h.connection_id
                  AND p.parameter_name = 'recording-path'
                  AND TRIM(COALESCE(p.parameter_value, '')) <> ''
            )
        )::int AS recorded_sessions
    FROM guacamole_connection_history h
`,

PAM_KPI_DORMANT_PRIVILEGED_ACCOUNTS: `
    SELECT COUNT(DISTINCT gu.user_id)::int AS count
    FROM guacamole_user gu
    INNER JOIN guacamole_entity ue
        ON ue.entity_id = gu.entity_id
       AND ue.type = 'USER'
    WHERE gu.disabled = false
      AND gu.expired = false
      AND (
          EXISTS (
              SELECT 1
              FROM guacamole_system_permission gsp
              WHERE gsp.entity_id = ue.entity_id
                AND gsp.permission = 'ADMINISTER'
          )
          OR EXISTS (
              SELECT 1
              FROM guacamole_user_group_member ugm
              INNER JOIN guacamole_user_group ug
                  ON ug.user_group_id = ugm.user_group_id
              INNER JOIN guacamole_system_permission gsp
                  ON gsp.entity_id = ug.entity_id
                 AND gsp.permission = 'ADMINISTER'
              WHERE ugm.member_entity_id = ue.entity_id
          )
      )
      AND (
          NOT EXISTS (
              SELECT 1
              FROM guacamole_user_history uh
              WHERE uh.user_id = gu.user_id
          )
          OR (
              SELECT MAX(uh.start_date)
              FROM guacamole_user_history uh
              WHERE uh.user_id = gu.user_id
          ) < (CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 day'))
      )
`,

PAM_GRAPH_PRIVILEGED_SESSION_ACTIVITY: `
    SELECT
        DATE_TRUNC('day', login_time) AS activity_time,
        COUNT(session_id)::int AS session_count
    FROM login_logs
    WHERE session_id IS NOT NULL
      AND TRIM(session_id) <> ''
    GROUP BY DATE_TRUNC('day', login_time)
    ORDER BY activity_time ASC
`,

PAM_GRAPH_ACCESS_GOVERNANCE_ANALYTICS: `
    SELECT
        LOWER(status) AS approval_status,
        COUNT(id)::int AS request_count
    FROM asset_requests
    GROUP BY LOWER(status)
    ORDER BY approval_status ASC
`,

// ═══════════════════════════════════════════════════════════════════════════
// Privileged Session Anomaly Detection (Analytics module)
//
// The FRS entities privileged_users / target_servers / user_server_access /
// sessions are projected at query time from Guacamole tables joined with the
// tbPAM enrichment tables (user_profiles, server_profiles, session_metrics).
// Only `anomalies` and `anomaly_config` are physical, writable tables.
// MFA (totp_enabled) is owned by the Cybersio API Gateway DB (users.totp_enabled)
// and is joined in analytics.service via queryCybersio — not Guacamole attributes.
// ═══════════════════════════════════════════════════════════════════════════

// ── privileged_users projection ──────────────────────────────────────────────
ANALYTICS_LIST_PRIVILEGED_USERS: `
    SELECT
        gu.user_id                          AS id,
        ge.name                             AS username,
        gu.full_name                        AS display_name,
        gu.email_address                    AS email,
        ${PAM_EFFECTIVE_ROLE}               AS role,
        COALESCE(up.clearance_level, 1)     AS clearance_level,
        COALESCE(
            up.status,
            CASE
                WHEN gu.disabled THEN 'locked'
                WHEN gu.expired  THEN 'suspended'
                ELSE 'active'
            END
        )                                   AS status,
        FALSE                               AS mfa_enabled,
        (
            SELECT MAX(uh.start_date)
            FROM guacamole_user_history uh
            WHERE uh.user_id = gu.user_id
        )                                   AS last_login_at,
        (
            SELECT COUNT(*)::int
            FROM anomalies a
            WHERE a.user_id = gu.user_id
              AND LOWER(COALESCE(a.status, '')) = 'open'
        )                                   AS open_anomalies,
        (
            SELECT COUNT(*)::int
            FROM guacamole_connection_history h
            WHERE h.user_id = gu.user_id
              AND h.end_date IS NULL
        )                                   AS live_sessions
    FROM guacamole_user gu
    JOIN guacamole_entity ge
        ON ge.entity_id = gu.entity_id AND ge.type = 'USER'
    LEFT JOIN user_profiles up
        ON up.guac_user_id = gu.user_id
`,

ANALYTICS_GET_PRIVILEGED_USER_BY_ID: `
    SELECT
        gu.user_id                          AS id,
        ge.name                             AS username,
        gu.full_name                        AS display_name,
        gu.email_address                    AS email,
        ${PAM_EFFECTIVE_ROLE}               AS role,
        COALESCE(up.clearance_level, 1)     AS clearance_level,
        COALESCE(
            up.status,
            CASE
                WHEN gu.disabled THEN 'locked'
                WHEN gu.expired  THEN 'suspended'
                ELSE 'active'
            END
        )                                   AS status,
        FALSE                               AS mfa_enabled,
        (
            SELECT MAX(uh.start_date)
            FROM guacamole_user_history uh
            WHERE uh.user_id = gu.user_id
        )                                   AS last_login_at
    FROM guacamole_user gu
    JOIN guacamole_entity ge
        ON ge.entity_id = gu.entity_id AND ge.type = 'USER'
    LEFT JOIN user_profiles up
        ON up.guac_user_id = gu.user_id
    WHERE gu.user_id = $1
`,

ANALYTICS_UPSERT_USER_PROFILE: `
    INSERT INTO user_profiles (guac_user_id, clearance_level, role, status, updated_at)
    VALUES ($1, COALESCE($2, 1), $3, COALESCE($4, 'active'), now())
    ON CONFLICT (guac_user_id) DO UPDATE SET
        clearance_level = COALESCE($2, user_profiles.clearance_level),
        role            = COALESCE($3, user_profiles.role),
        status          = COALESCE($4, user_profiles.status),
        updated_at      = now()
    RETURNING *
`,

ANALYTICS_USER_STATS: `
    SELECT
        COUNT(*)::int AS total_accounts,
        COUNT(*) FILTER (
            WHERE COALESCE(
                up.status,
                CASE
                    WHEN gu.disabled THEN 'locked'
                    WHEN gu.expired  THEN 'suspended'
                    ELSE 'active'
                END
            ) = 'active'
        )::int AS active_accounts,
        COUNT(*) FILTER (
            WHERE COALESCE(up.clearance_level, 1) >= $1
        )::int AS l4_plus_clearance
    FROM guacamole_user gu
    JOIN guacamole_entity ge
        ON ge.entity_id = gu.entity_id AND ge.type = 'USER'
    LEFT JOIN user_profiles up
        ON up.guac_user_id = gu.user_id
`,

CYBERSIO_MFA_BY_USERNAME: `
    SELECT LOWER(user_name) AS username, totp_enabled
    FROM users
    WHERE COALESCE(is_deleted, false) = false
`,

ANALYTICS_SET_USER_STATUS: `
    INSERT INTO user_profiles (guac_user_id, status, updated_at)
    VALUES ($1, $2, now())
    ON CONFLICT (guac_user_id) DO UPDATE SET
        status = $2, updated_at = now()
    RETURNING *
`,

// ── target_servers projection ────────────────────────────────────────────────
ANALYTICS_LIST_TARGET_SERVERS: `
    SELECT
        gc.connection_id                    AS id,
        gc.connection_name                  AS hostname,
        hp.parameter_value                  AS ip_address,
        gc.protocol                         AS protocol,
        COALESCE(sp.environment, 'production') AS environment,
        COALESCE(sp.criticality, 'medium')  AS criticality,
        sp.os                               AS os,
        sp.owner_team                       AS owner_team
    FROM guacamole_connection gc
    LEFT JOIN guacamole_connection_parameter hp
        ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
    LEFT JOIN server_profiles sp
        ON sp.connection_id = gc.connection_id
`,

ANALYTICS_GET_TARGET_SERVER_BY_ID: `
    SELECT
        gc.connection_id                    AS id,
        gc.connection_name                  AS hostname,
        hp.parameter_value                  AS ip_address,
        gc.protocol                         AS protocol,
        COALESCE(sp.environment, 'production') AS environment,
        COALESCE(sp.criticality, 'medium')  AS criticality,
        sp.os                               AS os,
        sp.owner_team                       AS owner_team
    FROM guacamole_connection gc
    LEFT JOIN guacamole_connection_parameter hp
        ON hp.connection_id = gc.connection_id AND hp.parameter_name = 'hostname'
    LEFT JOIN server_profiles sp
        ON sp.connection_id = gc.connection_id
    WHERE gc.connection_id = $1
`,

ANALYTICS_UPSERT_SERVER_PROFILE: `
    INSERT INTO server_profiles (connection_id, environment, criticality, os, owner_team, updated_at)
    VALUES ($1, COALESCE($2, 'production'), COALESCE($3, 'medium'), $4, $5, now())
    ON CONFLICT (connection_id) DO UPDATE SET
        environment = COALESCE($2, server_profiles.environment),
        criticality = COALESCE($3, server_profiles.criticality),
        os          = COALESCE($4, server_profiles.os),
        owner_team  = COALESCE($5, server_profiles.owner_team),
        updated_at  = now()
    RETURNING *
`,

// ── user_server_access projection (direct grants) ────────────────────────────
ANALYTICS_LIST_USER_SERVER_ACCESS: `
    SELECT
        (gcp.entity_id::text || ':' || gcp.connection_id::text) AS id,
        gu.user_id          AS user_id,
        ge.name             AS username,
        gcp.connection_id   AS server_id,
        gc.connection_name  AS hostname
    FROM guacamole_connection_permission gcp
    JOIN guacamole_entity ge
        ON ge.entity_id = gcp.entity_id AND ge.type = 'USER'
    JOIN guacamole_user gu
        ON gu.entity_id = ge.entity_id
    JOIN guacamole_connection gc
        ON gc.connection_id = gcp.connection_id
    WHERE gcp.permission = 'READ'
`,

ANALYTICS_LIST_ACCESS_FOR_USER: `
    SELECT
        (gcp.entity_id::text || ':' || gcp.connection_id::text) AS id,
        gu.user_id          AS user_id,
        ge.name             AS username,
        gcp.connection_id   AS server_id,
        gc.connection_name  AS hostname
    FROM guacamole_connection_permission gcp
    JOIN guacamole_entity ge
        ON ge.entity_id = gcp.entity_id AND ge.type = 'USER'
    JOIN guacamole_user gu
        ON gu.entity_id = ge.entity_id
    JOIN guacamole_connection gc
        ON gc.connection_id = gcp.connection_id
    WHERE gcp.permission = 'READ' AND gu.user_id = $1
`,

ANALYTICS_HAS_ACCESS: `
    SELECT 1
    FROM guacamole_connection_permission gcp
    JOIN guacamole_user gu ON gu.entity_id = gcp.entity_id
    WHERE gu.user_id = $1 AND gcp.connection_id = $2 AND gcp.permission = 'READ'
    LIMIT 1
`,

// ── sessions projection (from history + session_metrics) ──────────────────────
ANALYTICS_LIST_SESSIONS: `
    SELECT
        h.history_id                        AS history_id,
        h.history_id                        AS id,
        h.user_id                           AS user_id,
        h.username                          AS username,
        h.connection_id                     AS server_id,
        h.connection_name                   AS server_name,
        gc.protocol                         AS protocol,
        h.remote_host                       AS source_ip,
        h.start_date                        AS started_at,
        h.end_date                          AS ended_at,
        CASE WHEN h.end_date IS NULL THEN 'active' ELSE 'completed' END AS status,
        GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(h.end_date, now()) - h.start_date))::int) AS duration_seconds,
        COALESCE(sm.risk_score, 0)          AS risk_score,
        COALESCE(sm.reconnect_count, 0)     AS reconnect_count,
        sm.source_device                    AS source_device
    FROM guacamole_connection_history h
    LEFT JOIN guacamole_connection gc
        ON gc.connection_id = h.connection_id
    LEFT JOIN session_metrics sm
        ON sm.session_id = h.history_id::text
    WHERE h.user_id IS NOT NULL
`,

ANALYTICS_SESSIONS_COUNT_BASE: `
    SELECT COUNT(*)::int AS total
    FROM guacamole_connection_history h
    LEFT JOIN guacamole_connection gc ON gc.connection_id = h.connection_id
    LEFT JOIN session_metrics sm ON sm.session_id = h.history_id::text
`,

ANALYTICS_RECORD_RECONNECT: `
    INSERT INTO session_metrics (session_id, reconnect_count, updated_at)
    VALUES ($1, 1, now())
    ON CONFLICT (session_id) DO UPDATE SET
        reconnect_count = session_metrics.reconnect_count + 1,
        updated_at = now()
    RETURNING *
`,

// ── Dashboard KPI helpers ────────────────────────────────────────────────────
ANALYTICS_KPI_ACTIVE_SESSIONS: `
    SELECT COUNT(*)::int AS count
    FROM guacamole_connection_history WHERE end_date IS NULL
`,
ANALYTICS_KPI_ACTIVE_USERS: `
    SELECT COUNT(*)::int AS count
    FROM guacamole_user WHERE disabled = false AND expired = false
`,
ANALYTICS_KPI_TOTAL_SERVERS: `SELECT COUNT(*)::int AS count FROM guacamole_connection`,
ANALYTICS_KPI_TOTAL_USERS: `SELECT COUNT(*)::int AS count FROM guacamole_user`,
ANALYTICS_KPI_AVG_ACTIVE_RISK: `
    SELECT COALESCE(ROUND(AVG(sm.risk_score)), 0)::int AS avg_risk
    FROM guacamole_connection_history h
    JOIN session_metrics sm ON sm.session_id = h.history_id::text
    WHERE h.end_date IS NULL
`,
ANALYTICS_SESSION_STATS: `
    SELECT
        COUNT(*)::int AS active_sessions,
        COUNT(*) FILTER (WHERE COALESCE(sm.risk_score, 0) >= $1)::int AS high_risk_sessions,
        COALESCE(ROUND(AVG(COALESCE(sm.risk_score, 0))), 0)::int AS avg_risk_score,
        COUNT(DISTINCT gc.protocol) FILTER (WHERE gc.protocol IS NOT NULL)::int AS protocols
    FROM guacamole_connection_history h
    LEFT JOIN guacamole_connection gc ON gc.connection_id = h.connection_id
    LEFT JOIN session_metrics sm ON sm.session_id = h.history_id::text
    WHERE h.end_date IS NULL AND h.user_id IS NOT NULL
`,
ANALYTICS_KPI_OPEN_ANOMALIES: `SELECT COUNT(*)::int AS count FROM anomalies WHERE status = 'open'`,
ANALYTICS_KPI_CRITICAL_ANOMALIES: `
    SELECT COUNT(*)::int AS count FROM anomalies
    WHERE status = 'open' AND severity = 'critical'
`,
ANALYTICS_CHART_ANOMALIES_BY_TYPE: `
    SELECT type, COUNT(*)::int AS count FROM anomalies GROUP BY type
`,
ANALYTICS_CHART_ANOMALIES_BY_SEVERITY: `
    SELECT severity, COUNT(*)::int AS count FROM anomalies GROUP BY severity
`,
ANALYTICS_CHART_SESSIONS_HOURLY_24H: `
    SELECT
        EXTRACT(EPOCH FROM date_trunc('hour', start_date))::bigint AS hour_epoch,
        COUNT(*)::int AS count
    FROM guacamole_connection_history
    WHERE start_date >= now() - INTERVAL '24 hours'
    GROUP BY 1 ORDER BY 1 ASC
`,
ANALYTICS_RECENT_ANOMALIES: `
    SELECT * FROM anomalies ORDER BY detected_at DESC LIMIT $1
`,

// ── Detector queries (thresholds bound at call time) ─────────────────────────
ANALYTICS_DET_SESSION_DURATION_EXCEEDED: `
    SELECT h.history_id, h.user_id, h.username, h.connection_id,
           ROUND(EXTRACT(EPOCH FROM (now() - h.start_date)) / 60)::int AS observed_minutes
    FROM guacamole_connection_history h
    WHERE h.end_date IS NULL AND h.user_id IS NOT NULL
      AND EXTRACT(EPOCH FROM (now() - h.start_date)) / 60 > $1
`,
ANALYTICS_DET_MULTIPLE_CONCURRENT_SESSIONS: `
    SELECT h.user_id, MIN(h.username) AS username, COUNT(*)::int AS observed
    FROM guacamole_connection_history h
    WHERE h.end_date IS NULL AND h.user_id IS NOT NULL
    GROUP BY h.user_id
    HAVING COUNT(*) > $1
`,
ANALYTICS_DET_UNAUTHORIZED_SERVER_ACCESS: `
    SELECT h.history_id, h.user_id, h.username, h.connection_id
    FROM guacamole_connection_history h
    WHERE h.end_date IS NULL
      AND h.user_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM guacamole_connection_permission gcp
          JOIN guacamole_user gu ON gu.entity_id = gcp.entity_id
          WHERE gu.user_id = h.user_id
            AND gcp.connection_id = h.connection_id
            AND gcp.permission = 'READ'
      )
      AND NOT EXISTS (
          SELECT 1
          FROM guacamole_user gu
          JOIN guacamole_user_group_member ugm ON ugm.member_entity_id = gu.entity_id
          JOIN guacamole_user_group ug ON ug.user_group_id = ugm.user_group_id
          JOIN guacamole_connection_permission gcp2 ON gcp2.entity_id = ug.entity_id
          WHERE gu.user_id = h.user_id
            AND gcp2.connection_id = h.connection_id
            AND gcp2.permission = 'READ'
      )
      AND NOT EXISTS (
          SELECT 1
          FROM guacamole_user gu
          JOIN guacamole_system_permission gsp ON gsp.entity_id = gu.entity_id
          WHERE gu.user_id = h.user_id
            AND gsp.permission = 'ADMINISTER'
      )
      AND NOT EXISTS (
          SELECT 1
          FROM guacamole_user gu
          JOIN guacamole_user_group_member ugm ON ugm.member_entity_id = gu.entity_id
          JOIN guacamole_user_group ug ON ug.user_group_id = ugm.user_group_id
          JOIN guacamole_system_permission gsp ON gsp.entity_id = ug.entity_id
          WHERE gu.user_id = h.user_id
            AND gsp.permission = 'ADMINISTER'
      )
      -- Same authorization as assetRequestService.checkAssetAccess (approved + calendar window).
      AND NOT EXISTS (
          SELECT 1
          FROM asset_requests ar
          WHERE ar.type = 'Asset'
            AND ar.status = 'approved'
            AND ar.username = h.username
            AND TRIM(ar.asset_id) = TRIM(h.connection_id::text)
            AND $1::date >= ar.start_date
            AND $1::date <= ar.end_date
      )
`,
ANALYTICS_DET_FREQUENT_RECONNECTS: `
    SELECT h.user_id, MIN(h.username) AS username, h.connection_id,
           COUNT(*)::int AS observed
    FROM guacamole_connection_history h
    WHERE h.start_date >= now() - ($2::int * INTERVAL '1 minute')
      AND h.user_id IS NOT NULL
    GROUP BY h.user_id, h.connection_id
    HAVING COUNT(*) > $1
`,
ANALYTICS_DET_UNUSUAL_VOLUME: `
    SELECT h.user_id, MIN(h.username) AS username, COUNT(*)::int AS observed
    FROM guacamole_connection_history h
    WHERE h.start_date >= now() - ($2::int * INTERVAL '1 minute')
      AND h.user_id IS NOT NULL
    GROUP BY h.user_id
    HAVING COUNT(*) > $1
`,

ANALYTICS_INSERT_ANOMALY: `
    INSERT INTO anomalies
        (type, severity, status, description, recommended_action,
         user_id, username, session_id, connection_id, metadata, fingerprint, detected_at)
    VALUES ($1, $2, 'open', $3, $4, $5, $6, $7, $8, $9::jsonb, $10, now())
    ON CONFLICT (fingerprint) DO NOTHING
    RETURNING *
`,

ANALYTICS_OPEN_ANOMALY_EXISTS: `
    SELECT id
    FROM anomalies
    WHERE type = $1
      AND status = 'open'
      AND (
          ($2::varchar IS NOT NULL AND session_id = $2)
          OR (
              $2::varchar IS NULL
              AND user_id IS NOT DISTINCT FROM $3::integer
              AND connection_id IS NOT DISTINCT FROM $4::integer
          )
      )
    LIMIT 1
`,

    // ── Host auth ingestion / correlation ───────────────────────────────────────
    HOST_AUTH_INSERT_RAW: `
        INSERT INTO host_auth_raw_logs
            (source_os, collector_type, raw_message, raw_payload, parse_status, parse_error, ingest_fingerprint)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
        ON CONFLICT (ingest_fingerprint) DO NOTHING
        RETURNING *
    `,

    HOST_AUTH_UPDATE_RAW_STATUS: `
        UPDATE host_auth_raw_logs
        SET parse_status = $2, parse_error = $3
        WHERE id = $1
        RETURNING *
    `,

    HOST_AUTH_INSERT_EVENT: `
        INSERT INTO host_auth_events
            (raw_log_id, source_os, event_time, hostname, host_ip, username,
             source_client_ip, process_name, pid, auth_result, auth_method,
             message, normalized, connection_id, correlation_status, ingest_fingerprint)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, 'pending', $15)
        ON CONFLICT (ingest_fingerprint) DO NOTHING
        RETURNING *
    `,

    HOST_AUTH_UPDATE_CORRELATION: `
        UPDATE host_auth_events
        SET correlation_status = $2,
            matched_history_id = $3,
            connection_id = COALESCE($4, connection_id),
            correlation_reason = $5,
            correlated_at = now()
        WHERE id = $1
        RETURNING *
    `,

    HOST_AUTH_RESOLVE_CONNECTION_BY_HOST: `
        SELECT DISTINCT gc.connection_id,
               gc.connection_name,
               NULLIF(TRIM(hp.parameter_value), '') AS hostname
        FROM guacamole_connection gc
        JOIN guacamole_connection_parameter hp
          ON hp.connection_id = gc.connection_id
         AND hp.parameter_name = 'hostname'
        WHERE lower(trim(hp.parameter_value)) = lower(trim($1))
           OR hp.parameter_value = $2
           OR lower(trim(gc.connection_name)) = lower(trim($1))
        LIMIT 5
    `,

    HOST_AUTH_CORRELATE_SESSION: `
        SELECT h.history_id,
               h.user_id,
               h.username,
               h.connection_id,
               h.remote_host,
               h.start_date,
               h.end_date
        FROM guacamole_connection_history h
        JOIN guacamole_connection gc ON gc.connection_id = h.connection_id
        LEFT JOIN guacamole_connection_parameter hp
          ON hp.connection_id = h.connection_id
         AND hp.parameter_name = 'hostname'
        WHERE (
            ($1::integer IS NOT NULL AND h.connection_id = $1::integer)
            OR lower(trim(COALESCE(hp.parameter_value, ''))) = lower(trim($2))
            OR hp.parameter_value = $3
            OR lower(trim(gc.connection_name)) = lower(trim($2))
        )
          AND lower(trim(h.username)) = lower(trim($4))
          AND h.start_date <= ($5::timestamptz + ($6::text || ' seconds')::interval)
          AND COALESCE(h.end_date, now()) >= ($5::timestamptz - ($6::text || ' seconds')::interval)
        ORDER BY ABS(EXTRACT(EPOCH FROM (h.start_date - $5::timestamptz))) ASC
        LIMIT 1
    `,

    HOST_AUTH_INSERT_BYPASS_INCIDENT: `
        INSERT INTO access_bypass_incidents
            (host_auth_event_id, severity, source_os, hostname, username,
             source_client_ip, connection_id, matched_history_id, reason,
             alert_metadata, fingerprint, notification_event_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)
        ON CONFLICT (fingerprint) DO NOTHING
        RETURNING *
    `,

    HOST_AUTH_PURGE_OLD_RAW: `
        DELETE FROM host_auth_raw_logs
        WHERE received_at < now() - ($1::text || ' days')::interval
    `,

    HOST_AUTH_PURGE_OLD_EVENTS: `
        DELETE FROM host_auth_events
        WHERE received_at < now() - ($1::text || ' days')::interval
          AND correlation_status IN ('verified', 'ignored')
    `,

ANALYTICS_RECOMPUTE_SESSION_RISK: `
    INSERT INTO session_metrics (session_id, connection_id, username, risk_score, updated_at)
    SELECT
        $1::varchar,
        $2::integer,
        $3::varchar,
        LEAST(100, COALESCE(SUM(
            CASE a.severity
                WHEN 'critical' THEN 40
                WHEN 'high'     THEN 25
                WHEN 'medium'   THEN 10
                WHEN 'low'      THEN 5
                ELSE 0
            END), 0))::int,
        now()
    FROM anomalies a
    WHERE a.session_id = $1::varchar AND a.status = 'open'
    ON CONFLICT (session_id) DO UPDATE SET
        risk_score = EXCLUDED.risk_score,
        updated_at = now()
`,

}