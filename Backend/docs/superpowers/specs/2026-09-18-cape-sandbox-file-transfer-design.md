# CAPE Sandbox File Transfer Design

## Goal

Extend the existing antimalware SFTP scan API with asynchronous CAPE analysis, configurable malware review, durable status, and session-bound held-file cleanup. tbpam-core remains responsible only for buffering and transferring files; the PAM backend owns scanner selection, CAPE communication, verdict computation, policy, and audit state.

## Scanner Routing

The PAM backend always returns the final routing decision. tbpam-core must not choose a scanner from file extensions.

1. Reject an empty request or a file larger than the applicable scanner limit.
2. If antimalware is active, scan the file first, regardless of extension. A malicious or encrypted-archive result is terminal.
3. Treat `.txt`, `.gz`, `.bz2`, `.xz`, `.tar`, `.zip`, `.7z`, `.cpio`, and `.uue` as antimalware-covered formats for routing after a clean antimalware result.
4. Unknown extensions, uncovered extensions, and content-type/extension mismatches require CAPE when an active sandbox scanner exists.
5. If the required scanner is not configured, allow the transfer with action `skipped` and an explicit audited reason.
6. If neither scanner is configured, preserve normal SFTP behavior by allowing and auditing `no_scanner_configured`.

The extension list is a routing hint, not a malware verdict. Running antimalware first reduces extension-spoofing risk. A future libmagic integration may replace the content-type heuristic without changing the API.

## CAPE Integration

The PAM backend submits multipart form data to:

- `POST /apiv2/tasks/create/file/`
- `GET /apiv2/tasks/view/{taskId}/`
- `GET /apiv2/tasks/get/report/{taskId}/`

The submission response must contain `data.task_ids[0]`. Readiness comes from `data.status === "reported"`. `data.guest.status === "stopping"` is VM state and must never trigger report retrieval.

Submission is synchronous only until CAPE returns a task ID. PAM then responds to tbpam-core with HTTP 202 and persists the task. A backend scheduler resumes queued/running tasks after process restarts, polls CAPE every five seconds, and stops at the scanner's configured scan timeout.

Only one report request is made after `reported`. Store a compact summary, task ID, score, selected signal names, hashes, duration, and error information. Do not duplicate the full CAPE report in PostgreSQL; CAPE remains the full-report source.

## Verdict and Policy

CAPE report parsing uses only actual detection fields such as top-level `signatures`, `target.file.yara`, `target.file.cape_yara`, CAPE detections, and native malware score when present. `statistics.signatures` contains execution timings and is excluded.

The initial compatible score remains:

- CAPE YARA: 5 per unique non-noisy hit
- Community YARA: 2 per unique non-noisy hit
- Behavioral signature: its severity when available, otherwise 1
- Score 8 or greater: malicious
- Score 4 through 7: suspicious
- Score below 4: clean
- Timed-out, incomplete, malformed, or platform-incompatible analysis: scan error

Signal names are deduplicated and bounded before persistence. Thresholds remain backend constants until clean and malicious production reports are available for calibration.

Scanner policy has two independent settings:

- `failureAction`: `block`, `escalate`, or `allow` for scanner failures/timeouts.
- `malwareAction`: `block` or `review` for a malicious sandbox verdict.

Suspicious sandbox verdicts always require review. Clean verdicts allow transfer.

## State Model

`scan_status` values:

- `bypassed`
- `sandbox_queued`
- `sandbox_running`
- `pending_review`
- `allowed`
- `blocked`
- `approved`
- `rejected`
- `expired`
- `scan_error`

Queued/running/review states are non-terminal. Allowed, blocked, approved, rejected, expired, and scan error after policy application are terminal.

`scan_result`, `action_taken`, and `transfer_status` remain separate:

- Scanner fact: clean, malicious, suspicious, scan error.
- PAM action: allowed, blocked, pending approval, skipped.
- Guacamole outcome: not started, in progress, completed, failed, or expired.

While CAPE is queued or running, `action_taken` remains null because no policy
decision exists yet. Guacamole uses `scan_status` to display sandbox progress.

## APIs

### Submit

Keep `POST /v1/tbpam/scanners/scan` with the current raw-byte and metadata-header contract.

Immediate terminal decisions return HTTP 200/4xx/5xx as today. CAPE submission returns HTTP 202:

```json
{
  "status": 202,
  "success": true,
  "data": {
    "eventId": 123,
    "allowed": false,
    "terminal": false,
    "scanStatus": "sandbox_queued",
    "pollAfterSeconds": 5,
    "userMessage": "File is being analyzed in the sandbox."
  }
}
```

### Core status polling

`GET /v1/tbpam/file-scan-events/:id/status` is API-key protected. It returns only the compact state required by tbpam-core:

```json
{
  "status": 200,
  "success": true,
  "data": {
    "eventId": 123,
    "terminal": false,
    "scanStatus": "pending_review",
    "allowed": false,
    "pollAfterSeconds": 5,
    "userMessage": "Administrator approval is required."
  }
}
```

### Administrator review

`PATCH /v1/tbpam/file-scan-events/:id/review` is session-token protected and accepts:

```json
{
  "decision": "approve",
  "comment": "Approved for business use"
}
```

Only `pending_review` may transition to approved or rejected. Record administrator identity, comment, and time. Repeated or stale decisions return conflict.

### Core cancellation and transfer outcome

Extend `PATCH /v1/tbpam/file-scan-events/:id/outcome` to accept `completed`, `failed`, or `expired`. `expired` removes the item from pending review while preserving its audit record. Calls are idempotent and scoped to the event/session identifiers supplied by core.

## tbpam-core Held Files

For each non-terminal CAPE result, core writes the original bytes to:

`/var/lib/guacamole/scan-hold/<session-id>/<event-id>`

Requirements:

- The directory is owned by the Guacamole service account and mode `0700`.
- Names are server-generated IDs, never user-controlled paths.
- Write to a temporary name, fsync, then atomically rename.
- Maintain original filename/path only as metadata.
- Enforce the same maximum size before writing.
- Never transfer from memory after the request completes; transfer from the held file after approval.

Core displays a top-right notification while sandbox analysis or admin review is active and polls only the PAM status endpoint. On `allowed` or `approved`, it resumes the original transfer automatically, reports completed/failed, and deletes the held file in a `finally` path. On blocked/rejected/error, it notifies the user and deletes the file.

No inbound callback from PAM to Guacamole is required.

## Cleanup and Session Lifecycle

Held-file deletion is mandatory on every terminal or abandoned path:

- User disconnect
- Tunnel/session close
- Browser refresh that destroys the transfer context
- Connection failure
- Polling cancellation/interruption
- Admin reject
- Scan block/error
- Successful or failed transfer
- Guacamole graceful shutdown

Core sends outcome `expired` before or immediately after local deletion when possible. If PAM is unreachable, local deletion still takes priority.

Startup cleanup recursively deletes every existing entry under `scan-hold` before accepting sessions. A periodic cleanup removes files older than the configured hold TTL and reports `expired` when the event ID can be recovered. The hold directory should use a dedicated Docker volume or tmpfs; startup cleanup is required even when the volume survives container replacement.

PAM also expires stale queued/running/review rows by deadline, ensuring they disappear from the active review queue even when core cannot report closure. Expiration never deletes the audit record.

## UI

Scanner configuration exposes `On Malware: Block transfer | Hold for admin review` for sandbox scanners while retaining `On Scan Failure`.

The activity table shows scanner type, sandbox state, CAPE score, pending/approved/rejected/expired status, and transfer outcome. Pending-review rows expose Approve and Reject actions. Lists and cards refresh after decisions.

## Verification

- Unit-test CAPE response parsing, status extraction, noisy-signal filtering, scoring, and report compaction.
- Unit-test covered/uncovered routing and every scanner-availability combination.
- Unit-test legal and illegal state transitions, duplicate reviews, timeout, and expiration.
- Integration-test submit → queued → reported → allow/block/review.
- Verify backend restart resumes persisted CAPE tasks.
- In tbpam-core, test disconnect/restart/TTL cleanup and successful approval auto-transfer.
- Confirm no held file remains after every terminal path.
