# Direct Access module — progress

## 2026-11-30 — Direct Access vault / hostname noise
- `normalizeConnectionHost`: pasted URLs like `https://192.168.0.54:9000/cybersio` become `192.168.0.54` for SSH/Vault (no more `Invalid IP address` on the full URL).
- Vault lookups use IP keys only; one warn per run when Vault is sealed, then Guacamole fallback for static assets.

## 2026-11-28 — assets.create removal sync
- Empty core-key lists were skipped, so removing `tbpam.assets.create` left `CREATE_CONNECTION` on the host. Role save now patches each user with the saved core keys, including an empty list, so the connection grant is removed.

## 2026-11-28 — Role modal crash
- `RoleModal.jsx` called `findPamProduct` without importing it. Both calls now use the already-imported `pamProductUuid`. Webpack rebuilt `RoleModal.jsx`.

## Phase 1 (Linux) — implemented

- **Backend** `src/directAccess/`: config, SSH collector, correlator, alerter, scheduler, isolated Postgres tables.
- **API** `/v1/tbpam/direct-access/*` (findings, targets, config, manual run).
- **Frontend** Admin → Direct Access → Findings / Linux Targets.
- **Enable:** `DIRECT_ACCESS_ENABLED=true` on tbpam-backend; optional `DIRECT_ACCESS_GATEWAY_IPS` (comma-separated Core/jump IPs).

## Fixes (auth.log / root)

- Always read `/var/log/auth.log` (grep sshd) **and** journal; `sudo -n grep` fallback if not readable.
- **Store all** parsed ssh events; mark collector SSH as `collector_self` via `DIRECT_ACCESS_COLLECTOR_SOURCE_IPS`.
- Parse `Connection closed` / `Connection reset` preauth lines as probe/failed events.
- Default lookback `DIRECT_ACCESS_INITIAL_LOOKBACK_DAYS` (default **7**) when checkpoint is null; **Reset log window** clears checkpoint.

## UI

- **Linux Targets**: health, enable/maintenance, reset window.
- **Direct access activity** (events page): per-asset filter, summary, collect one asset or all, suspicious filter.

## How to test

1. SSH asset in Guacamole with `hostname`, `username`, `password` (or Vault linux creds by IP).
2. Restart backend so migrations create tables.
3. Open **Direct Access → Linux Targets** → **Run collector now**.
4. SSH to the VM **without** going through PAM (or fail login) → run collector again → **Findings**.

## Not in this phase

- Windows WinRM
- Break-glass suppressions
- Export PDF

## 2026-10-07 — UX simplification
- Findings: read-only (no Ack/Resolve actions).
- Activity: auto collect-all on page open; **Refresh & collect** (no reset window).
- Linux targets: removed Monitoring toggle + reset; **Check events** opens modal (collect + searchable table).

## 2026-10-07 — Safe / PAM access / Direct access
- Collector logins from the PAM server are **Safe** only when no PAM session matches. A matching session is **PAM access**. Anything else successful is **Direct access**.
- Activity list keeps one row per asset, second, user, source IP, and result.

## 2026-10-07 — one sshd line per login
- Keep only `Accepted|Failed … for … from …` and `Invalid user … from …`.
- Drop echoes: pam session, cron, systemd-logind, disconnect, preauth scanner closes. Same rule on collect and on the activity list.

## 2026-10-07 — testback 17:15 lines dropped
- Collector read the host (`last_error=lines_read_but_none_in_time_window`) then skipped new lines: auth.log clock was shifted 5.5h behind the checkpoint.
- Store the log clock as written (`logWallClockUtcOffsetMinutes: 0`) so `Oct 7 17:15:06` sorts after `16:17:42`.
- Scheduler prefetches ~20s after boot. Full-asset refresh shows a “this takes several minutes” banner.

## 2026-10-07 — asset filter looked empty
- DB check: 5 SSH assets; only **testback** (connection 3) has stored events (1246). Other assets return an empty list until that host is collected.
- Selecting an asset now pulls that host's auth.log, then reloads its events.
- Event list no longer aborts in-flight GETs or serves a stale session cache (that left Refresh stuck).

## 2026-10-07 — ssh-assets storm + collect single-flight
- Asset search: **one** `ssh-assets?limit=300` per session, filter in browser (no `search=` per keystroke).
- Collect: client mutex + server `409` if collect already running; **Collecting logs…** badge; POST supports abort signal.

## 2026-10-07 — Linux activity load / pending fix
- Stale-while-revalidate: session cache + keep table rows while filters refresh; **Updating…** badge.
- Abort in-flight GET on filter change; 45s timeout; asset search lazy on focus.
- Renamed `setInterval` state → `setIntervalDays` (avoid clobbering `window.setInterval`).
- Message search requires 2+ chars (frontend + backend) to avoid slow ILIKE scans.

## 2026-10-07 — Nav: Linux / Windows activity only
- Removed **Linux Targets** UI; nav is **Linux activity** + **Windows activity** (placeholder).
- Linux page: searchable **Asset** filter via `GET /direct-access/ssh-assets` (light query, no collector join).
- Collect logs: one selected asset or all; event list COUNT+SELECT run in parallel.

## 2026-10-07 — Speed + event detail modal
- **Activity**: **Refresh list** (DB only) vs **Collect logs** (SSH pull); View opens modal with full `raw_line` via `GET /direct-access/events/:id`.
- **Linux targets → Check events**: modal loads stored events only; **Collect logs** is explicit.
- **Backend**: slimmer event list SELECT; no scheduler collect on startup; correlate-on-collect max default 12.

## 2026-10-07 — Summary showed counts, tables empty

- Cause: `URLSearchParams({ search: undefined })` → `search=undefined` → SQL `ILIKE '%undefined%'`.
- Fix: `queryString()` in `pam_backend_api.js` for direct-access list URLs; backend ignores bogus search.

## 2026-10-08 — Skip only this collect’s SSH session
- Do not drop every login from the backend IP. During refresh, read `SSH_CLIENT` (ip + client port) and skip only that one `Accepted … port N` line. Other SSH from the same IP is kept.
- Skip/delete SSH whose source is this pull’s `SSH_CLIENT` (e.g. `192.168.0.54` even when `HOST_IP` is the core). Those were showing as Direct access.

## 2026-10-08 — Gateway IP from core URL
- PAM source IPs come from `TBPAM_CORE_URLS` / `TBPAM_BASE_URL` (optional `DIRECT_ACCESS_GATEWAY_IPS`). Collector skip uses `HOST_IP` / `HOST`. No hardcoded `192.168.0.168`.

## 2026-10-08 — PAM from .168 missing
- SSH from the PAM host (`192.168.0.168`) is always PAM access, even if Guacamole history does not overlap (auth.log IST vs history UTC). Previously those rows became `collector_self` and were hidden/deleted.

## 2026-10-08 — Drop collector SSH rows
- Do not store log-pull SSH from collector IPs (e.g. `192.168.0.54`). Keep PAM (`192.168.0.168` + session) and Direct access. Existing `collector_self` rows are deleted on refresh. UI no longer has Safe.

## 2026-10-07 — Refresh crash + 30-day retention
- Linux activity crashed on Refresh (`Download is not defined`), which aborted `POST /direct-access/run` after 1ms. Spinner uses `RefreshCw`.
- Stored events and collector runs older than 30 days (`DIRECT_ACCESS_RETENTION_DAYS`) are deleted on each refresh/collect. Findings follow via ON DELETE CASCADE.

## 2026-10-07 — PAM vs command-line SSH
- A login is PAM access only when sshd source IP is the gateway (default `192.168.0.168`) and a Guacamole session started within the correlation window. Workstation SSH (e.g. `192.168.7.56`) is Direct access even if an old session row is still open.
- Refresh list pulls new logs then reloads. Collect logs button removed. Export downloads the current filter as CSV.

## 2026-10-07 — Cannot GET on port 9006
- UI was hitting the Feb container image (`tbpam-dist` on 9006), which had no `/direct-access/*` routes. Dev server on 4002 already had them.
- Rebuilt webpack `dist/bundle.js` and copied it (plus `lib/`, `data/`, geoip data) into that container; `DIRECT_ACCESS_ENABLED=true`. Old bundle kept as `/app/dist/bundle.js.bak-20261007`.

## 2026-10-07 — API 403 token not found
- `api_new.js`: send `access_token` + `pam_token` as `tbpam_token` / `Guacamole-Token`; resolve `BACKEND_URL` per request (not at module load).

## 2026-10-07 — All-assets list order
- Unfiltered list sorts by real instant: RFC3164 auth.log (e.g. testback) had wall IST stored as UTC so it floated above journal hosts; `sqlEventTimeSortExpr` + unified `event_time_display` for RFC3164.

## 2026-10-07 — task list for frontend and backend
- Wrote `docs/direct-access-linux-windows-tasks.md`: Linux marked done, Windows tasks split for backend (WinRM 4624/4625) and frontend (replace the Windows activity placeholder).

## 2026-10-07 — jyoti-vm journal + IST display
- Collector always merges `journalctl` (ssh/sshd) with auth.log tail; incremental uses checkpoint `since` so new journal lines (e.g. 18:02 IST) are not skipped when auth.log is stale.
- `event_time_display` for ISO journal lines uses `Asia/Kolkata` (not raw UTC in the Time column).

## 2026-10-09 — Vault-backed Linux assets
- `resolveCredentials` now logs which source won: `[DirectAccess] creds host=… source=vault|vault_by_ip|guacamole`.
- Vault key candidates: the `hostname` parameter first (same key `getConnectionVault` writes), then its resolved IPv4. `DIRECT_ACCESS_VAULT_RESOLVE_DNS=false` disables the DNS retry.
- `DIRECT_ACCESS_VAULT_REQUIRED=true` turns a total Vault miss into `credential_unavailable: vault_required_but_unavailable (...)` instead of silently falling back to the last synced Guacamole password. The attempt detail lands in `direct_access_collector_targets.last_error`.
- Windows shares the same resolver, so the behaviour applies to WinRM collects too; only the DNS-candidate retry and the env switches are new.
