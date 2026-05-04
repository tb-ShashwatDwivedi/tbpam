-- ─── Reports Schema ──────────────────────────────────────────────────────────
-- Modelled after notification_events / notification_rules patterns.
-- Run once on first deploy; safe to re-run (IF NOT EXISTS guards).

-- Scheduled report definitions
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
);

CREATE INDEX IF NOT EXISTS idx_report_schedules_status_next_run ON report_schedules(status, next_run);
CREATE INDEX IF NOT EXISTS idx_report_history_created_at ON report_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_report_history_schedule_id ON report_history(schedule_id);

-- ─── notification_events stores report_generation events ─────────────────────
-- Uses the existing notification_events table (event_type = 'report_generation').
-- No additional table required — events are inserted via notificationService.triggerNotification().
--
-- notification_events schema (reference, already created):
--   id         SERIAL PRIMARY KEY
--   event_type VARCHAR      -- 'report_generation'
--   message    TEXT
--   context    JSONB        -- { action, target, username, detail, status }
--   created_at TIMESTAMP    DEFAULT NOW()
