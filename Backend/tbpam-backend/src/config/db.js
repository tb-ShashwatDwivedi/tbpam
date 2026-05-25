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

    // Asset / Command access requests
    `CREATE TABLE IF NOT EXISTS asset_requests (
      id SERIAL PRIMARY KEY,
      asset_id VARCHAR(50) NOT NULL,
      asset_name VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      username VARCHAR(255),
      role VARCHAR(255),
      type VARCHAR(20) NOT NULL DEFAULT 'Asset'
        CHECK (type IN ('Asset', 'Command')),
      command TEXT,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      priority VARCHAR(20) NOT NULL
        CHECK (priority IN ('low', 'medium', 'high')),
      status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('hold', 'pending', 'approved', 'rejected')),
      comment TEXT,
      grant_executed BOOLEAN DEFAULT FALSE,
      revoke_executed BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS comment TEXT;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS grant_executed BOOLEAN DEFAULT FALSE;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS revoke_executed BOOLEAN DEFAULT FALSE;`,
    `ALTER TABLE asset_requests
       ALTER COLUMN start_date TYPE DATE
       USING (CASE WHEN start_date IS NULL THEN NULL ELSE (start_date AT TIME ZONE 'Asia/Kolkata')::date END);`,
    `ALTER TABLE asset_requests
       ALTER COLUMN end_date TYPE DATE
       USING (CASE WHEN end_date IS NULL THEN NULL ELSE (end_date AT TIME ZONE 'Asia/Kolkata')::date END);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_username ON asset_requests(username);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_asset_id ON asset_requests(asset_id);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_status ON asset_requests(status);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_type ON asset_requests(type);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_created_at ON asset_requests(created_at DESC);`,

    `CREATE TABLE IF NOT EXISTS asset_request_workflow_logs (
      id SERIAL PRIMARY KEY,
      request_id INTEGER NOT NULL REFERENCES asset_requests(id) ON DELETE CASCADE,
      previous_status VARCHAR(20),
      new_status VARCHAR(20) NOT NULL
        CHECK (new_status IN ('hold', 'pending', 'approved', 'rejected')),
      action VARCHAR(50) NOT NULL,
      acted_by_username VARCHAR(255) NOT NULL,
      acted_by_role VARCHAR(255),
      comments TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_asset_request_workflow_logs_request_id ON asset_request_workflow_logs(request_id);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_request_workflow_logs_created_at ON asset_request_workflow_logs(created_at DESC);`,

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

    `CREATE TABLE IF NOT EXISTS script_access_assets (
    id SERIAL PRIMARY KEY,
    script_id INT REFERENCES script_manager(id) ON DELETE CASCADE,
    asset_id INT REFERENCES guacamole_connection_parameter(connection_id) ON DELETE CASCADE
);`,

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

`ALTER TABLE script_execution
ALTER COLUMN executed_at TYPE TIMESTAMPTZ
USING executed_at AT TIME ZONE 'Asia/Kolkata'`,

`ALTER TABLE script_execution
ALTER COLUMN executed_at SET DEFAULT NOW()`,

`ALTER TABLE script_manager
ALTER COLUMN created_at TYPE TIMESTAMPTZ
USING created_at AT TIME ZONE 'Asia/Kolkata'`,

`ALTER TABLE script_manager
ALTER COLUMN created_at SET DEFAULT NOW()`,



    // ─── Multitenancy (Plan 2) sidecar mapping tables ───────────────────────
    // Map Guacamole entities to a tenant UUID without touching guacamole_* DDL.
    // tenant_id has NO FK (tenants live in the gateway DB); gateway validation
    // upstream guarantees no invalid UUID reaches TBPAM.
    `CREATE TABLE IF NOT EXISTS tbpam_tenant_connection_map (
        id SERIAL PRIMARY KEY,
        tenant_id UUID NOT NULL,
        connection_id INT NOT NULL REFERENCES guacamole_connection(connection_id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (connection_id)
    );`,
    `CREATE INDEX IF NOT EXISTS idx_ttcm_tenant ON tbpam_tenant_connection_map(tenant_id);`,

    `CREATE TABLE IF NOT EXISTS tbpam_tenant_user_map (
        id SERIAL PRIMARY KEY,
        tenant_id UUID NOT NULL,
        entity_id INT NOT NULL REFERENCES guacamole_entity(entity_id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (entity_id)
    );`,
    `CREATE INDEX IF NOT EXISTS idx_ttum_tenant ON tbpam_tenant_user_map(tenant_id);`,

    `CREATE TABLE IF NOT EXISTS tbpam_tenant_user_group_map (
        id SERIAL PRIMARY KEY,
        tenant_id UUID NOT NULL,
        user_group_id INT NOT NULL REFERENCES guacamole_user_group(user_group_id) ON DELETE CASCADE,
        is_tenant_root BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_group_id)
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS uq_ttugm_root_per_tenant
        ON tbpam_tenant_user_group_map(tenant_id) WHERE is_tenant_root = TRUE;`,
    `CREATE INDEX IF NOT EXISTS idx_ttugm_tenant ON tbpam_tenant_user_group_map(tenant_id);`,

    `CREATE TABLE IF NOT EXISTS tbpam_tenant_connection_group_map (
        id SERIAL PRIMARY KEY,
        tenant_id UUID NOT NULL,
        connection_group_id INT NOT NULL REFERENCES guacamole_connection_group(connection_group_id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (connection_group_id)
    );`,
    `CREATE INDEX IF NOT EXISTS idx_ttcgm_tenant ON tbpam_tenant_connection_group_map(tenant_id);`,

    // Checkpoint table for resumable backfill (Plan 2 Task 10).
    `CREATE TABLE IF NOT EXISTS tbpam_backfill_progress (
        step_name TEXT PRIMARY KEY,
        completed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        details JSONB DEFAULT '{}'::jsonb
    );`,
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

    // ─── Multitenancy (Plan 2): nullable tenant_id on TBPAM-owned tables ──
    // All additive + idempotent. Backfill + NOT NULL happens in Plan 2 Task 10
    // and Plan 4 hardening respectively. tenant_id has NO FK (tenants live in
    // the gateway DB).
    `ALTER TABLE login_logs              ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_login_logs_tenant ON login_logs(tenant_id);`,

    `ALTER TABLE live_monitoring_keys    ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_lmk_tenant ON live_monitoring_keys(tenant_id);`,

    `ALTER TABLE command_groups          ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_cg_tenant ON command_groups(tenant_id);`,

    `ALTER TABLE acl_policy              ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_acl_tenant ON acl_policy(tenant_id);`,

    `ALTER TABLE command_logs            ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_cl_tenant ON command_logs(tenant_id);`,
    `CREATE INDEX IF NOT EXISTS idx_cl_tenant_timestamp ON command_logs(tenant_id, timestamp DESC);`,

    `ALTER TABLE syslog_configuration    ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_sc_tenant ON syslog_configuration(tenant_id);`,

    `ALTER TABLE notification_settings   ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `ALTER TABLE notification_rules      ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_nr_tenant ON notification_rules(tenant_id);`,
    `ALTER TABLE notification_events     ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_ne_tenant ON notification_events(tenant_id);`,

    `ALTER TABLE itsm_ticket_details     ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_itd_tenant ON itsm_ticket_details(tenant_id);`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_ips_tenant ON itsm_permission_schedules(tenant_id);`,

    `ALTER TABLE account_discovery       ADD COLUMN IF NOT EXISTS tenant_id UUID;`,

    `ALTER TABLE report_schedules        ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_rs_tenant ON report_schedules(tenant_id);`,
    `ALTER TABLE report_history          ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_rh_tenant ON report_history(tenant_id);`,

    `ALTER TABLE script_manager          ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `ALTER TABLE script_execution        ADD COLUMN IF NOT EXISTS tenant_id UUID;`,
    `CREATE INDEX IF NOT EXISTS idx_se_tenant ON script_execution(tenant_id);`,

    // ─── Unique-constraint swaps (Plan 2): allow per-tenant uniqueness ────
    // notification_settings: drop global UNIQUE(provider_type), add two partial
    //   uniques — one for legacy (tenant_id IS NULL) and one tenant-scoped.
    `DO $$
     BEGIN
         IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notification_settings_provider_type_key') THEN
             ALTER TABLE notification_settings DROP CONSTRAINT notification_settings_provider_type_key;
         END IF;
     END $$;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS notification_settings_legacy_provider_uidx
        ON notification_settings(provider_type) WHERE tenant_id IS NULL;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS notification_settings_tenant_provider_uidx
        ON notification_settings(tenant_id, provider_type) WHERE tenant_id IS NOT NULL;`,

    // account_discovery: drop global UNIQUE(asset_ip, username), add tenant-scoped.
    `DO $$
     BEGIN
         IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'account_discovery_asset_ip_username_key') THEN
             ALTER TABLE account_discovery DROP CONSTRAINT account_discovery_asset_ip_username_key;
         END IF;
     END $$;`,
    // Tenant-scoped uniqueness for tenant rows.
    `CREATE UNIQUE INDEX IF NOT EXISTS account_discovery_tenant_asset_user_uidx
        ON account_discovery(tenant_id, asset_ip, username) WHERE tenant_id IS NOT NULL;`,
    // Legacy (pre-tenancy / dormant) uniqueness for rows without a tenant_id so ON CONFLICT still fires.
    `CREATE UNIQUE INDEX IF NOT EXISTS account_discovery_legacy_asset_user_uidx
        ON account_discovery(asset_ip, username) WHERE tenant_id IS NULL;`,

    // script_manager: tenant-scoped UNIQUE(tenant_id, script_name) + legacy partial index.
    `CREATE UNIQUE INDEX IF NOT EXISTS script_manager_tenant_name_uidx
        ON script_manager(tenant_id, script_name) WHERE tenant_id IS NOT NULL;`,
    `CREATE UNIQUE INDEX IF NOT EXISTS script_manager_legacy_name_uidx
        ON script_manager(script_name) WHERE tenant_id IS NULL;`,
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

/**
 * Runs `fn(client)` inside a BEGIN/COMMIT block on the primary pool.
 * Rolls back on any thrown error and rethrows. Client is always released.
 */
export const withTransaction = async (fn) => {
    const pool = await getPrimaryDatabase();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) { /* already aborted */ }
        throw err;
    } finally {
        client.release();
    }
};

// Closes every pool this module created. Called from the test teardown so the
// Jest process can exit cleanly; safe no-op if nothing was ever opened.
export const closeAllPools = async () => {
    primaryDBPool = null;
    secondaryDBPool = null;
    await Promise.all(
        Object.entries(pools).map(async ([host, pool]) => {
            try {
                await pool.end();
            } catch (err) {
                console.warn(`[db.closeAllPools] failed to close pool for ${host}:`, err.message);
            }
            delete pools[host];
        })
    );
};

// Kick off schema creation on module load. Awaitable via `initReady` so the
// test harness (and any other consumer that needs to wait) can block on it.
export const initReady = createTable();