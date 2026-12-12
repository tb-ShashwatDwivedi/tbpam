import { Pool } from "pg";

const HOSTS = (process.env.PGHOST || '').split(',').map((h) => h.trim()).filter(Boolean);
const CYBERSIO_API_GATEWAY_HOSTS = (process.env.CYBERSIO_API_GATEWAY_PGHOST || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

const DB_CONFIG = {
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
    port: process.env.PGPORT || 5432,
    /**
     * Pool sizing. pg defaults to 10, which is shared by every endpoint in this process —
     * a burst from one subsystem (e.g. the direct-access collector fanning out over assets)
     * then starves unrelated APIs waiting on pool.connect(). Keep headroom above it and make
     * it env-driven so a deployment can tune it.
     */
    max: parseInt(process.env.DB_MAX_CONNECTIONS) || 50,
    idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT) || 60000,
    connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT) || 10000,
    allowExitOnIdle: false,
    application_name: 'tb-pam-backend'
};

const CYBERSIO_DB_CONFIG = {
    user: process.env.CYBERSIO_API_GATEWAY_PGUSER,
    password: process.env.CYBERSIO_API_GATEWAY_PGPASSWORD,
    database: process.env.CYBERSIO_API_GATEWAY_PGDATABASE,
    port: process.env.CYBERSIO_API_GATEWAY_PGPORT || 5432,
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
    `CREATE TABLE IF NOT EXISTS tbpam_core_registry (
      id SERIAL PRIMARY KEY,
      session_id VARCHAR(255) NOT NULL UNIQUE,
      core_url VARCHAR(512) NOT NULL,
      core_id VARCHAR(64),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE TABLE IF NOT EXISTS pam_sessions (
      id UUID PRIMARY KEY,
      tenant_id VARCHAR(128),
      user_id VARCHAR(128),
      username VARCHAR(255) NOT NULL,
      connection_id INTEGER NOT NULL,
      protocol VARCHAR(32) NOT NULL,
      core_id VARCHAR(64),
      core_url VARCHAR(512),
      status VARCHAR(48) NOT NULL DEFAULT 'requested',
      source_ip VARCHAR(128),
      tunnel_uuid VARCHAR(128),
      failure_reason TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      ended_at TIMESTAMP WITH TIME ZONE
    );`,
    `CREATE TABLE IF NOT EXISTS pam_launch_grants (
      id UUID PRIMARY KEY,
      pam_session_id UUID NOT NULL REFERENCES pam_sessions(id) ON DELETE CASCADE,
      grant_hash CHAR(64) NOT NULL,
      tenant_id VARCHAR(128),
      username VARCHAR(255) NOT NULL,
      connection_id INTEGER NOT NULL,
      protocol VARCHAR(32) NOT NULL,
      core_id VARCHAR(64),
      core_url VARCHAR(512),
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      consumed_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_pam_launch_grants_grant_hash ON pam_launch_grants(grant_hash);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_launch_grants_session ON pam_launch_grants(pam_session_id);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_sessions_username_created ON pam_sessions(username, created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_sessions_connection_status ON pam_sessions(connection_id, status);`,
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

    `
   CREATE TABLE IF NOT EXISTS acl_policy (
    id SERIAL PRIMARY KEY,
    policy_name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    protocol VARCHAR(50),
    priority INTEGER DEFAULT 1,
    default_action VARCHAR(10) DEFAULT 'deny'
    CHECK (default_action IN ('allow', 'deny')),
    status BOOLEAN DEFAULT TRUE,
    stop_evaluation_on_match BOOLEAN DEFAULT FALSE,
    custom_deny_message TEXT,
    users JSONB DEFAULT '[]'::jsonb,
    devices JSONB DEFAULT '[]'::jsonb,
    command_groups JSONB DEFAULT '[]'::jsonb,
    connection_ips JSONB DEFAULT '[]'::jsonb,
    blocked_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
   `,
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
    CONSTRAINT unique_timestamp_connection_type UNIQUE (timestamp, connection_session_id, type, command)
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
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS unblock_audit JSONB;`,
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
    next_run      TIMESTAMPTZ,
    created_by    VARCHAR(100),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    asset_id INT REFERENCES guacamole_connection(connection_id) ON DELETE CASCADE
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

    ` CREATE TABLE IF NOT EXISTS ad_configuration (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    ad_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
) `,

    `CREATE TABLE IF NOT EXISTS guacamole_sftp_file_log (
    log_id SERIAL PRIMARY KEY,
    username VARCHAR(128) NOT NULL,
    remote_host VARCHAR(256) DEFAULT NULL,
    connection_name VARCHAR(128) DEFAULT NULL,
    transfer_type VARCHAR(10) NOT NULL
        CHECK (transfer_type IN ('UPLOAD', 'DOWNLOAD')),
    filename TEXT NOT NULL,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('STARTED', 'COMPLETED', 'FAILED')),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    logged_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    file_size_bytes BIGINT DEFAULT 0 NOT NULL
);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_created_at ON guacamole_sftp_file_log USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_remote_host ON guacamole_sftp_file_log USING btree (remote_host);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_status ON guacamole_sftp_file_log USING btree (status);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_transfer_type ON guacamole_sftp_file_log USING btree (transfer_type);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_username ON guacamole_sftp_file_log USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_connection_name ON guacamole_sftp_file_log USING btree (connection_name);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_logged_at ON guacamole_sftp_file_log USING btree (created_at);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_transfer_type ON guacamole_sftp_file_log USING btree (transfer_type);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_username ON guacamole_sftp_file_log USING btree (username);`,

    // ─── Privileged Session Anomaly Detection ──────────────────────────────────
    // The UI team's Supabase mock defined 6 tables. Four of them already exist as
    // real tbPAM/Guacamole data and must NOT be duplicated (they would drift from
    // Guacamole). They are mapped in the service layer to the UI's field names:
    //   privileged_users   -> guacamole_user + guacamole_entity + user_profiles (clearance)
    //   target_servers     -> guacamole_connection (+ 'hostname' parameter)
    //   user_server_access -> guacamole_connection_permission (+ group grants)
    //   sessions           -> guacamole_connection_history (end_date IS NULL = active)
    // Only the two genuinely-new tables below are physical. RLS / anon policies
    // from the Supabase mock are intentionally omitted (tbPAM uses app-level auth).
    // Column names are aligned to the UI contract: type / label / auto_action.
 `CREATE TABLE IF NOT EXISTS anomaly_config (
  type                 varchar(64) PRIMARY KEY
                         CHECK (type IN (
                           'session_duration_exceeded',
                           'multiple_concurrent_sessions',
                           'unauthorized_server_access',
                           'frequent_session_reconnects',
                           'unusual_session_volume')),
  label                varchar(128) NOT NULL,
  description          text,
  detection_note       text,
  enabled              boolean NOT NULL DEFAULT true,
  threshold_value      numeric NOT NULL DEFAULT 0,
  threshold_unit       varchar(20) NOT NULL DEFAULT 'count', -- attempts|sessions|minutes|count
  time_window_minutes  integer,                              -- null when not applicable
  uses_time_window     boolean NOT NULL DEFAULT false,       -- drives UI field visibility
  severity             varchar(20) NOT NULL DEFAULT 'medium'
                         CHECK (severity IN ('low','medium','high','critical')),
  auto_action          varchar(20) NOT NULL DEFAULT 'alert_only'
                         CHECK (auto_action IN
                           ('alert_only','require_mfa','block_connection',
                            'terminate_session','suspend_account')),
  -- factory defaults for the UI "Reset" button
  default_threshold    numeric,
  default_time_window  integer,
  default_severity     varchar(20)
                         CHECK (default_severity IN ('low','medium','high','critical')),
  default_action       varchar(20)
                         CHECK (default_action IN
                           ('alert_only','require_mfa','block_connection',
                            'terminate_session','suspend_account')),
  updated_at           timestamptz NOT NULL DEFAULT now()
);`,

`CREATE TABLE IF NOT EXISTS anomalies (
  id                 bigserial PRIMARY KEY,
  type               varchar(64) NOT NULL REFERENCES anomaly_config(type),
  severity           varchar(20) NOT NULL
                       CHECK (severity IN ('low','medium','high','critical')),
  status             varchar(20) NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open','acknowledged','resolved','action_taken')),
  description        text NOT NULL DEFAULT '',
  recommended_action text,
  user_id            integer,                   -- guacamole_user.user_id
  username           varchar(255),
  session_id         varchar(255),              -- guac history_id / connection_session_id
  connection_id      integer,                   -- guacamole_connection.connection_id (target server)
  action_taken       varchar(20)                -- what auto_action actually did
                       CHECK (action_taken IN
                         ('alert_only','require_mfa','block_connection',
                          'terminate_session','suspend_account')),
  detected_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at        timestamptz,
  metadata           jsonb NOT NULL DEFAULT '{}',
  fingerprint        varchar(255) UNIQUE        -- dedupe: type:user:conn:window
);
CREATE INDEX IF NOT EXISTS idx_anomalies_status        ON anomalies(status);
CREATE INDEX IF NOT EXISTS idx_anomalies_type_status   ON anomalies(type, status);
CREATE INDEX IF NOT EXISTS idx_anomalies_user_status   ON anomalies(user_id, status);
CREATE INDEX IF NOT EXISTS idx_anomalies_severity      ON anomalies(severity);
CREATE INDEX IF NOT EXISTS idx_anomalies_detected_at   ON anomalies(detected_at DESC);
`,

`CREATE TABLE IF NOT EXISTS kpi_snapshots (
  id           bigserial PRIMARY KEY,
  metric_name  varchar(64) NOT NULL,
  metric_value numeric NOT NULL,
  captured_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kpi_snapshots_metric_time
  ON kpi_snapshots(metric_name, captured_at DESC);`,

    // ─── Enrichment tables ──────────────────────────────────────────────────────
    // The UI mock's privileged_users / target_servers / sessions carry fields that
    // Guacamole has nowhere to store. Rather than duplicate Guacamole (users,
    // connections, history), these tables hold ONLY the extra attributes, keyed by
    // the Guacamole IDs. The service layer joins them onto live Guacamole data to
    // produce the UI's shapes. Full duplicate tables (privileged_users,
    // user_server_access, sessions) are intentionally NOT created.

    // Enrichment for privileged_users: role/status/clearance not present in Guacamole.
`CREATE TABLE IF NOT EXISTS user_profiles (
  guac_user_id    integer PRIMARY KEY REFERENCES guacamole_user(user_id) ON DELETE CASCADE,
  clearance_level smallint NOT NULL DEFAULT 1
                    CHECK (clearance_level BETWEEN 1 AND 5),
  role            varchar(64),                      -- DBA | SysAdmin | NetworkAdmin | DevOps
  status          varchar(20) DEFAULT 'active'
                    CHECK (status IN ('active','suspended','locked')),
  updated_at      timestamptz DEFAULT now()
);`,

    // Enrichment for target_servers: criticality/environment/owner_team keyed by connection.
`CREATE TABLE IF NOT EXISTS server_profiles (
  connection_id integer PRIMARY KEY REFERENCES guacamole_connection(connection_id) ON DELETE CASCADE,
  environment   varchar(20) DEFAULT 'production'
                  CHECK (environment IN ('production','staging','development')),
  criticality   varchar(20) DEFAULT 'medium'
                  CHECK (criticality IN ('low','medium','high','critical')),
  os            varchar(64),
  owner_team    varchar(128),
  updated_at    timestamptz DEFAULT now()
);`,

    // Enrichment for sessions: risk_score/reconnect_count/source_device are computed
    // per privileged session and have no home in guacamole_connection_history.
    // Keyed by the session identifier used across command_logs / live monitoring.
`CREATE TABLE IF NOT EXISTS session_metrics (
  session_id      varchar(255) PRIMARY KEY,        -- connection_session_id / history ref
  connection_id   integer,                          -- guacamole_connection.connection_id
  username        varchar(255),
  risk_score      smallint NOT NULL DEFAULT 0
                    CHECK (risk_score BETWEEN 0 AND 100),
  reconnect_count integer NOT NULL DEFAULT 0,
  source_device   varchar(255),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_session_metrics_connection ON session_metrics(connection_id);
CREATE INDEX IF NOT EXISTS idx_session_metrics_username   ON session_metrics(username);
CREATE INDEX IF NOT EXISTS idx_session_metrics_risk       ON session_metrics(risk_score DESC);`,

    // ─── Host authentication log ingestion (Linux rsyslog / Windows events) ───
    `CREATE TABLE IF NOT EXISTS host_auth_raw_logs (
      id                  BIGSERIAL PRIMARY KEY,
      received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
      source_os           VARCHAR(32) NOT NULL
                            CHECK (source_os IN ('linux', 'windows')),
      collector_type      VARCHAR(32) NOT NULL
                            CHECK (collector_type IN ('rsyslog_udp', 'rsyslog_tcp', 'http_json')),
      raw_message         TEXT NOT NULL,
      raw_payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
      parse_status        VARCHAR(32) NOT NULL DEFAULT 'pending'
                            CHECK (parse_status IN ('pending', 'parsed', 'failed', 'duplicate', 'ignored')),
      parse_error         TEXT,
      ingest_fingerprint  VARCHAR(128) UNIQUE
    );
    CREATE INDEX IF NOT EXISTS idx_host_auth_raw_received_at
      ON host_auth_raw_logs(received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_raw_source_os
      ON host_auth_raw_logs(source_os, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_raw_parse_status
      ON host_auth_raw_logs(parse_status, received_at DESC);`,

    `CREATE TABLE IF NOT EXISTS host_auth_events (
      id                  BIGSERIAL PRIMARY KEY,
      raw_log_id          BIGINT REFERENCES host_auth_raw_logs(id) ON DELETE SET NULL,
      source_os           VARCHAR(32) NOT NULL
                            CHECK (source_os IN ('linux', 'windows')),
      event_time          TIMESTAMPTZ NOT NULL,
      received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
      hostname            VARCHAR(255),
      host_ip             INET,
      username            VARCHAR(255),
      source_client_ip    INET,
      process_name        VARCHAR(64),
      pid                 INTEGER,
      auth_result         VARCHAR(32) NOT NULL DEFAULT 'other'
                            CHECK (auth_result IN (
                              'accepted', 'failed', 'session_opened', 'other', 'ignored')),
      auth_method         VARCHAR(64),
      message             TEXT NOT NULL,
      normalized          JSONB NOT NULL DEFAULT '{}'::jsonb,
      connection_id       INTEGER,
      correlation_status  VARCHAR(32) NOT NULL DEFAULT 'pending'
                            CHECK (correlation_status IN (
                              'pending', 'verified', 'bypass_suspected', 'ignored',
                              'inconclusive', 'error')),
      matched_history_id  INTEGER,
      correlation_reason  TEXT,
      correlated_at       TIMESTAMPTZ,
      ingest_fingerprint  VARCHAR(128) UNIQUE
    );
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_event_time
      ON host_auth_events(event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_hostname_time
      ON host_auth_events(hostname, event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_username_time
      ON host_auth_events(username, event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_correlation
      ON host_auth_events(correlation_status, event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_connection
      ON host_auth_events(connection_id, event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_host_auth_events_source_os
      ON host_auth_events(source_os, event_time DESC);`,

    `CREATE TABLE IF NOT EXISTS access_bypass_incidents (
      id                    BIGSERIAL PRIMARY KEY,
      host_auth_event_id    BIGINT NOT NULL REFERENCES host_auth_events(id) ON DELETE CASCADE,
      severity              VARCHAR(20) NOT NULL DEFAULT 'critical'
                              CHECK (severity IN ('low', 'medium', 'high', 'critical')),
      status                VARCHAR(20) NOT NULL DEFAULT 'open'
                              CHECK (status IN ('open', 'acknowledged', 'resolved', 'false_positive')),
      source_os             VARCHAR(32) NOT NULL
                              CHECK (source_os IN ('linux', 'windows')),
      hostname              VARCHAR(255),
      username              VARCHAR(255),
      source_client_ip      INET,
      connection_id         INTEGER,
      matched_history_id    INTEGER,
      reason                TEXT NOT NULL,
      alert_metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
      fingerprint           VARCHAR(255) UNIQUE,
      notification_event_id INTEGER REFERENCES notification_events(id) ON DELETE SET NULL,
      detected_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
      resolved_at           TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_access_bypass_status
      ON access_bypass_incidents(status, detected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_access_bypass_hostname
      ON access_bypass_incidents(hostname, detected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_access_bypass_username
      ON access_bypass_incidents(username, detected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_access_bypass_severity
      ON access_bypass_incidents(severity, detected_at DESC);`,

    // ─── Direct Access / PAM Bypass (agentless pull — separate from host_auth ingest) ───
    `CREATE TABLE IF NOT EXISTS direct_access_collector_targets (
      connection_id           INTEGER PRIMARY KEY,
      enabled                 BOOLEAN NOT NULL DEFAULT true,
      maintenance             BOOLEAN NOT NULL DEFAULT false,
      checkpoint_event_time   TIMESTAMPTZ,
      overlap_sec             INTEGER NOT NULL DEFAULT 300 CHECK (overlap_sec >= 0),
      last_run_at             TIMESTAMPTZ,
      last_status             VARCHAR(32),
      last_error              TEXT,
      events_collected_last_run INTEGER NOT NULL DEFAULT 0,
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
    );`,

    `CREATE TABLE IF NOT EXISTS direct_access_login_events (
      id                    BIGSERIAL PRIMARY KEY,
      connection_id         INTEGER NOT NULL,
      source_os             VARCHAR(32) NOT NULL DEFAULT 'linux'
                            CHECK (source_os IN ('linux', 'windows')),
      event_time            TIMESTAMPTZ NOT NULL,
      hostname              VARCHAR(255),
      username              VARCHAR(255),
      source_client_ip      INET,
      auth_result           VARCHAR(32) NOT NULL,
      auth_method           VARCHAR(64),
      message               TEXT NOT NULL,
      raw_line              TEXT,
      correlation_outcome   VARCHAR(32) NOT NULL DEFAULT 'pending',
      event_fingerprint     VARCHAR(255) NOT NULL UNIQUE,
      collected_at          TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_da_login_events_time
      ON direct_access_login_events(event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_da_login_events_conn
      ON direct_access_login_events(connection_id, event_time DESC);
    CREATE INDEX IF NOT EXISTS idx_da_login_events_outcome
      ON direct_access_login_events(correlation_outcome, event_time DESC);`,

    `CREATE TABLE IF NOT EXISTS direct_access_findings (
      id                    BIGSERIAL PRIMARY KEY,
      login_event_id        BIGINT NOT NULL REFERENCES direct_access_login_events(id) ON DELETE CASCADE,
      finding_type          VARCHAR(64) NOT NULL,
      severity              VARCHAR(20) NOT NULL DEFAULT 'high'
                            CHECK (severity IN ('low', 'medium', 'high', 'critical')),
      status                VARCHAR(20) NOT NULL DEFAULT 'open'
                            CHECK (status IN ('open', 'acknowledged', 'resolved', 'false_positive')),
      connection_id         INTEGER,
      hostname              VARCHAR(255),
      username              VARCHAR(255),
      source_client_ip      INET,
      reason_code           VARCHAR(128) NOT NULL,
      reason_detail         TEXT,
      fingerprint           VARCHAR(255) NOT NULL UNIQUE,
      alert_metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
      detected_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
      resolved_at           TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_da_findings_status
      ON direct_access_findings(status, detected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_da_findings_type
      ON direct_access_findings(finding_type, detected_at DESC);`,

    `CREATE TABLE IF NOT EXISTS direct_access_collector_runs (
      id                    BIGSERIAL PRIMARY KEY,
      started_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
      finished_at           TIMESTAMPTZ,
      targets_total         INTEGER NOT NULL DEFAULT 0,
      targets_ok            INTEGER NOT NULL DEFAULT 0,
      targets_failed        INTEGER NOT NULL DEFAULT 0,
      summary               JSONB NOT NULL DEFAULT '{}'::jsonb
    );
    CREATE INDEX IF NOT EXISTS idx_da_collector_runs_started
      ON direct_access_collector_runs(started_at DESC);`,

    `CREATE TABLE IF NOT EXISTS scanner_configurations (
      id                      SERIAL PRIMARY KEY,
      name                    VARCHAR(255) NOT NULL,
      scanner_type            VARCHAR(32) NOT NULL DEFAULT 'antimalware'
                                CHECK (scanner_type IN ('antimalware', 'sandbox')),
      server_endpoint         VARCHAR(512) NOT NULL,
      scan_path               VARCHAR(128) NOT NULL DEFAULT '/scan',
      health_path             VARCHAR(128) NOT NULL DEFAULT '/health',
      use_tls                 BOOLEAN NOT NULL DEFAULT false,
      authentication          VARCHAR(32) NOT NULL DEFAULT 'none'
                                CHECK (authentication IN ('none', 'api_key', 'credentials')),
      status                  VARCHAR(20) NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active', 'inactive')),
      connection_timeout_sec  INTEGER NOT NULL DEFAULT 30 CHECK (connection_timeout_sec > 0),
      scan_timeout_sec        INTEGER NOT NULL DEFAULT 300 CHECK (scan_timeout_sec > 0),
      max_file_size_mb        INTEGER NOT NULL DEFAULT 1024 CHECK (max_file_size_mb > 0),
      failure_action          VARCHAR(32) NOT NULL DEFAULT 'block'
                                CHECK (failure_action IN ('block', 'escalate', 'allow')),
      malware_action          VARCHAR(16) NOT NULL DEFAULT 'block'
                                CHECK (malware_action IN ('block', 'review', 'allow')),
      health_status           VARCHAR(32) NOT NULL DEFAULT 'unknown'
                                CHECK (health_status IN ('healthy', 'degraded', 'unhealthy', 'unknown')),
      last_health_check_at    TIMESTAMPTZ,
      health_details          JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at              TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_scanner_configurations_type_status
      ON scanner_configurations(scanner_type, status);`,

    `CREATE TABLE IF NOT EXISTS file_scan_events (
      id                BIGSERIAL PRIMARY KEY,
      scanner_id        INTEGER REFERENCES scanner_configurations(id) ON DELETE SET NULL,
      file_name         VARCHAR(512),
      file_size_bytes   BIGINT,
      file_hash         VARCHAR(128),
      content_type      VARCHAR(128),
      username          VARCHAR(255),
      session_id        VARCHAR(255),
      source            VARCHAR(512),
      destination       VARCHAR(512),
      direction         VARCHAR(16) CHECK (direction IN ('inbound', 'outbound')),
      scan_result       VARCHAR(32) NOT NULL DEFAULT 'pending'
                          CHECK (scan_result IN (
                            'clean', 'malicious', 'suspicious', 'scan_error',
                            'cannot_inspect', 'blocked_encrypted', 'pending'
                          )),
      threat_name       VARCHAR(512),
      action_taken      VARCHAR(32) CHECK (action_taken IN (
                          'allowed', 'blocked', 'quarantined', 'pending_approval', 'skipped'
                        )),
      policy_snapshot   JSONB NOT NULL DEFAULT '{}'::jsonb,
      scan_response     JSONB NOT NULL DEFAULT '{}'::jsonb,
      scanned_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_file_scan_events_scanned_at
      ON file_scan_events(scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_file_scan_events_scanner_id
      ON file_scan_events(scanner_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_file_scan_events_username
      ON file_scan_events(username, scanned_at DESC);`,

];

// Migrations to add new columns to existing tables
const migrations = [
    `ALTER TABLE scanner_configurations
       ADD COLUMN IF NOT EXISTS malware_action VARCHAR(16) NOT NULL DEFAULT 'block';
     DO $$
     BEGIN
       ALTER TABLE scanner_configurations
         DROP CONSTRAINT IF EXISTS scanner_configurations_malware_action_check;
       ALTER TABLE scanner_configurations
         ADD CONSTRAINT scanner_configurations_malware_action_check
         CHECK (malware_action IN ('block', 'review', 'allow'));
     END $$;`,

    `ALTER TABLE file_scan_events
      ADD COLUMN IF NOT EXISTS transfer_id VARCHAR(255),
      ADD COLUMN IF NOT EXISTS connection_id VARCHAR(255),
      ADD COLUMN IF NOT EXISTS connection_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS asset_hostname VARCHAR(255),
      ADD COLUMN IF NOT EXISTS asset_ip VARCHAR(64),
      ADD COLUMN IF NOT EXISTS decision_reason VARCHAR(32),
      ADD COLUMN IF NOT EXISTS user_message TEXT,
      ADD COLUMN IF NOT EXISTS scanner_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS scan_duration_ms INTEGER,
      ADD COLUMN IF NOT EXISTS scanner_http_status INTEGER,
      ADD COLUMN IF NOT EXISTS error_message TEXT,
      ADD COLUMN IF NOT EXISTS transfer_status VARCHAR(32) NOT NULL DEFAULT 'not_started',
      ADD COLUMN IF NOT EXISTS transfer_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
     CREATE INDEX IF NOT EXISTS idx_file_scan_events_transfer_id
       ON file_scan_events(transfer_id);
     CREATE INDEX IF NOT EXISTS idx_file_scan_events_action_time
       ON file_scan_events(action_taken, scanned_at DESC);`,

    `ALTER TABLE file_scan_events
       ADD COLUMN IF NOT EXISTS scan_status VARCHAR(32) NOT NULL DEFAULT 'allowed',
       ADD COLUMN IF NOT EXISTS sandbox_task_id BIGINT,
       ADD COLUMN IF NOT EXISTS sandbox_status VARCHAR(32),
       ADD COLUMN IF NOT EXISTS sandbox_score INTEGER,
       ADD COLUMN IF NOT EXISTS sandbox_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
       ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(255),
       ADD COLUMN IF NOT EXISTS review_comment TEXT,
       ADD COLUMN IF NOT EXISTS review_decided_at TIMESTAMPTZ,
       ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
       ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
     CREATE INDEX IF NOT EXISTS idx_file_scan_events_scan_status_updated_at
       ON file_scan_events(scan_status, updated_at);
     CREATE INDEX IF NOT EXISTS idx_file_scan_events_sandbox_task_id
       ON file_scan_events(sandbox_task_id);`,

    `CREATE TABLE IF NOT EXISTS file_review_history (
      id BIGSERIAL PRIMARY KEY,
      file_scan_event_id BIGINT NOT NULL UNIQUE REFERENCES file_scan_events(id) ON DELETE CASCADE,
      review_status VARCHAR(32) NOT NULL DEFAULT 'pending'
        CHECK (review_status IN ('pending', 'approved', 'rejected', 'expired', 'cancelled')),
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      decided_at TIMESTAMPTZ,
      reviewed_by VARCHAR(255),
      review_comment TEXT,
      file_name VARCHAR(512),
      username VARCHAR(255),
      session_id VARCHAR(255),
      transfer_id VARCHAR(255),
      scan_result VARCHAR(32),
      threat_name VARCHAR(512),
      scanner_name VARCHAR(255),
      source VARCHAR(512),
      destination VARCHAR(512),
      direction VARCHAR(16),
      decision_reason VARCHAR(64),
      user_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_file_review_history_submitted_at
      ON file_review_history(submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_file_review_history_status_submitted
      ON file_review_history(review_status, submitted_at DESC);`,

    `INSERT INTO file_review_history (
      file_scan_event_id, review_status, submitted_at, decided_at, reviewed_by, review_comment,
      file_name, username, session_id, transfer_id, scan_result, threat_name, scanner_name,
      source, destination, direction, decision_reason, user_message
    )
    SELECT
      e.id,
      CASE
        WHEN e.decision_reason = 'cancelled_by_user' THEN 'cancelled'
        WHEN e.scan_status = 'approved' THEN 'approved'
        WHEN e.scan_status = 'rejected' THEN 'rejected'
        WHEN e.scan_status = 'expired' THEN 'expired'
        WHEN e.scan_status = 'pending_review' THEN 'pending'
        WHEN e.action_taken = 'pending_approval' THEN 'pending'
        ELSE 'expired'
      END,
      e.scanned_at,
      e.review_decided_at,
      e.reviewed_by,
      e.review_comment,
      e.file_name, e.username, e.session_id, e.transfer_id, e.scan_result, e.threat_name,
      s.name, e.source, e.destination, e.direction, e.decision_reason, e.user_message
    FROM file_scan_events e
    LEFT JOIN scanner_configurations s ON s.id = e.scanner_id
    WHERE e.scan_status IN ('pending_review', 'approved', 'rejected', 'expired')
       OR e.action_taken = 'pending_approval'
       OR e.decision_reason = 'cancelled_by_user'
       OR e.reviewed_by IS NOT NULL
    ON CONFLICT (file_scan_event_id) DO NOTHING;`,

    `ALTER TABLE live_monitoring_keys DROP CONSTRAINT IF EXISTS live_monitoring_keys_session_id_key;`,

    `UPDATE account_discovery SET asset_ip = COALESCE(asset_ip, asset_hostname, '0.0.0.0') WHERE asset_ip IS NULL`,

    // ─── Schema sync: CREATE TABLE from schema.sql (idempotent) ─────────────────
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
    `CREATE TABLE IF NOT EXISTS tbpam_core_registry (
      id SERIAL PRIMARY KEY,
      session_id VARCHAR(255) NOT NULL UNIQUE,
      core_url VARCHAR(512) NOT NULL,
      core_id VARCHAR(64),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE TABLE IF NOT EXISTS pam_sessions (
      id UUID PRIMARY KEY,
      tenant_id VARCHAR(128),
      user_id VARCHAR(128),
      username VARCHAR(255) NOT NULL,
      connection_id INTEGER NOT NULL,
      protocol VARCHAR(32) NOT NULL,
      core_id VARCHAR(64),
      core_url VARCHAR(512),
      status VARCHAR(48) NOT NULL DEFAULT 'requested',
      source_ip VARCHAR(128),
      tunnel_uuid VARCHAR(128),
      failure_reason TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      ended_at TIMESTAMP WITH TIME ZONE
    );`,
    `CREATE TABLE IF NOT EXISTS pam_launch_grants (
      id UUID PRIMARY KEY,
      pam_session_id UUID NOT NULL REFERENCES pam_sessions(id) ON DELETE CASCADE,
      grant_hash CHAR(64) NOT NULL,
      tenant_id VARCHAR(128),
      username VARCHAR(255) NOT NULL,
      connection_id INTEGER NOT NULL,
      protocol VARCHAR(32) NOT NULL,
      core_id VARCHAR(64),
      core_url VARCHAR(512),
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      consumed_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_pam_launch_grants_grant_hash ON pam_launch_grants(grant_hash);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_launch_grants_session ON pam_launch_grants(pam_session_id);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_sessions_username_created ON pam_sessions(username, created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_pam_sessions_connection_status ON pam_sessions(connection_id, status);`,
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
    `CREATE TABLE IF NOT EXISTS acl_policy (
    id SERIAL PRIMARY KEY,
    policy_name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    protocol VARCHAR(50),
    priority INTEGER DEFAULT 1,
    default_action VARCHAR(10) DEFAULT 'deny'
    CHECK (default_action IN ('allow', 'deny')),
    status BOOLEAN DEFAULT TRUE,
    stop_evaluation_on_match BOOLEAN DEFAULT FALSE,
    custom_deny_message TEXT,
    users JSONB DEFAULT '[]'::jsonb,
    devices JSONB DEFAULT '[]'::jsonb,
    command_groups JSONB DEFAULT '[]'::jsonb,
    connection_ips JSONB DEFAULT '[]'::jsonb,
    blocked_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);`,
    `CREATE TABLE IF NOT EXISTS command_logs (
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
    CONSTRAINT unique_timestamp_connection_type UNIQUE (timestamp, connection_session_id, type, command)
);`,
    `CREATE TABLE IF NOT EXISTS log_sync_state (
    id SERIAL PRIMARY KEY,
    log_file VARCHAR(255) NOT NULL UNIQUE,
    last_line_offset BIGINT NOT NULL DEFAULT 0,
    last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);`,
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
    `CREATE TABLE IF NOT EXISTS report_schedules (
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
    next_run      TIMESTAMPTZ,
    created_by    VARCHAR(100),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);`,
    `CREATE TABLE IF NOT EXISTS report_history (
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
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);`,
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
    asset_id INT REFERENCES guacamole_connection(connection_id) ON DELETE CASCADE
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
    `CREATE TABLE IF NOT EXISTS ad_configuration (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    ad_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);`,
    `CREATE TABLE IF NOT EXISTS guacamole_sftp_file_log (
    log_id SERIAL PRIMARY KEY,
    username VARCHAR(128) NOT NULL,
    remote_host VARCHAR(256) DEFAULT NULL,
    connection_name VARCHAR(128) DEFAULT NULL,
    transfer_type VARCHAR(10) NOT NULL
        CHECK (transfer_type IN ('UPLOAD', 'DOWNLOAD')),
    filename TEXT NOT NULL,
    status VARCHAR(20) NOT NULL
        CHECK (status IN ('STARTED', 'COMPLETED', 'FAILED')),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    logged_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    file_size_bytes BIGINT DEFAULT 0 NOT NULL
);`,

    // ─── Schema sync: ADD COLUMN from schema.sql (idempotent) ─────────────────
    // syslog_configuration
    `ALTER TABLE syslog_configuration ADD COLUMN IF NOT EXISTS config jsonb DEFAULT '{}'::jsonb NOT NULL;`,
    // login_logs
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS session_id character varying(255);`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS login_time timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS logout_time timestamp with time zone;`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS status character varying(50);`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS private_ip character varying(255);`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS public_ip character varying(255);`,
    `ALTER TABLE login_logs ADD COLUMN IF NOT EXISTS location jsonb DEFAULT '{}'::jsonb;`,
    // direct_access_login_events — correlation detail for UI
    `ALTER TABLE direct_access_login_events ADD COLUMN IF NOT EXISTS matched_history_id INTEGER;`,
    `ALTER TABLE direct_access_login_events ADD COLUMN IF NOT EXISTS correlation_detail JSONB NOT NULL DEFAULT '{}'::jsonb;`,
    `ALTER TABLE direct_access_collector_targets ADD COLUMN IF NOT EXISTS collector_ssh_client_ports JSONB NOT NULL DEFAULT '[]'::jsonb;`,
    // live_monitoring_keys
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS session_id character varying(255) NOT NULL;`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS monitoring_key text NOT NULL;`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS sharing_profile_id character varying(255);`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS sharing_profile_name character varying(255);`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS expires_at timestamp with time zone DEFAULT (CURRENT_TIMESTAMP + '24:00:00'::interval);`,
    `ALTER TABLE live_monitoring_keys ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;`,
    // command_groups
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS group_name character varying(255) NOT NULL;`,
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS group_description character varying(255);`,
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS status boolean DEFAULT true;`,
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS command_list jsonb DEFAULT '[]'::jsonb NOT NULL;`,
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE command_groups ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // acl_policy
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS policy_name character varying(255) NOT NULL;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS description text;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS protocol character varying(50);`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS priority integer DEFAULT 1;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS default_action character varying(10) DEFAULT 'deny';`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS status boolean DEFAULT true;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS stop_evaluation_on_match boolean DEFAULT false;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS custom_deny_message text;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS users jsonb DEFAULT '[]'::jsonb;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS devices jsonb DEFAULT '[]'::jsonb;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS command_groups jsonb DEFAULT '[]'::jsonb;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS connection_ips JSONB DEFAULT '[]'::jsonb;`,
    `ALTER TABLE acl_policy ADD COLUMN IF NOT EXISTS blocked_message TEXT;`,
    // command_logs
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS "timestamp" timestamp with time zone NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS asset_ip character varying(45) NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS connection_session_id character varying(255) NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS session_id character varying(500) NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS execution_path character varying(1000) DEFAULT 'unknown';`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS asset_username character varying(50) DEFAULT 'unknown';`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS command text NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS type character varying(20) NOT NULL;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS command_status character varying(50) DEFAULT 'executed';`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS exit_code integer;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS output text;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS error_message text;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE command_logs ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE command_logs DROP CONSTRAINT IF EXISTS unique_timestamp_connection_type;`,
    `DO $$ BEGIN
        ALTER TABLE command_logs ADD CONSTRAINT unique_timestamp_connection_type
            UNIQUE (timestamp, connection_session_id, type, command);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;`,
    // notification_settings
    `ALTER TABLE notification_settings ADD COLUMN IF NOT EXISTS provider_type character varying(20) NOT NULL;`,
    `ALTER TABLE notification_settings ADD COLUMN IF NOT EXISTS config jsonb DEFAULT '{}'::jsonb NOT NULL;`,
    `ALTER TABLE notification_settings ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // notification_rules
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS rule_name character varying(255) NOT NULL;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS event_type character varying(100) NOT NULL;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS channels jsonb DEFAULT '["email"]'::jsonb NOT NULL;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS recipients jsonb DEFAULT '{}'::jsonb NOT NULL;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS filters jsonb DEFAULT '{}'::jsonb;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS enabled boolean DEFAULT true;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE notification_rules ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // notification_events
    `ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS event_type character varying(100) NOT NULL;`,
    `ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS message text NOT NULL;`,
    `ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS context jsonb DEFAULT '{}'::jsonb NOT NULL;`,
    `ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // ip_reputation
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS ip inet NOT NULL;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS reputation character varying(20) NOT NULL;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS score integer NOT NULL;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS source character varying(100) NOT NULL;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS location jsonb;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS last_seen timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE ip_reputation ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // log_sync_state
    `ALTER TABLE log_sync_state ADD COLUMN IF NOT EXISTS log_file character varying(255) NOT NULL;`,
    `ALTER TABLE log_sync_state ADD COLUMN IF NOT EXISTS last_line_offset bigint DEFAULT 0 NOT NULL;`,
    `ALTER TABLE log_sync_state ADD COLUMN IF NOT EXISTS last_synced_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // itsm_ticket_details
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS asset_name character varying(255) NOT NULL;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS asset_ip character varying(45) NOT NULL;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS start_time timestamp with time zone NOT NULL;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS end_time timestamp with time zone NOT NULL;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE itsm_ticket_details ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // itsm_permission_schedules
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS ticket_id integer NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS connection_id character varying(50) NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS asset_name character varying(255) NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS grant_at timestamp with time zone NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS revoke_at timestamp with time zone NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'pending' NOT NULL;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS grant_executed boolean DEFAULT false;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS revoke_executed boolean DEFAULT false;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS error_message text;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE itsm_permission_schedules ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // account_discovery
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS asset_hostname character varying(255);`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS asset_ip character varying(45) NOT NULL;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS last_login text;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS last_login_ip character varying(45);`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS last_login_time timestamp with time zone;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS passwd_change_date integer;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS passwd_expiry integer;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS user_groups text;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS sudoers text;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS authorized_keys text;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS discovered_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE account_discovery ADD COLUMN IF NOT EXISTS discovery_run_id character varying(100);`,
    // account_discovery_execution_history
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS task character varying(255) DEFAULT 'Account Discovery' NOT NULL;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS trigger_mode character varying(255);`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS date_start timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS date_finished timestamp with time zone;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS status character varying(50) DEFAULT 'Running' NOT NULL;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS login_state character varying(255);`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS playbook_response text;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS discovery_run_id character varying(100);`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS request_type character varying(100);`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS asset_name character varying(255);`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS resolved_hosts jsonb DEFAULT '[]'::jsonb;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS exit_code integer;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS hosts_processed integer DEFAULT 0;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS accounts_stored integer DEFAULT 0;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS error_message text;`,
    `ALTER TABLE account_discovery_execution_history ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // asset_requests
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS asset_id character varying(50) NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS asset_name character varying(255) NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS description text NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS username character varying(255);`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS role character varying(255);`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS type character varying(20) DEFAULT 'Asset' NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS command text;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS start_date date NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS end_date date NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS priority character varying(20) NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'pending' NOT NULL;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS comment text;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS grant_executed boolean DEFAULT false;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS revoke_executed boolean DEFAULT false;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE asset_requests ADD COLUMN IF NOT EXISTS unblock_audit jsonb;`,
    `ALTER TABLE asset_requests
       ALTER COLUMN start_date TYPE DATE
       USING (CASE WHEN start_date IS NULL THEN NULL ELSE (start_date AT TIME ZONE 'Asia/Kolkata')::date END);`,
    `ALTER TABLE asset_requests
       ALTER COLUMN end_date TYPE DATE
       USING (CASE WHEN end_date IS NULL THEN NULL ELSE (end_date AT TIME ZONE 'Asia/Kolkata')::date END);`,

    // User account validity ("valid-from" / "valid-until") is a calendar-day
    // window that Guacamole resolves in the *user's* timezone. Users created
    // before the timezone fix carry Indian/Antananarivo (+03:00) while the
    // calendar timezone is Asia/Kolkata (+05:30), which resolved those days one
    // day early. Move them onto the calendar timezone.
    `DO $$
     BEGIN
         IF to_regclass('public.guacamole_user') IS NOT NULL THEN
             UPDATE guacamole_user
                SET timezone = 'Asia/Kolkata'
              WHERE timezone = 'Indian/Antananarivo';
         END IF;
     END $$;`,

    `ALTER TABLE script_execution
       ALTER COLUMN executed_at TYPE TIMESTAMPTZ
       USING executed_at AT TIME ZONE 'Asia/Kolkata'`,
    `ALTER TABLE script_execution
       ALTER COLUMN executed_at SET DEFAULT NOW()`,

    // Report schedule/history timestamps were "timestamp without time zone".
    // node-pg always writes the UTC wall clock into such a column, but reads it
    // back as local time — so the same value meant two different moments and
    // the "next run" shown to the user did not match the configured run time.
    // The stored values are UTC wall clocks, so they become true instants as-is.
    `ALTER TABLE report_schedules
       ALTER COLUMN next_run TYPE TIMESTAMPTZ
       USING (CASE WHEN next_run IS NULL THEN NULL ELSE (next_run AT TIME ZONE 'UTC') END);`,
    `ALTER TABLE report_schedules
       ALTER COLUMN created_at TYPE TIMESTAMPTZ
       USING (CASE WHEN created_at IS NULL THEN NULL ELSE (created_at AT TIME ZONE 'UTC') END);`,
    `ALTER TABLE report_schedules
       ALTER COLUMN updated_at TYPE TIMESTAMPTZ
       USING (CASE WHEN updated_at IS NULL THEN NULL ELSE (updated_at AT TIME ZONE 'UTC') END);`,
    `ALTER TABLE report_history
       ALTER COLUMN created_at TYPE TIMESTAMPTZ
       USING (CASE WHEN created_at IS NULL THEN NULL ELSE (created_at AT TIME ZONE 'UTC') END);`,

    `ALTER TABLE script_manager
       ALTER COLUMN created_at TYPE TIMESTAMPTZ
       USING created_at AT TIME ZONE 'Asia/Kolkata'`,
    `ALTER TABLE script_manager
       ALTER COLUMN created_at SET DEFAULT NOW()`,
    // asset_request_workflow_logs
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS request_id integer NOT NULL;`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS previous_status character varying(20);`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS new_status character varying(20) NOT NULL;`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS action character varying(50) NOT NULL;`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS acted_by_username character varying(255) NOT NULL;`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS acted_by_role character varying(255);`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS comments text;`,
    `ALTER TABLE asset_request_workflow_logs ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // report_schedules
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS name character varying(255) NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS type character varying(100) NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS format character varying(20) DEFAULT 'PDF' NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS frequency character varying(20) NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS run_time character varying(10) DEFAULT '08:00' NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS day_of_week character varying(20);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS day_of_month character varying(5);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS recipients jsonb DEFAULT '[]'::jsonb NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS data_source character varying(100);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS date_range character varying(50);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'active' NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS next_run timestamp without time zone;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS created_by character varying(100);`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS created_at timestamp without time zone DEFAULT now() NOT NULL;`,
    `ALTER TABLE report_schedules ADD COLUMN IF NOT EXISTS updated_at timestamp without time zone DEFAULT now() NOT NULL;`,
    // report_history
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS name character varying(255) NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS type character varying(100) NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS format character varying(20) DEFAULT 'PDF' NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS trigger character varying(20) DEFAULT 'On-demand' NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'completed' NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS sent_to text;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS data_source character varying(100);`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS date_range character varying(50);`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS row_count integer DEFAULT 0 NOT NULL;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS generated_by character varying(100);`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS schedule_id integer;`,
    `ALTER TABLE report_history ADD COLUMN IF NOT EXISTS created_at timestamp without time zone DEFAULT now() NOT NULL;`,
    // script_manager
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS username character varying(255) NOT NULL;`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS script_name character varying(255) NOT NULL;`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS type character varying(100) NOT NULL;`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS tags text[];`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS description text;`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS script_content text;`,
    `ALTER TABLE script_manager ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT now();`,
    // script_access_assets
    `ALTER TABLE script_access_assets ADD COLUMN IF NOT EXISTS script_id integer;`,
    `ALTER TABLE script_access_assets ADD COLUMN IF NOT EXISTS asset_id integer;`,
    // script_execution
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS execution_group_id uuid NOT NULL;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS script_id integer;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS initiated_by character varying(255) NOT NULL;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS asset_id integer NOT NULL;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS status character varying(50) NOT NULL;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS output text;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS duration integer;`,
    `ALTER TABLE script_execution ADD COLUMN IF NOT EXISTS executed_at timestamp with time zone DEFAULT now();`,
    // ad_configuration
    `ALTER TABLE ad_configuration ADD COLUMN IF NOT EXISTS name character varying(255) NOT NULL;`,
    `ALTER TABLE ad_configuration ADD COLUMN IF NOT EXISTS ad_config jsonb DEFAULT '{}'::jsonb NOT NULL;`,
    `ALTER TABLE ad_configuration ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    `ALTER TABLE ad_configuration ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP;`,
    // guacamole_sftp_file_log
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS username character varying(128) NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS remote_host character varying(256) DEFAULT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS connection_name character varying(128) DEFAULT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS transfer_type character varying(10) NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS filename text NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS status character varying(20) NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now() NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS logged_at timestamptz DEFAULT now() NOT NULL;`,
    `ALTER TABLE guacamole_sftp_file_log ADD COLUMN IF NOT EXISTS file_size_bytes bigint DEFAULT 0 NOT NULL;`,

    // ─── Schema sync: indexes from schema.sql (idempotent) ─────────────────
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_asset_ip ON account_discovery USING btree (asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_discovery_run_id ON account_discovery USING btree (discovery_run_id);`,
    `CREATE INDEX IF NOT EXISTS idx_account_discovery_username ON account_discovery USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_date_start ON account_discovery_execution_history USING btree (date_start DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_discovery_run_id ON account_discovery_execution_history USING btree (discovery_run_id);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_status ON account_discovery_execution_history USING btree (status);`,
    `CREATE INDEX IF NOT EXISTS idx_ad_exec_history_task ON account_discovery_execution_history USING btree (task);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_request_workflow_logs_created_at ON asset_request_workflow_logs USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_request_workflow_logs_request_id ON asset_request_workflow_logs USING btree (request_id);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_asset_id ON asset_requests USING btree (asset_id);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_created_at ON asset_requests USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_status ON asset_requests USING btree (status);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_type ON asset_requests USING btree (type);`,
    `CREATE INDEX IF NOT EXISTS idx_asset_requests_username ON asset_requests USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_asset_ip ON command_logs USING btree (asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_connection_session_id ON command_logs USING btree (connection_session_id);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_timestamp ON command_logs USING btree ("timestamp" DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_type ON command_logs USING btree (type);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_type_timestamp ON command_logs USING btree (type, "timestamp" DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_username ON command_logs USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS idx_command_logs_username_timestamp ON command_logs USING btree (username, "timestamp" DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_grant_at ON itsm_permission_schedules USING btree (grant_at);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_revoke_at ON itsm_permission_schedules USING btree (revoke_at);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_status ON itsm_permission_schedules USING btree (status);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_schedules_ticket_id ON itsm_permission_schedules USING btree (ticket_id);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_asset_ip ON itsm_ticket_details USING btree (asset_ip);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_start_time ON itsm_ticket_details USING btree (start_time DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_itsm_ticket_details_username ON itsm_ticket_details USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS idx_notification_events_created_at ON notification_events USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_notification_events_event_type ON notification_events USING btree (event_type);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_created_at ON report_history USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_report_history_schedule_id ON report_history USING btree (schedule_id);`,
    `CREATE INDEX IF NOT EXISTS idx_report_schedules_status_next_run ON report_schedules USING btree (status, next_run);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_created_at ON guacamole_sftp_file_log USING btree (created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_remote_host ON guacamole_sftp_file_log USING btree (remote_host);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_status ON guacamole_sftp_file_log USING btree (status);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_transfer_type ON guacamole_sftp_file_log USING btree (transfer_type);`,
    `CREATE INDEX IF NOT EXISTS idx_sftp_file_log_username ON guacamole_sftp_file_log USING btree (username);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_connection_name ON guacamole_sftp_file_log USING btree (connection_name);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_logged_at ON guacamole_sftp_file_log USING btree (created_at);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_transfer_type ON guacamole_sftp_file_log USING btree (transfer_type);`,
    `CREATE INDEX IF NOT EXISTS sftp_log_username ON guacamole_sftp_file_log USING btree (username);`,

    // ─── Remove multitenancy schema (idempotent rollback) ─────────────────
    `DROP INDEX IF EXISTS notification_settings_tenant_provider_uidx;`,
    `DROP INDEX IF EXISTS notification_settings_legacy_provider_uidx;`,
    `DROP INDEX IF EXISTS account_discovery_tenant_asset_user_uidx;`,
    `DROP INDEX IF EXISTS account_discovery_legacy_asset_user_uidx;`,
    `DROP INDEX IF EXISTS script_manager_tenant_name_uidx;`,
    `DROP INDEX IF EXISTS script_manager_legacy_name_uidx;`,
    `DO $$
     BEGIN
         IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notification_settings_provider_type_key') THEN
             ALTER TABLE notification_settings ADD CONSTRAINT notification_settings_provider_type_key UNIQUE (provider_type);
         END IF;
     END $$;`,
    `DO $$
     BEGIN
         IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'account_discovery_asset_ip_username_key') THEN
             ALTER TABLE account_discovery ADD CONSTRAINT account_discovery_asset_ip_username_key UNIQUE (asset_ip, username);
         END IF;
     END $$;`,

    `DROP INDEX IF EXISTS idx_login_logs_tenant;`,
    `DROP INDEX IF EXISTS idx_lmk_tenant;`,
    `DROP INDEX IF EXISTS idx_cg_tenant;`,
    `DROP INDEX IF EXISTS idx_acl_tenant;`,
    `DROP INDEX IF EXISTS idx_cl_tenant;`,
    `DROP INDEX IF EXISTS idx_cl_tenant_timestamp;`,
    `DROP INDEX IF EXISTS idx_sc_tenant;`,
    `DROP INDEX IF EXISTS idx_nr_tenant;`,
    `DROP INDEX IF EXISTS idx_ne_tenant;`,
    `DROP INDEX IF EXISTS idx_itd_tenant;`,
    `DROP INDEX IF EXISTS idx_ips_tenant;`,
    `DROP INDEX IF EXISTS idx_rs_tenant;`,
    `DROP INDEX IF EXISTS idx_rh_tenant;`,
    `DROP INDEX IF EXISTS idx_se_tenant;`,

    `ALTER TABLE login_logs DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE live_monitoring_keys DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE command_groups DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE acl_policy DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE command_logs DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE syslog_configuration DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE notification_settings DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE notification_rules DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE notification_events DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE itsm_ticket_details DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE itsm_permission_schedules DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE account_discovery DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE report_schedules DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE report_history DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE script_manager DROP COLUMN IF EXISTS tenant_id;`,
    `ALTER TABLE script_execution DROP COLUMN IF EXISTS tenant_id;`,

    `DROP TABLE IF EXISTS tbpam_tenant_connection_map CASCADE;`,
    `DROP TABLE IF EXISTS tbpam_tenant_user_map CASCADE;`,
    `DROP TABLE IF EXISTS tbpam_tenant_user_group_map CASCADE;`,
    `DROP TABLE IF EXISTS tbpam_tenant_connection_group_map CASCADE;`,
    `DROP TABLE IF EXISTS tbpam_backfill_progress CASCADE;`,

    // ─── anomaly_config / anomalies: align interim schema to the UI contract ─────
    // Renames columns for any dev DB that created the earlier interim version
    // (detector/display_name/automated_action -> type/label/auto_action, etc.).
    `DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomaly_config' AND column_name='detector') THEN
    ALTER TABLE anomaly_config RENAME COLUMN detector TO type;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomaly_config' AND column_name='display_name') THEN
    ALTER TABLE anomaly_config RENAME COLUMN display_name TO label;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomaly_config' AND column_name='automated_action') THEN
    ALTER TABLE anomaly_config RENAME COLUMN automated_action TO auto_action;
  END IF;
END $$;`,
    // Relax NOT NULL on the reset-default columns (interim version had them NOT NULL).
    `ALTER TABLE anomaly_config ALTER COLUMN default_threshold DROP NOT NULL;`,
    `ALTER TABLE anomaly_config ALTER COLUMN default_severity  DROP NOT NULL;`,
    `ALTER TABLE anomaly_config ALTER COLUMN default_action    DROP NOT NULL;`,
    `ALTER TABLE anomaly_config ADD COLUMN IF NOT EXISTS description text;`,
    `ALTER TABLE anomaly_config ADD COLUMN IF NOT EXISTS detection_note text;`,
    `ALTER TABLE anomaly_config ADD COLUMN IF NOT EXISTS uses_time_window boolean NOT NULL DEFAULT false;`,

    `DO $$
BEGIN
  -- consolidate redundant detector FK column into the single 'type' column
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomalies' AND column_name='detector') THEN
    ALTER TABLE anomalies DROP COLUMN detector;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomalies' AND column_name='detail') THEN
    ALTER TABLE anomalies RENAME COLUMN detail TO metadata;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='anomalies' AND column_name='session_ref') THEN
    ALTER TABLE anomalies RENAME COLUMN session_ref TO session_id;
  END IF;
END $$;`,
    `ALTER TABLE anomalies ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';`,
    `ALTER TABLE anomalies ADD COLUMN IF NOT EXISTS recommended_action text;`,

    // Enrichment columns added after user_profiles was first created (clearance-only).
    `ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS role varchar(64);`,
    `ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS status varchar(20) DEFAULT 'active';`,

    // ─── Seed the five anomaly detectors (values match the Detection UI) ─────────
    `INSERT INTO anomaly_config
       (type, label, description, detection_note, enabled,
        threshold_value, threshold_unit, time_window_minutes, uses_time_window,
        severity, auto_action,
        default_threshold, default_time_window, default_severity, default_action)
     VALUES
       ('frequent_session_reconnects', 'Frequent Reconnects',
        'A user repeatedly disconnects and reconnects privileged sessions within a short time period. This may indicate an attempt to bypass monitoring or unstable connectivity.',
        'Count reconnect attempts within a defined time window and compare with thresholds.',
        true, 5, 'attempts', 30, true,
        'medium', 'alert_only',
        5, 30, 'medium', 'alert_only'),

       ('multiple_concurrent_sessions', 'Concurrent Sessions',
        'A privileged account is used to open multiple active sessions at the same time from one or multiple devices.',
        'Monitor concurrent sessions for the same privileged account across endpoints and jump servers.',
        true, 3, 'sessions', NULL, false,
        'high', 'require_mfa',
        3, NULL, 'high', 'require_mfa'),

       ('session_duration_exceeded', 'Duration Exceeded',
        'A privileged session remains active much longer than the user''s usual session duration or beyond the organization''s policy.',
        'Compare current session duration with historical averages or configured maximum session timeout.',
        true, 120, 'minutes', NULL, false,
        'high', 'terminate_session',
        120, NULL, 'high', 'terminate_session'),

       ('unauthorized_server_access', 'Unauthorized Access',
        'A privileged user attempts to access servers or systems that are not assigned through role-based access policies.',
        'Validate target server against assigned assets, roles, and access policies before session establishment.',
        true, 1, 'count', NULL, false,
        'critical', 'block_connection',
        1, NULL, 'critical', 'block_connection'),

       ('unusual_session_volume', 'Unusual Volume',
        'The number of privileged sessions initiated by a user is significantly higher than their normal daily or weekly activity.',
        'Analyze historical session patterns and compare against current activity using configurable thresholds or behavioral analytics.',
        true, 8, 'sessions', 1440, true,
        'medium', 'alert_only',
        8, 1440, 'medium', 'alert_only')
     ON CONFLICT (type) DO NOTHING;`,

    // Default notification rule for PAM bypass detection (admins can customize in UI)
    `INSERT INTO notification_rules (rule_name, event_type, channels, recipients, filters, enabled)
     SELECT 'PAM Bypass Detected', 'pam_bypass_detected', '["email"]'::jsonb, '{}'::jsonb, '{}'::jsonb, true
     WHERE NOT EXISTS (
       SELECT 1 FROM notification_rules WHERE event_type = 'pam_bypass_detected'
     );`,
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
const cybersioPools = {};
let cybersioPrimaryPool = null;

const updatePrimaryAndSecondary = async () => {
    let newPrimary = null;
    let newSecondary = null;

    for (const host of HOSTS) {
        if (!pools[host]) {
            pools[host] = await __createPool(host);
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

const getCybersioDatabase = async () => {
    if (cybersioPrimaryPool) return cybersioPrimaryPool;
    if (!CYBERSIO_API_GATEWAY_HOSTS.length) {
        throw new Error('Cybersio API Gateway database hosts are not configured');
    }

    for (const host of CYBERSIO_API_GATEWAY_HOSTS) {
        if (!cybersioPools[host]) {
            cybersioPools[host] = new Pool({ ...CYBERSIO_DB_CONFIG, host });
            cybersioPools[host].on('error', (err) => {
                console.error(`[CybersioDB] pool error on ${host}:`, err.message);
            });
        }

        const pool = cybersioPools[host];
        const healthy = await __isHealthy(pool);
        if (!healthy) {
            console.error(`[CybersioDB] host unhealthy: ${host}`);
            continue;
        }

        cybersioPrimaryPool = pool;
        return cybersioPrimaryPool;
    }

    throw new Error('No healthy Cybersio API Gateway database pool available');
};


/**
 * Query the Cybersio API Gateway DB (auth-totp). Used for MFA / totp_enabled
 * and other gateway-owned user fields that are not stored in Guacamole.
 */
export const queryCybersio = async (text, params = []) => {
    const start = Date.now();
    try {
        const pool = await getCybersioDatabase();
        const res = await pool.query(text, params);
        const duration = Date.now() - start;
        if (duration > 1000) {
            console.warn(`[CybersioDB] Slow query detected: ${duration}ms`, {
                query: text.substring(0, 100) + '...',
            });
        }
        return res;
    } catch (error) {
        console.error('[CybersioDB] query failed:', error.message);
        cybersioPrimaryPool = null;
        throw error;
    }
};

/** Reads that must see rows just written (notification_events / HSM dashboard). */
export const queryReadPrimary = (text, params = []) => query(text, params, { isWrite: true });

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
            console.error(`------ERROR CREATING TABLE-----------`, error.message,error);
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
 * Checks out a dedicated client from the primary pool WITHOUT releasing it.
 *
 * Required for session-scoped state (Postgres advisory locks): `pg_advisory_lock` belongs to
 * the backend session, so the lock and its unlock must run on the same connection. `query()`
 * borrows whichever client the pool hands out, which is how a session lock gets leaked.
 * The caller owns the returned client and must call `.release()` exactly once.
 */
export const checkoutClient = async () => {
    const pool = await getPrimaryDatabase();
    return pool.connect();
};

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
    cybersioPrimaryPool = null;
    await Promise.all([
        ...Object.entries(pools).map(async ([host, pool]) => {
            try {
                await pool.end();
            } catch (err) {
                console.warn(`[db.closeAllPools] failed to close pool for ${host}:`, err.message);
            }
            delete pools[host];
        }),
        ...Object.entries(cybersioPools).map(async ([host, pool]) => {
            try {
                await pool.end();
            } catch (err) {
                console.warn(`[db.closeAllPools] failed to close Cybersio pool for ${host}:`, err.message);
            }
            delete cybersioPools[host];
        }),
    ]);
};

// Kick off schema creation on module load. Awaitable via `initReady` so the
// test harness (and any other consumer that needs to wait) can block on it.
export const initReady = createTable();
