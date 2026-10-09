# Direct Access — tasks for backend and frontend

Hand this as-is. Linux is already built. Windows is the same product on RDP, and it is not built yet.

## Shared rule (both OS)

A login is one of four outcomes. Same labels on Linux and Windows.

- **PAM access** — source IP is the PAM / Guacamole host (`DIRECT_ACCESS_GATEWAY_IPS`, default `192.168.0.168`) **and** a Guacamole session for that asset started inside the correlation window (default 300s).
- **Safe** — source IP is the collector host (`DIRECT_ACCESS_COLLECTOR_SOURCE_IPS`). The pull itself must not look like a bypass.
- **Direct access** — successful login from any other IP, including a workstation SSH/RDP while an old Guacamole row is still open.
- **Failed** — failed authentication that is not noise during a matching PAM session.

Do not invent a fifth outcome. Console / local logon with no source IP is still Direct access, stored with reason `console_or_local_session`.

---

## Linux — backend (done)

Owner: backend. Do not rebuild this. Use it as the Windows template.

1. Scheduler collects SSH assets from `guacamole_connection` where protocol is `ssh` or `telnet` and hostname is set. Creds come from the connection or Vault.
2. Each collect SSHs the host and reads `/var/log/auth.log` or `/var/log/secure` (sudo -n if needed) **and** `journalctl` for `sshd` / `ssh`.
3. Keep only one line per login: `Accepted … for … from …`, `Failed … for … from …`, `Invalid user … from …`. Drop pam, cron, systemd-logind, disconnect, and preauth scanner closes.
4. Store every kept line in `direct_access_login_events`. Checkpoint + overlap so the next run does not skip or duplicate. Store the log clock as written (`logWallClockUtcOffsetMinutes: 0`). Display time in `Asia/Kolkata`.
5. Correlate on collect (cap `DIRECT_ACCESS_CORRELATE_ON_COLLECT_MAX`). Match Guacamole history by connection id and time window. Classify with `classifyLogin`.
6. Direct-access and failed logins insert a finding and fire notification event `direct_access_detected`.
7. One collect at a time. A second collect returns **409**.
8. APIs already live under `/v1/tbpam/direct-access/`:
   - `GET /summary`, `GET /config`
   - `GET /ssh-assets` (light list, no collector join)
   - `GET /events`, `GET /events/:id`
   - `POST /run`, `POST /targets/:connectionId/collect`
   - `POST /events/reprocess-correlation`
   - `GET /findings`, `PATCH /findings/:id` (API only; UI does not use ack/resolve)
9. Enable with `DIRECT_ACCESS_ENABLED=true`.

## Linux — frontend (done)

Owner: frontend. Page: Admin → Direct Access → **Linux activity** (`/pam/direct-access/linux`).

1. Table columns: time, outcome, asset, OS user, source IP, auth result, message. View opens a modal with the full raw line (`GET /events/:id`).
2. Filters: asset (one `ssh-assets` load per session, filter in the browser), log message (2+ characters), outcome (All / PAM access / Direct access / Safe), interval (7 days / 30 days).
3. Picking an asset collects that host, then reloads its rows. **Refresh list** collects the selected asset, or every Linux asset if none is selected, then reloads. Show “Fetching…” and leave stored rows on screen.
4. Abort in-flight list requests on filter change. Keep previous rows while the next page loads (**Updating…**).
5. **Export** downloads the current filter as CSV (`linux_activity`), max 2000 rows.
6. Empty copy: no events yet, refresh pulls auth logs from the host.
7. Old routes `/pam/direct-access/events` and `/targets` redirect to Linux activity.

## Linux — leftover (only if asked)

- Findings page exists in code and is read-only. It is **not** in the nav. Do not add Ack / Resolve.
- UI outcome filter has no **Failed**. Add it only if product wants failed rows on the same table (`outcome=suspicious`).
- Break-glass suppressions and PDF export are out of this phase.

---

## Windows — backend (to build)

Mirror Linux. Do not start a second module. Same tables, same outcomes, `source_os = windows`.

1. List Windows assets the same way as SSH: Guacamole connections with protocol `rdp` and a hostname. New `GET /v1/tbpam/direct-access/rdp-assets` (same shape as `ssh-assets`: `connection_id`, name, hostname, username). Do not join collector state into this list.
2. Collect over WinRM (existing Ansible WinRM helper: ntlm, port 5985 unless the connection says otherwise). Creds from the RDP connection or Vault, same resolver pattern as Linux.
3. Pull Security log, not the whole event log. Keep only:
   - **4624** successful logon
   - **4625** failed logon
4. Keep logon types that are a person on the box: **10** RemoteInteractive (RDP), **3** Network, **2** Interactive (console). Drop service and batch noise (types 4 and 5) and machine accounts (`*$`).
5. Map each event into the same row Linux uses: time, hostname, username (`DOMAIN\user`), source IP (`IpAddress`; `-` means no IP), auth result (`accepted` / `failed`), message, raw XML or JSON on the detail row.
6. Checkpoint per connection, same overlap and lookback as Linux. One Windows collect at a time; second call returns **409**. Timeout the WinRM call so one dead host cannot stall the scheduler.
7. Run the **existing** correlator. Do not fork the rules.
   - PAM access = source IP is the gateway **and** a Guacamole **RDP** session for that connection started inside the window.
   - Safe = source IP is a collector IP (the WinRM pull).
   - Direct access = 4624 from any other IP, or 4624 with no source IP (console).
   - Failed = 4625 that is not during a matching PAM session.
8. Findings and the `direct_access_detected` notification use the same insert path. Reason text should say RDP / Windows logon, not SSH.
9. APIs, same query params as Linux events (`page`, `limit`, `outcome`, `interval`, `search`, `connectionId`):
   - `GET /direct-access/windows/events`
   - `GET /direct-access/windows/events/:id`
   - `POST /direct-access/windows/targets/:connectionId/collect`
   - `POST /direct-access/windows/run` (all enabled RDP assets)
10. Reuse `GET /direct-access/events` with `sourceOs=windows` if a second route is wasteful. Pick one and document it; frontend must not guess.
11. Tests: parser fixture for 4624 type 10, 4625, type 5 dropped, machine account dropped, and `classifyLogin` still returns direct access for a workstation IP while a PAM session is open.

## Windows — frontend (to build)

Owner: frontend. Page already routed: Admin → Direct Access → **Windows activity** (`/pam/direct-access/windows`). It is a “Not configured yet” placeholder. Replace that. Copy Linux activity; do not redesign it.

1. Same header, filters, table, pagination, detail modal, and export as Linux activity.
2. Asset filter calls `rdp-assets` once per session and filters in the browser. Label the control **Asset**.
3. Outcome labels stay **PAM access**, **Direct access**, **Safe**. Add **Failed** only if Linux gets it too.
4. Interval: 7 days and 30 days. Message search sends nothing under 2 characters.
5. Selecting an asset calls collect for that connection, then reloads. **Refresh list** collects the selected asset, or all Windows assets, then reloads.
6. While collecting, keep the last rows visible. Banner: one asset finishes within about a minute; all assets can take several minutes.
7. If collect returns **409**, show that a collect is already running. Do not fire a second POST.
8. **Export** CSV filename `windows_activity`, same columns as Linux, current filter only.
9. Empty state: “No stored events for this asset yet. Refresh list pulls Security logons from the host.”
10. Detail modal shows time, outcome, asset, user, source IP, logon type, event id (4624 / 4625), and the raw event. No Ack / Resolve buttons.
11. Admin role only, same permission as Linux (`ADMINISTER`).

---

## Done when

- Linux activity still lists SSH logins and labels gateway+session as PAM access and any other success as Direct access.
- Windows activity lists 4624/4625 for RDP assets with the same four outcomes.
- An RDP session opened in PAM from the gateway IP shows **PAM access**. An mstsc from a workstation IP shows **Direct access**.
- The WinRM pull itself shows **Safe**, not Direct access.
- Refresh on either page does not blank the table, and a second collect gets 409 instead of a double pull.

---

## Implementation — one login, one entry

One login writes a cluster of lines. Linux emits `Accepted password for root from 192.168.7.41 port
50514 ssh2` **and** `pam_unix(sshd:session): session opened for user root(uid=0) by (uid=0)`; Windows
emits 4624 **and** 4626/4648/ticket events. Only the first of each is the login.

- Linux rsyslog ingest drops the PAM echo (`hostAuthNormalizer`). Re-enable with
  `HOST_AUTH_INCLUDE_SESSION_ECHOES=true`.
- The SSH pull collector already kept only `Accepted/Failed/Invalid user` (`isSshLoginSignal`).
- The WinRM pull keeps only 4624 / 4625 (`WINDOWS_LOGON_EVENT_IDS`) and emits the same canonical
  message shape, so the existing fingerprint, `DISTINCT ON` dedupe and PAM correlation all apply
  unchanged. Windows rows are excluded from `SSH_LOGIN_SIGNAL_SQL` by `LOGIN_SIGNAL_SQL`.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST_AUTH_INCLUDE_SESSION_ECHOES` | `false` | Keep the PAM `session opened` echo (duplicate per login) |
| `DIRECT_ACCESS_WINDOWS_ENABLED` | `false` | Pull Windows Security logs over WinRM |
| `DIRECT_ACCESS_WINRM_PORT` | `5985` | WinRM port |
| `DIRECT_ACCESS_WINRM_SCHEME` | `http` | `http` (5985) or `https` (5986) |
| `DIRECT_ACCESS_WINRM_TRANSPORT` | `ntlm` | `ntlm`, `kerberos`, `basic`, `certificate` |
| `DIRECT_ACCESS_WINRM_CERT_VALIDATION` | `false` | Validate the TLS certificate |
| `DIRECT_ACCESS_WINRM_TIMEOUT_SEC` | `60` | Per-target WinRM timeout |
| `DIRECT_ACCESS_VAULT_RESOLVE_DNS` | `true` | Retry the Vault lookup with a DNS `hostname`'s resolved IPv4 |
| `DIRECT_ACCESS_VAULT_REQUIRED` | `false` | Fail instead of falling back to the Guacamole password when Vault misses |

Targets are Guacamole connections with protocol `rdp`; an optional `winrm_port` connection
parameter overrides the port. Credentials resolve exactly like Linux (Vault, then Guacamole
parameters).
