# File Scan Activity Design

## Goal

Record every tbpam-core SFTP scan decision with enough context for audit and operations, fix server-side pagination, and use unambiguous direction/action semantics.

## Direction

- Upload from the user's device to the managed asset: `inbound`
- Download from the managed asset to the user's device: `outbound`
- Missing/invalid direction: `unknown` in the API/UI, never inferred as outbound

tbpam-core sends `X-Transfer-Direction: upload|download`.

## Result, decision, and outcome

These are separate concepts:

- `scan_result`: what the scanner reported (`clean`, `malicious`, `scan_error`, and future inspection states)
- `action_taken`: PAM's decision (`allowed`, `blocked`, `pending_approval`, `skipped`)
- `transfer_status`: what actually happened after the decision (`not_started`, `in_progress`, `completed`, `failed`)

Decision rules:

- Clean: `allowed`
- Malware: `blocked`
- Too large or no scanner: `blocked`
- Scanner error + block policy: `blocked`
- Scanner error + allow policy: `skipped`
- Scanner error + review policy: `pending_approval`; transfer remains blocked

`quarantined` is not emitted until encrypted quarantine storage exists. Calling a file quarantined when only its transfer was blocked is inaccurate.

## Logged metadata

Store filename, size, SHA-256 computed by PAM, content type, user, session/tunnel ID, connection ID/name, asset hostname/IP, source/destination path, direction, scanner snapshot, scan result, threat, reason, action, user message, policy snapshot, sanitized scanner response/error, scan duration, scanner HTTP status where available, and timestamps.

Do not store file bytes, API keys, credentials, or arbitrary request headers.

## APIs

- Existing `POST /v1/tbpam/scanners/scan` accepts metadata headers and returns `eventId`.
- New API-key-protected `PATCH /v1/tbpam/file-scan-events/:id/outcome` accepts the actual transfer outcome from tbpam-core.
- Existing JWT-protected list and stats APIs return audit rows/cards.

## Pagination

Frontend page state remains zero-based. Backend API remains one-based. The shared table's number, string, `{selected}`, `{page}`, and `{currentPage}` callback forms are normalized. API pagination returns `page`, `limit`, `total`, and `totalPages`.

## UI

Cards show Blocked, Pending Review, and Allowed. The table shows unknown direction correctly and includes threat/reason plus actual transfer status. Filters remain server-side.

## Validation

Backend tests cover direction normalization, pagination normalization, and decision labels. Frontend build/lint validates table integration.
