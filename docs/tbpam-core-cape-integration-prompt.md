# tbpam-core / Guacamole — CAPE sandbox file-transfer prompt

Copy everything below this line into the tbpam-core (Guacamole) coding session.

---

## Goal

Extend the existing PAM antimalware SFTP intercept so Guacamole can hold a file, poll PAM for an asynchronous sandbox/review decision, auto-resume the original transfer, and **always delete held bytes** when the session dies, Guacamole restarts, or the file is not approved.

PAM owns scanner selection, CAPE, scoring, and policy. **tbpam-core must never call CAPE and must never parse the CAPE report.**

## Properties (docker / guacamole.properties)

Add only the PAM **base URL** (and reuse the existing API key). Do not add CAPE URLs, scan paths, or timeouts in Guacamole.

```
tbpam-backend-url: https://<pam-host>:4002
tbpam-backend-api-key: <same X-API-Key as other core→PAM calls>
tbpam-scan-hold-dir: /var/lib/guacamole/scan-hold
```

Compose: keep `network_mode: host`. Mount a dedicated volume or tmpfs on `/var/lib/guacamole/scan-hold`. Startup cleanup is still required even if the volume survives container replace.

## Existing scan call (keep)

`POST {tbpam-backend-url}/v1/tbpam/scanners/scan`

- Header `X-API-Key`
- Raw file bytes as body
- Required metadata headers:
  - `X-File-Name`
  - `X-Username`
  - `X-Session-Id` (Guacamole tunnel/session id used for hold-dir grouping)
  - `X-Transfer-Id` (unique per transfer)
  - `X-Transfer-Direction`: `upload` or `download`
  - `X-Source-Path`, `X-Destination-Path`
  - `X-Connection-Id`, `X-Connection-Name`
  - `X-Asset-Hostname`, `X-Asset-Ip`
  - `X-File-Content-Type` when known

## How to read the scan response

Always parse JSON `data`:

| Field | Meaning |
|---|---|
| `data.eventId` | PAM event id. Required for poll/outcome. |
| `data.terminal` | `true` = finished. `false` = hold file and poll. |
| `data.allowed` | If terminal and true → transfer now. If terminal and false → block and delete. |
| `data.scanStatus` | Machine state (see below). |
| `data.userMessage` | Show this exact string in the Guacamole file-transfer UI. |
| `data.pollAfterSeconds` | Present when not terminal. Default **5**. |

**`allowed: false` is not a block unless `terminal` is true.** If you still delete the file when Hold for review is set, you are treating a hold as a deny. That is a core bug.

HTTP **202** + `terminal: false` is the hold path for **both** antimalware review and sandbox. Keep the bytes, poll status. Do not transfer. Do not delete.

Antimalware Hold for admin review (malware found):

```json
{
  "data": {
    "eventId": 123,
    "terminal": false,
    "allowed": false,
    "scanStatus": "pending_review",
    "pollAfterSeconds": 5,
    "userMessage": "Malware detected. Waiting for administrator approval before transfer."
  }
}
```

Sandbox queued (PAM already chose CAPE; you do not):

```json
{
  "data": {
    "eventId": 456,
    "terminal": false,
    "allowed": false,
    "scanStatus": "sandbox_queued",
    "pollAfterSeconds": 5,
    "userMessage": "File held while sandbox analysis is in progress."
  }
}
```

HTTP 200 + `terminal: true` + `allowed: true` = transfer now (clean, skip, or Transfer anyway).

HTTP 200/4xx + `terminal: true` + `allowed: false` = block now. Show `userMessage`. Delete buffer.

If **neither** scanner is configured, PAM **allows** and audits skip. Do not fail closed.

Do **not** pick antimalware vs sandbox from file extension. Do **not** call ClamAV or CAPE. One scan POST; PAM routes: covered extension → antimalware; otherwise sandbox if configured.

## Status poll (core → PAM only)

`GET {tbpam-backend-url}/v1/tbpam/file-scan-events/{eventId}/status`

Header `X-API-Key`.

Compact body only:

```json
{
  "data": {
    "eventId": 123,
    "terminal": false,
    "scanStatus": "pending_review",
    "allowed": false,
    "pollAfterSeconds": 5,
    "userMessage": "Sandbox analysis requires administrator approval before transfer."
  }
}
```

Poll every `pollAfterSeconds` (5s). Never poll CAPE `tasks/view` or `get/report`.

### `scanStatus` handling

Non-terminal (keep held file, keep polling, keep top-right icon):

- `sandbox_queued`
- `sandbox_running`
- `pending_review`

Terminal + transfer immediately from the held file:

- `allowed`
- `approved`

Terminal + delete held file, do not transfer, show `userMessage`:

- `blocked`
- `rejected`
- `expired`
- `scan_error` (only if `allowed` is false; if `allowed` is true, treat as allow/skip)

After a terminal decision, stop polling.

## Held file storage

For every non-terminal scan result, write original bytes to:

```
{tbpam-scan-hold-dir}/{sessionId}/{eventId}
```

Rules:

- `sessionId` and `eventId` are server-generated ids. Never interpolate user filenames into the path.
- Directory mode `0700`, files `0600`, owner = Guacamole service user.
- Write `{eventId}.part`, `fsync`, then atomic rename to `{eventId}`.
- Keep original filename / source / destination / direction only as in-memory metadata (or a sibling `{eventId}.meta` json with those strings — no extra copies of file bytes).
- Enforce the same max size already used before calling scan. Do not hold a file PAM already rejected as `too_large`.
- After request completion, transfer **only from the held file**, never from a stale in-memory buffer.

## Top-right UI

While `scanStatus` is `sandbox_queued` or `sandbox_running`:

- Icon + text: “Sandbox analysis in progress…”
- Include filename and `userMessage`

While `pending_review`:

- Icon + text: “Waiting for administrator approval”
- Include filename

On `approved` / `allowed`:

- Notify “File approved. Transfer continuing.”
- Start the original SFTP upload/download from the held file automatically. Do not ask the user to resend.

On `blocked` / `rejected` / `expired` / denied error:

- Notify with `userMessage`
- Delete the held file

If several files are in flight, show a count on the icon (`2 files being analyzed`).

## Outcome callback (always, including cleanup)

`PATCH {tbpam-backend-url}/v1/tbpam/file-scan-events/{eventId}/outcome`

Header `X-API-Key`. JSON:

```json
{ "status": "completed" }
{ "status": "failed", "errorMessage": "SFTP write failed" }
{ "status": "expired" }
```

- `completed` / `failed` after you actually try the transfer
- `expired` when the held file is discarded without transfer (session gone, restart, reject already handled as blocked — still fine to send `expired` on local delete of a non-transferred hold)

Idempotent. If PAM is down, **still delete local files**. Log the failed callback; do not keep the bytes “until PAM answers”.

## Session / process cleanup — mandatory

Held files must not survive the session that created them if they were not approved **and transferred**.

Delete `{holdDir}/{sessionId}/` (recursive) and call outcome `expired` for each known `eventId` in these cases:

1. User disconnect
2. Tunnel / connection close
3. Browser refresh that destroys the transfer context
4. Connection failure / exception
5. Polling cancelled or interrupted
6. Admin reject / PAM `blocked` / `rejected` / `expired`
7. Successful transfer (delete after completed callback)
8. Failed transfer (delete after failed callback)
9. Guacamole graceful shutdown (iterate every session dir)
10. JVM/container kill is covered by **startup purge** below

If session close happens while status is still `sandbox_queued` / `sandbox_running` / `pending_review` / `approved` but transfer has not finished: delete bytes, send `expired`. The user must resubmit in a new session. Do not keep a review after the session is gone.

## Startup purge and TTL

On Guacamole start, **before accepting connections**:

```
rm -rf {tbpam-scan-hold-dir}/*
```

If you can recover `eventId`s from leftover `.meta` files, PATCH `expired` for each, then delete. If you cannot, still delete the bytes.

Periodic sweeper (every 60s): delete any hold file older than the scan timeout you already use for the POST (or 15 minutes, whichever is larger) and PATCH `expired`.

## Docker

```
volumes:
  - guacamole_scan_hold:/var/lib/guacamole/scan-hold
```

or tmpfs. Do not share this directory with recordings.

## Tests Guacamole must add

Prove **no held file remains** after each of:

- immediate allow
- immediate block
- sandbox allow (202 → poll allowed → auto transfer)
- sandbox block
- pending_review → approved → auto transfer
- pending_review → rejected
- disconnect / session close while queued or pending_review
- browser refresh destroying transfer context
- polling interruption
- graceful shutdown
- unclean restart + startup purge
- TTL sweeper expiry

Also prove:

- CAPE is never called from core
- poll uses only `/file-scan-events/{id}/status`
- `guest.status=stopping` is irrelevant (you never see CAPE payloads)
- approved transfer uses the held file path, not a re-download from the browser

## Do not

- Port the Python CAPE client into Java
- Parse CAPE JSON
- Invent a PAM→Guacamole push/webhook
- Keep unapproved files after session close “in case the admin approves later”
- Use user-controlled filenames as hold paths
