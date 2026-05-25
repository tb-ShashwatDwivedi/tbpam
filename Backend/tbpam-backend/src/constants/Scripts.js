/**
 * Guacamole: connection_name (asset) ↔ hostname parameter (IP or DNS).
 * Used for account discovery target resolution.
 */
export const script = {
    TOTAL_USERS: `SELECT COUNT(*) FROM guacamole_user`,
    TOTAL_CONNECTIONS: `SELECT COUNT(*) FROM guacamole_connection`,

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
        `

}