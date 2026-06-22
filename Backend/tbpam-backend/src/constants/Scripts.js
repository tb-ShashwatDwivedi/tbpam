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

    GET_CONNECTION_IP: (id) =>
        `SELECT parameter_value 
                FROM guacamole_connection_parameter 
            WHERE 
                connection_id = ${id} AND 
                parameter_name = 'hostname' LIMIT 1`,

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

}