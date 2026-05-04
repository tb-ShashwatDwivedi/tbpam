# Report Record Generation and SQL Queries

This document explains how backend report-related records are generated, for which event, and which SQL query is executed.

## 1) On-demand report generation (`POST /reports/generate`)

Flow:
- API calls `service.generateReport(...)`.
- Service internally calls `runReportGeneration(...)`.
- It computes `row_count` from selected data source and date range.
- It writes one row in `report_history`.
- It logs one row in `notification_events` with event type `report_generation`.

### 1.1 Row count query (for selected source + range)

Used in `computeReportRowCount(...)`:

```sql
SELECT COUNT(*) FROM ${actualTable} WHERE created_at >= NOW() - INTERVAL '${interval}'
```

Notes:
- `${actualTable}` comes from `DATA_SOURCE_TABLE_MAP` and is validated against `ALLOWED_DATA_TABLES`.
- `${interval}` comes from `DATE_RANGE_INTERVAL` (`last_1_day`, `last_7_days`, `last_30_days`, `last_90_days`, `last_year`).

For `POST /reports/generate`:
- `dateRange` is now expected from frontend payload.
- Allowed values: `last_1_day`, `last_7_days`, `last_30_days`, `last_90_days` (plus legacy `last_year` support).

### 1.2 Report history insert query

Used in `runReportGeneration(...)`:

```sql
INSERT INTO report_history (name, type, format, trigger, status, sent_to, data_source, date_range, row_count, generated_by, schedule_id)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *
```

Values written:
- `trigger = 'On-demand'`
- `status = 'completed'` if email send succeeds (or no recipients), otherwise `status = 'failed'`
- `schedule_id = NULL` for on-demand runs

### 1.3 Notification event insert query

Triggered by `notificationService.triggerNotification('report_generation', ...)`:

```sql
INSERT INTO notification_events (event_type, message, context)
VALUES ($1, $2, $3)
```

For reports:
- `event_type = 'report_generation'`
- `context.status = 'completed'` or `'failed'`

---

## 2) Scheduled report generation (background scheduler)

Flow:
- `startReportScheduler()` starts polling every `REPORT_SCHEDULER_POLL_MS` (default `60000` ms).
- `runReportSchedulerTick()` fetches due active schedules.
- For each due schedule, it calls `runReportGeneration(...)` with `trigger = 'Scheduled'`.
- Then it updates schedule `next_run`; on failure it also auto-pauses the schedule.

### 2.1 Due schedules select query

Used in `runReportSchedulerTick(...)`:

```sql
SELECT id, type, format, frequency, run_time, day_of_week, day_of_month, recipients, created_by, data_source, date_range
FROM report_schedules
WHERE status = 'active' AND next_run IS NOT NULL AND next_run <= NOW()
ORDER BY next_run ASC
LIMIT 20
```

### 2.2 Scheduled run history insert query

Same insert as on-demand:

```sql
INSERT INTO report_history (name, type, format, trigger, status, sent_to, data_source, date_range, row_count, generated_by, schedule_id)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *
```

Values differ for scheduled execution:
- `trigger = 'Scheduled'`
- `schedule_id = current schedule id`

### 2.3 Schedule update query after run

Built dynamically in `runReportSchedulerTick(...)`.

Success path:

```sql
UPDATE report_schedules SET next_run = $1, updated_at = NOW() WHERE id = $2
```

Failure path (email failure or generation failure):

```sql
UPDATE report_schedules SET next_run = $1, updated_at = NOW(), status = 'paused' WHERE id = $2
```

---

## 3) Schedule create/update events (configuration records)

These generate/modify records in `report_schedules` (not report execution history).

### 3.1 Create schedule query (`POST /reports/schedules`)

```sql
INSERT INTO report_schedules (name, type, format, frequency, run_time, day_of_week, day_of_month, recipients, data_source, date_range, next_run, created_by)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *
```

### 3.2 Update schedule query (`PUT /reports/schedules/:id`)

```sql
UPDATE report_schedules
SET name=$1, type=$2, format=$3, frequency=$4, run_time=$5,
    day_of_week=$6, day_of_month=$7, recipients=$8, data_source=$9, date_range=$10, next_run=$11, updated_at=NOW()
WHERE id=$12 RETURNING *
```

### 3.3 Delete schedule query

```sql
DELETE FROM report_schedules WHERE id=$1 RETURNING id
```

### 3.4 Toggle schedule status query

```sql
UPDATE report_schedules
SET status = CASE WHEN status='active' THEN 'paused' ELSE 'active' END, updated_at=NOW()
WHERE id=$1 RETURNING *
```

---

## 4) History and stats read queries

These do not generate records, but they explain how report event data is fetched and aggregated.

### 4.1 Report history count/list

```sql
SELECT COUNT(*) FROM report_history ${where}
```

```sql
SELECT * FROM report_history ${where} ORDER BY created_at DESC LIMIT $X OFFSET $Y
```

`${where}` may include:
- `name ILIKE ... OR type ILIKE ...`
- `trigger = ...`

### 4.2 Report stats queries

```sql
SELECT status, COUNT(*) FROM report_schedules GROUP BY status
```

```sql
SELECT status, sent_to, COUNT(*) FROM report_history
WHERE created_at >= date_trunc('month', NOW())
GROUP BY status, sent_to
```

---

## 5) DB schema used for report event records (`src/config/db.js`)

Main tables:
- `report_schedules`: schedule definitions and next-run state.
- `report_history`: one row per report execution event.
- `notification_events`: generic event log, includes `report_generation` events.

Report-related index usage:
- `idx_report_schedules_status_next_run` for scheduler due lookup.
- `idx_report_history_created_at` for history sorting/time-based reads.
- `idx_report_history_schedule_id` for schedule-to-history correlation.

