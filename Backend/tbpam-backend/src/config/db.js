import { Pool } from "pg";

const HOSTS = process.env.PGHOST.split(',') || "[]";

const DB_CONFIG = {
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    port: process.env.PGPORT || 5432,
    max: parseInt(process.env.DB_MAX_CONNECTIONS) || 50,
    idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT) || 60000,
    connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT) || 10000,
    acquireTimeoutMillis: parseInt(process.env.DB_ACQUIRE_TIMEOUT) || 30000,
    allowExitOnIdle: false,
    application_name: 'tb-pam-backend'
};
// tables to be created in guacamole's database
const tables = [
    `CREATE TABLE IF NOT EXISTS syslog_configuration (
      id SERIAL PRIMARY KEY,
      config JSONB NOT NULL DEFAULT '{}'::jsonb
    );`,
    `CREATE TABLE IF NOT EXISTS login_logs (
      id SERIAL PRIMARY KEY,
      session_id VARCHAR(255),
      username VARCHAR(255) NOT NULL,
      login_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      logout_time TIMESTAMP WITH TIME ZONE,
      status VARCHAR(50),
      private_ip VARCHAR(255),
      public_ip VARCHAR(255),
      location JSONB DEFAULT '{}'::jsonb
    );`,
    `CREATE TABLE IF NOT EXISTS live_monitoring_keys (
      id SERIAL PRIMARY KEY,
      session_id VARCHAR(255) NOT NULL UNIQUE,
      monitoring_key TEXT NOT NULL,
      sharing_profile_id VARCHAR(255),
      sharing_profile_name VARCHAR(255),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      expires_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours'),
      is_active BOOLEAN DEFAULT true
    );`,
    `CREATE TABLE IF NOT EXISTS command_groups (
      id SERIAL PRIMARY KEY,
      group_name VARCHAR(255) NOT NULL UNIQUE,
      group_description VARCHAR(255),
      status BOOLEAN DEFAULT TRUE,
      command_list JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,

    `CREATE TABLE IF NOT EXISTS acl_policy(
        id SERIAL PRIMARY KEY,
        policy_name VARCHAR(255) NOT NULL UNIQUE,
        description TEXT,
        protocol VARCHAR(50),
        priority INTEGER DEFAULT 1,
        default_action VARCHAR(10) DEFAULT 'deny' CHECK (default_action IN ('allow', 'deny')),
        status BOOLEAN DEFAULT TRUE,
        stop_evaluation_on_match BOOLEAN DEFAULT FALSE,
        custom_deny_message TEXT,
        users JSONB DEFAULT '[]'::jsonb,
        devices JSONB DEFAULT '[]'::jsonb,
        command_groups JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
    `
    CREATE TABLE IF NOT EXISTS command_logs (
    id SERIAL PRIMARY KEY,

    -- Command execution details
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    asset_ip VARCHAR(45) NOT NULL,
    connection_session_id VARCHAR(255) NOT NULL,
    session_id VARCHAR(500) NOT NULL,
    username VARCHAR(255) NOT NULL,
    execution_path VARCHAR(1000) DEFAULT 'unknown',
    asset_username VARCHAR(50) DEFAULT 'unknown',
    command TEXT NOT NULL,

    -- Command classification
    type VARCHAR(20) NOT NULL 
        CHECK (type IN ('normal', 'dangerous', 'restricted')),

    -- Additional metadata
    command_status VARCHAR(50) DEFAULT 'executed',
    exit_code INTEGER,
    output TEXT,
    error_message TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Composite unique constraint: timestamp + connection_session_id + type
    CONSTRAINT unique_timestamp_connection_type UNIQUE (timestamp, connection_session_id, type)
); `,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_timestamp ON command_logs(timestamp DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_asset_ip ON command_logs(asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_connection_session_id ON command_logs(connection_session_id);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_username ON command_logs(username);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_type ON command_logs(type);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_username_timestamp ON command_logs(username, timestamp DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_type_timestamp ON command_logs(type, timestamp DESC)`,

    // Notification System Tables
    `CREATE TABLE IF NOT EXISTS notification_settings (
      id            SERIAL PRIMARY KEY,
      provider_type VARCHAR(20) NOT NULL UNIQUE,
      config        JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at    TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,

    `CREATE TABLE IF NOT EXISTS notification_rules (
      id          SERIAL PRIMARY KEY,
      rule_name   VARCHAR(255) NOT NULL,
      event_type  VARCHAR(100) NOT NULL,
      channels    JSONB NOT NULL DEFAULT '["email"]'::jsonb,
      recipients  JSONB NOT NULL DEFAULT '{}'::jsonb,
      filters     JSONB DEFAULT '{}'::jsonb,
      enabled     BOOLEAN DEFAULT TRUE,
      created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,

    // notification_events.context for admin_activity: before, after, changes [{ field, before, after }]
    `CREATE TABLE IF NOT EXISTS notification_events (
      id          SERIAL PRIMARY KEY,
      event_type  VARCHAR(100) NOT NULL,
      message     TEXT NOT NULL,
      context     JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_notification_events_event_type ON notification_events(event_type)`,
    `CREATE INDEX IF NOT EXISTS idx_notification_events_created_at ON notification_events(created_at DESC)`,

    `
    CREATE TABLE IF NOT EXISTS ip_reputation (
    id SERIAL PRIMARY KEY,
    ip INET NOT NULL UNIQUE,
    reputation VARCHAR(20) NOT NULL CHECK (reputation IN ('clean', 'suspicious', 'malicious')),
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    source VARCHAR(100) NOT NULL,
    location JSONB DEFAULT NULL,
    last_seen TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
`,
    `CREATE TABLE IF NOT EXISTS log_sync_state (
    id SERIAL PRIMARY KEY,
    log_file VARCHAR(255) NOT NULL UNIQUE,
    last_line_offset BIGINT NOT NULL DEFAULT 0,
    last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);`,

    // ITSM Integration Tables
    `CREATE TABLE IF NOT EXISTS itsm_ticket_details (
      id          SERIAL PRIMARY KEY,
      username    VARCHAR(255) NOT NULL,
      asset_name  VARCHAR(255) NOT NULL,
      asset_ip    VARCHAR(45)  NOT NULL,
      start_time  TIMESTAMP WITH TIME ZONE NOT NULL,
      end_time    TIMESTAMP WITH TIME ZONE NOT NULL,
      created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_username   ON itsm_ticket_details(username);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_asset_ip   ON itsm_ticket_details(asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_start_time ON itsm_ticket_details(start_time DESC);`,

    `CREATE TABLE IF NOT EXISTS itsm_permission_schedules (
      id               SERIAL PRIMARY KEY,
      ticket_id        INTEGER      NOT NULL REFERENCES itsm_ticket_details(id) ON DELETE CASCADE,
      username         VARCHAR(255) NOT NULL,
      connection_id    VARCHAR(50)  NOT NULL,
      asset_name       VARCHAR(255) NOT NULL,
      grant_at         TIMESTAMP WITH TIME ZONE NOT NULL,
      revoke_at        TIMESTAMP WITH TIME ZONE NOT NULL,
      status           VARCHAR(20)  NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending','granted','revoked','failed','cancelled')),
      grant_executed   BOOLEAN DEFAULT FALSE,
      revoke_executed  BOOLEAN DEFAULT FALSE,
      error_message    TEXT,
      created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_ticket_id  ON itsm_permission_schedules(ticket_id);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_status     ON itsm_permission_schedules(status);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_grant_at   ON itsm_permission_schedules(grant_at);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_revoke_at  ON itsm_permission_schedules(revoke_at);`,

    // Account Discovery - stores discovered accounts from ansible playbook, keyed by asset_ip/hostname
    `CREATE TABLE IF NOT EXISTS account_discovery (
      id SERIAL PRIMARY KEY,
      asset_hostname VARCHAR(255),
      asset_ip VARCHAR(45) NOT NULL,
      username VARCHAR(255) NOT NULL,
      last_login TEXT,
      last_login_ip VARCHAR(45),
      last_login_time TIMESTAMP WITH TIME ZONE,
      passwd_change_date INTEGER,
      passwd_expiry INTEGER,
      user_groups TEXT,
      sudoers TEXT,
      authorized_keys TEXT,
      discovered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      discovery_run_id VARCHAR(100),
      UNIQUE(asset_ip, username)
    );`,
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_asset_ip ON account_discovery(asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_username ON account_discovery(username);`,
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_discovery_run_id ON account_discovery(discovery_run_id);`,

    `CREATE TABLE IF NOT EXISTS account_discovery_execution_history (
      id SERIAL PRIMARY KEY,
      task VARCHAR(255) NOT NULL DEFAULT 'Account Discovery',
      trigger_mode VARCHAR(255),
      date_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      date_finished TIMESTAMP WITH TIME ZONE,
      status VARCHAR(50) NOT NULL DEFAULT 'Running'
        CHECK (status IN ('Running', 'Success', 'Failed')),
      login_state VARCHAR(255),
      playbook_response TEXT,
      discovery_run_id VARCHAR(100),
      request_type VARCHAR(100),
      asset_name VARCHAR(255),
      resolved_hosts JSONB DEFAULT '[]'::jsonb,
      exit_code INTEGER,
      hosts_processed INTEGER DEFAULT 0,
      accounts_stored INTEGER DEFAULT 0,
      error_message TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_date_start ON account_discovery_execution_history(date_start DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_status ON account_discovery_execution_history(status);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_discovery_run_id ON account_discovery_execution_history(discovery_run_id);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_task ON account_discovery_execution_history(task);`,

    `-- Scheduled report definitions
CREATE TABLE IF NOT EXISTS report_schedules (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    type          VARCHAR(100) NOT NULL,
    format        VARCHAR(20)  NOT NULL DEFAULT 'PDF',
    frequency     VARCHAR(20)  NOT NULL,               -- Daily | Weekly | Monthly
    run_time      VARCHAR(10)  NOT NULL DEFAULT '08:00',
    day_of_week   VARCHAR(20),                          -- Weekly: Sunday..Saturday
    day_of_month  VARCHAR(5),                           -- Monthly: 1..28
    recipients    JSONB        NOT NULL DEFAULT '[]',   -- array of email strings
    data_source   VARCHAR(100),                         -- the table/source queried
    date_range    VARCHAR(50),                          -- e.g. last_7_days
    status        VARCHAR(20)  NOT NULL DEFAULT 'active', -- active | paused
    next_run      TIMESTAMP,
    created_by    VARCHAR(100),
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- On-demand and scheduled report run history
CREATE TABLE IF NOT EXISTS report_history (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    type          VARCHAR(100) NOT NULL,
    format        VARCHAR(20)  NOT NULL DEFAULT 'PDF',
    trigger       VARCHAR(20)  NOT NULL DEFAULT 'On-demand', -- On-demand | Scheduled
    status        VARCHAR(20)  NOT NULL DEFAULT 'completed',  -- completed | failed | running
    sent_to       TEXT,                                -- comma-separated emails, NULL if not sent
    data_source   VARCHAR(100),                        -- the table/source queried
    date_range    VARCHAR(50),                         -- e.g. last_7_days
    row_count     INTEGER      NOT NULL DEFAULT 0,
    generated_by  VARCHAR(100),
    schedule_id   INTEGER REFERENCES report_schedules(id) ON DELETE SET NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW()
);`
    ,
    `CREATE INDEX IF NOT EXISTS idx_report_schedules_status_next_run ON report_schedules(status, next_run);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_created_at ON report_history(created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_schedule_id ON report_history(schedule_id);`,

    `CREATE TABLE IF NOT EXISTS script_manager (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) NOT NULL,
    script_name VARCHAR(255) NOT NULL,
    type VARCHAR(100) NOT NULL,
    tags TEXT[],
    description TEXT,
    script_content TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,

    `CREATE INDEX IF NOT EXISTS idx_script_name ON script_manager(script_name);`,
    `CREATE INDEX IF NOT EXISTS idx_script_type ON script_manager(type);`,
    `CREATE INDEX IF NOT EXISTS idx_script_tags ON script_manager USING GIN(tags);`,
    `CREATE INDEX IF NOT EXISTS idx_script_created_at ON script_manager(created_at);`,

    `CREATE TABLE IF NOT EXISTS script_access_assets (
    id SERIAL PRIMARY KEY,
    script_id INT REFERENCES script_manager(id) ON DELETE CASCADE,
    asset_id INT REFERENCES guacamole_connection_parameter(connection_id) ON DELETE CASCADE
);`,

    `DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_asset_connection'
    ) THEN
        ALTER TABLE script_access_assets
        ADD CONSTRAINT fk_asset_connection
        FOREIGN KEY (asset_id)
        REFERENCES guacamole_connection_parameter(connection_id)
        ON DELETE CASCADE;
    END IF;
END $$;`,

        `CREATE INDEX IF NOT EXISTS idx_saa_script_id ON script_access_assets(script_id);`,
    `CREATE INDEX IF NOT EXISTS idx_saa_asset_id ON script_access_assets(asset_id);`,

    `CREATE TABLE IF NOT EXISTS script_execution (
    id SERIAL PRIMARY KEY,
    execution_group_id UUID NOT NULL,
    script_id INT REFERENCES script_manager(id) ON DELETE SET NULL,
    initiated_by VARCHAR(255) NOT NULL,
    asset_id INT NOT NULL,
    status VARCHAR(50) NOT NULL,
    output TEXT,
    duration INT,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,


    `CREATE INDEX IF NOT EXISTS idx_exec_group_id ON script_execution(execution_group_id);`,
    `CREATE INDEX IF NOT EXISTS idx_exec_script_id ON script_execution(script_id);`,
    `CREATE INDEX IF NOT EXISTS idx_exec_asset_id ON script_execution(asset_id);`,
    `CREATE INDEX IF NOT EXISTS idx_exec_status ON script_execution(status);`,
    `CREATE INDEX IF NOT EXISTS idx_exec_time ON script_execution(executed_at);`,
    `CREATE INDEX IF NOT EXISTS idx_exec_user ON script_execution(initiated_by);`,
];

// Migrations to add new columns to existing tables
const migrations = [
    // ACL policy: store resolved connection IPs in DB so logic can use DB only; file syncs from DB

    `ALTER TABLE live_monitoring_keys DROP CONSTRAINT IF EXISTS live_monitoring_keys_session_id_key;`,


    `UPDATE account_discovery SET asset_ip = COALESCE(asset_ip, asset_hostname, '0.0.0.0') WHERE asset_ip IS NULL`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS data_source VARCHAR(100);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS date_range VARCHAR(50);`,
    `CREATE INDEX IF NOT EXISTS idx_report_schedules_status_next_run ON report_schedules(status, next_run);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_created_at ON report_history(created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_schedule_id ON report_history(schedule_id);`,
];

const __isPrimary = async (pool) => {
    let client;
    try {
        client = await pool.connect();
        const res = await client.query("SELECT pg_is_in_recovery() AS is_recovery;");
        return !res.rows[0].is_recovery;
    } catch (err) {
        console.error(`------ERROR CHECKING PRIMARY STATUS FOR HOST ${pool.options.host}-----------`, err.message);
        return false;
    } finally {
        if (client) client.release();
    }
};

const __isHealthy = async (pool) => {
    let client;
    try {
        client = await pool.connect();
        await client.query("SELECT 1");
        return true;
    } catch (err) {
        console.log(`-------------POOL--------------`, pool);
        console.error(`------ERROR CHECKING HEALTH FOR HOST ${pool.options.host}-----------`, err.message);
        return false;
    } finally {
        if (client) client.release();
    }
};

const __createPool = async (host) => {
    const pool = new Pool({ ...DB_CONFIG, host });

    pool.on('error', (err) => { console.error(`----------POOL ERROR ON ${host}--------`, err.message); });

    pool.on('connect', (client) => {
        const statementTimeout = process.env.PG_STATEMENT_TIMEOUT || 60000;
        client.query(`SET statement_timeout = '${statementTimeout}ms'`).catch(err => {
            console.warn(`-------------FAILED TO SET STATEMENT TIMEOUT ON ${host}--------------------`, err.message);
        });
        client.query(`SET idle_in_transaction_session_timeout = '${statementTimeout}ms'`).catch(err => {
            console.warn(`-------------FAILED TO SET IDLE IN TRANSACTION SESSION TIMEOUT ON ${host}--------------------`, err.message);
        });
    });

    return pool;
}

let primaryDBPool = null;
let secondaryDBPool = null;

const getPrimaryDatabase = async () => {
    if (!primaryDBPool) {
        await updatePrimaryAndSecondary();
    }
    return primaryDBPool;
};

const getSecondaryDatabase = async () => {
    if (!secondaryDBPool) {
        // console.log("------SECONDARY DATABASE NOT AVAILABLE, USING PRIMARY DATABASE INSTEAD-----------");
        await updatePrimaryAndSecondary();
        return await getPrimaryDatabase();
    }
    return secondaryDBPool;
};

const pools = {};
const updatePrimaryAndSecondary = async () => {
    let newPrimary = null;
    let newSecondary = null;

    for (const host of HOSTS) {
        if (!pools[host]) {
            pools[host] = new Pool({ ...DB_CONFIG, host });
        }

        const pool = pools[host];

        const healthy = await __isHealthy(pool);
        if (!healthy) {
            console.error(`Host unhealthy: ${host}`);
            continue;
        }

        const isPrimary = await __isPrimary(pool);

        if (isPrimary && !newPrimary) {
            newPrimary = pool;
        } else if (!isPrimary && !newSecondary) {
            newSecondary = pool;
        }
    }

    if (HOSTS.length === 1) {
        newPrimary = pools[HOSTS[0]];
        newSecondary = null;
    }

    primaryDBPool = newPrimary;
    secondaryDBPool = newSecondary;
};


export const query = async (text, params = [], options = {}) => {
    const start = Date.now();
    const { isWrite = false } = options;

    let pool;
    let client;

    try {
        pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();

        if (!pool) {
            throw new Error('Database pool is not available');
        }

        // For large operations, use a dedicated client to avoid connection pool exhaustion
        if (Array.isArray(params) && params.length > 100) {
            client = await pool.connect();
            const res = await client.query(text, params);

            client.release();
            return res;

        }

        // Normal query flow
        const res = await pool.query(text, params);
        const duration = Date.now() - start;

        // Log slow queries
        if (duration > 1000) {
            console.warn(`Slow query detected: ${duration}ms`, {
                query: text.substring(0, 100) + '...',
                operation: isWrite ? 'write' : 'read'
            });
        }

        return res;

    } catch (error) {
        if (client) {
            client.release();
        }

        console.error('Query error', {
            text: text.substring(0, 200) + '...',
            error: error.message,
            operation: isWrite ? 'write' : 'read',
            paramCount: Array.isArray(params) ? params.length : 0
        });

        // For connection-related errors, try to refresh connections
        if (error.message.includes('too many clients') ||
            error.message.includes('connection') ||
            error.code === 'ECONNRESET') {

            console.info('------ATTEMPTING TO REFRESH DATABASE CONNECTIONS DUE TO CONNECTION ERROR-----------');
            await updatePrimaryAndSecondary();

            // Retry the query once after updating connections
            try {
                pool = isWrite ? await getPrimaryDatabase() : await getSecondaryDatabase();
                if (!pool) {
                    throw new Error('Database pool is still not available after refresh');
                }

                const res = await pool.query(text, params);
                console.info('------QUERY SUCCEEDED AFTER CONNECTION REFRESH-----------');
                return res;
            } catch (retryError) {
                console.error('------QUERY FAILED AFTER CONNECTION REFRESH-----------', {
                    error: retryError.message,
                    query: text.substring(0, 100) + '...'
                });
                throw retryError;
            }
        } else {
            throw error;
        }
    }
};


const createTable = async () => {

    for (const table of tables) {
        try {
            await query(table, [], { isWrite: true });

        } catch (error) {
            console.error(`------ERROR CREATING TABLE-----------`, error.message);
        }
    }
    console.log(`------TABLE CREATED SUCCESSFULLY-----------`);

    // Run migrations
    for (const migration of migrations) {
        try {
            await query(migration, [], { isWrite: true });
            console.log(`------MIGRATION EXECUTED SUCCESSFULLY-----------`);
        } catch (error) {
            console.error(`------ERROR EXECUTING MIGRATION-----------`, error.message);
        }
    }
}

createTable();