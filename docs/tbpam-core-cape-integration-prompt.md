# tbpam-core / Guacamole — file-scan contract (copy everything below)

PAM already routes scanners and applies policy. Core only sends the file once, then obeys three fields. If transfers are still wrong, core is using `infected` / `scanResult` / `malwareAction` / file extension instead of `terminal` + `allowed` + `scanStatus`.

---

## What core does vs what PAM does

| Owner | Responsibility |
|---|---|
| **PAM** | Choose antimalware vs sandbox vs skip. Call ClamAV / CAPE. Apply **On Malware** and **On Scan Failure**. Persist the event. Serve status until terminal. |
| **Guacamole** | Buffer the file. `POST` scan. If `terminal: false`, hold + poll. If `terminal: true` and `allowed: true`, transfer. If `terminal: true` and `allowed: false`, delete. PATCH outcome. Never call CAPE. Never pick a scanner by extension. |

If **neither** scanner is configured, PAM returns allow + skip. Core must transfer. Do not fail closed.

If **only antimalware** is configured: PAM scans with it (all names). Policy comes from that scanner’s **On Malware**. Uncovered types that are clean are allowed (no sandbox to fall through to).

If **antimalware + sandbox**: PAM still scans with antimalware first. If the file is **clean** and the extension is **not** in the AV list, PAM submits to sandbox. Core still only sees one scan POST, then maybe poll. Covered AV extensions: `.txt .gz .bz2 .xz .tar .zip .7z .cpio .uue`. Core must not re-implement this list.

If **only sandbox**: PAM sandboxes files whose extension is **not** in the AV list. Covered AV extensions with no AV scanner are skipped/allowed.

---

## APIs (only these three). Header on all: `X-API-Key`

Base: `{tbpam-backend-url}` e.g. `https://<pam-host>:4002`

### 1. Scan (every SFTP upload/download)

```
POST {tbpam-backend-url}/v1/tbpam/scanners/scan
Content-Type: application/octet-stream
Body: raw file bytes
```

Headers (send all you have):

- `X-File-Name`
- `X-Username`
- `X-Session-Id`  (Guacamole session id — used as hold-dir folder)
- `X-Transfer-Id` (unique per transfer)
- `X-Transfer-Direction`: `upload` or `download`
- `X-Source-Path`
- `X-Destination-Path`
- `X-Connection-Id`
- `X-Connection-Name`
- `X-Asset-Hostname`
- `X-Asset-Ip`
- `X-File-Content-Type` when known

### 2. Status poll (only while `terminal` is false)

```
GET {tbpam-backend-url}/v1/tbpam/file-scan-events/{eventId}/status
```

Poll every `data.pollAfterSeconds` (default 5). Stop when `data.terminal === true`. Never call CAPE.

### 3. Outcome (after you transfer or throw the file away)

```
PATCH {tbpam-backend-url}/v1/tbpam/file-scan-events/{eventId}/outcome
Content-Type: application/json
```

```json
{ "status": "completed" }
{ "status": "failed", "errorMessage": "SFTP write failed" }
{ "status": "expired" }
```

`expired` = session died, restart, TTL, user cancelled, you deleted a hold without transferring. Idempotent. If PAM is down, still delete local bytes.

**Session close is mandatory on this API.** If the user disconnects, PAM must receive `expired` for every held `eventId`. PAM then sets `scanStatus: "expired"` so admins cannot approve a file you already deleted. Status GET after that:

```json
{
  "data": {
    "eventId": 12,
    "terminal": true,
    "allowed": false,
    "scanStatus": "expired",
    "userMessage": "Session closed. This file is no longer available for review."
  }
}
```

No new endpoint. Same PATCH. If you skip this call, File Review still shows a Review button for a file that no longer exists on disk.

No other PAM APIs. No webhook. No CAPE URL.

---

## The only decision algorithm (use this, nothing else)

Read JSON `data` from scan POST and from every status GET.

```
if data.terminal == false:
    keep the original bytes
    do not transfer, do not delete
    poll GET .../file-scan-events/{data.eventId}/status
    interval = data.pollAfterSeconds or 5

if data.terminal == true AND data.allowed == true:
    transfer now (from the held file if you held it)
    then PATCH outcome completed or failed
    delete local hold

if data.terminal == true AND data.allowed == false:
    do not transfer
    show data.userMessage
    delete local hold
    PATCH outcome expired (or skip if you never held)
```

HTTP cheat sheet:

| HTTP | Typical meaning |
|---|---|
| 200 + `terminal true` + `allowed true` | Transfer immediately |
| 202 + `terminal false` | Hold and poll (`sandbox_queued` or `pending_review`) |
| 200/4xx/5xx + `terminal true` + `allowed false` | Block and delete |

If HTTP is 202 **or** `terminal` is false, it is a hold even if `allowed` is false.

**Ignore these fields for go/no-go:** `infected`, `scanResult`, `actionTaken`, `malwareAction`, `failureAction`, `reason`, `threat`. They are audit. `infected: true` + `allowed: true` means “malware, but policy says transfer anyway” — **you must transfer**.

---

## `malwareAction` (PAM scanner config — core does not read this)

PAM already applied it before answering you. Listed so you can understand logs, not to branch on them.

| Value | UI label | When malware / sandbox threat is found, PAM returns |
|---|---|---|
| `block` | Block transfer | `terminal: true`, `allowed: false`, `scanStatus: "blocked"` |
| `allow` | Allow transfer anyway | `terminal: true`, `allowed: true`, `scanStatus: "allowed"` |
| `review` | Hold for admin review | HTTP 202, `terminal: false`, `allowed: false`, `scanStatus: "pending_review"`, then poll until `approved` or `rejected` |

Separate field, **not** for malware: `failureAction` = `block` \| `escalate` \| `allow` — only when the scanner is down. Same JSON shape as above (`blocked` / `pending_review` / `allowed`). Core still only uses terminal/allowed/scanStatus.

---

## `scanStatus` (machine state — use with `terminal` + `allowed`)

### Keep file, keep polling (`terminal: false`)

| scanStatus | Meaning | Core UI |
|---|---|---|
| `sandbox_queued` | PAM submitted to CAPE | “Sandbox analysis in progress…” |
| `sandbox_running` | CAPE still working | same |
| `pending_review` | Admin must approve | “Waiting for administrator approval” |

### Transfer (`terminal: true`, `allowed: true`)

| scanStatus | Meaning |
|---|---|
| `allowed` | Clean, skip, or “transfer anyway” |
| `approved` | Admin approved a held file |

### Do not transfer (`terminal: true`, `allowed: false`)

| scanStatus | Meaning |
|---|---|
| `blocked` | Policy deny (malware or scanner-down block) |
| `rejected` | Admin rejected |
| `expired` | Session/TTL cancelled the hold |
| `scan_error` | Error and policy was block (`allowed` false). If `allowed` is true, treat as allow. |

You may also see `bypassed` in older rows; treat like `allowed` if `allowed` is true.

---

## Example bodies you will actually get

### A. No scanner configured — transfer

HTTP 200

```json
{
  "data": {
    "eventId": 1,
    "terminal": true,
    "allowed": true,
    "scanStatus": "allowed",
    "actionTaken": "skipped",
    "userMessage": "No malware scanner is configured. Transfer allowed without scanning."
  }
}
```

### B. Antimalware only, file clean — transfer

HTTP 200, `scanStatus: "allowed"`, `allowed: true`

### C. Antimalware only, malware, On Malware = **allow** — transfer anyway

HTTP 200

```json
{
  "data": {
    "eventId": 10,
    "terminal": true,
    "allowed": true,
    "scanStatus": "allowed",
    "malwareAction": "allow",
    "infected": true,
    "scanResult": "malicious",
    "userMessage": "Malware detected: EICAR. Transfer allowed by administrator policy."
  }
}
```

If you block this, you are using `infected` instead of `allowed`. That is the current bug.

### D. Antimalware only, malware, On Malware = **block**

HTTP 200

```json
{
  "data": {
    "eventId": 11,
    "terminal": true,
    "allowed": false,
    "scanStatus": "blocked",
    "infected": true,
    "userMessage": "Malware detected: EICAR. Transfer blocked."
  }
}
```

### E. Antimalware only, malware, On Malware = **review** — hold

HTTP **202**

```json
{
  "data": {
    "eventId": 12,
    "terminal": false,
    "allowed": false,
    "scanStatus": "pending_review",
    "pollAfterSeconds": 5,
    "malwareAction": "review",
    "userMessage": "Malware detected: EICAR. Waiting for administrator approval before transfer."
  }
}
```

Hold bytes at `{tbpam-scan-hold-dir}/{sessionId}/{eventId}`. Poll status.

Admin approves — status GET:

```json
{
  "data": {
    "eventId": 12,
    "terminal": true,
    "allowed": true,
    "scanStatus": "approved",
    "userMessage": "Administrator approved the file. Transfer will continue."
  }
}
```

Transfer from the hold file. Do not ask the user to resend.

Admin rejects — status GET: `terminal: true`, `allowed: false`, `scanStatus: "rejected"`. Delete.

### F. Sandbox path (PAM chose it; you did not) — hold then poll

HTTP **202**

```json
{
  "data": {
    "eventId": 20,
    "terminal": false,
    "allowed": false,
    "scanStatus": "sandbox_queued",
    "pollAfterSeconds": 5,
    "userMessage": "File held while sandbox analysis is in progress."
  }
}
```

Status while running: `sandbox_running`, still `terminal: false`.

Then PAM applies **sandbox On Malware** on the **same eventId**:

- allow → `terminal: true`, `allowed: true`, `scanStatus: "allowed"`
- review → `terminal: false`, `scanStatus: "pending_review"` (keep polling)
- block → `terminal: true`, `allowed: false`, `scanStatus: "blocked"`

### G. File too large

HTTP 413, `terminal: true`, `allowed: false`, `scanStatus: "blocked"`. Do not hold.

---

## Hold directory

Property:

```
tbpam-backend-url: https://<pam-host>:4002
tbpam-backend-api-key: <existing X-API-Key>
tbpam-scan-hold-dir: /var/lib/guacamole/scan-hold
```

Path: `{tbpam-scan-hold-dir}/{sessionId}/{eventId}`  
Mode 0700 / 0600. Write `.part`, fsync, rename. Never put the user filename in the path.

Delete hold + PATCH `expired` on: disconnect, tunnel close, browser refresh that kills the transfer, poll abort, reject/block, successful transfer (after `completed`), failed transfer (after `failed`), Guacamole shutdown. On process start: `rm -rf {holdDir}/*` then accept connections.

---

## Tests core must pass (this is the 10% problem)

1. Antimalware only + On Malware **allow** + EICAR → POST returns `allowed: true` → **file arrives on the server**.
2. Antimalware only + On Malware **block** + EICAR → file does not transfer.
3. Antimalware only + On Malware **review** + EICAR → HTTP 202, hold, poll, admin approve → file transfers from hold.
4. No scanners → file transfers.
5. Antimalware + sandbox, `report.pdf` clean → 202 `sandbox_queued`, poll until allowed or blocked per sandbox policy.
6. `notes.txt` with both scanners → antimalware only; no CAPE from core.
7. Disconnect during `pending_review` → hold deleted, outcome `expired`.

If (1) fails, print the scan JSON. If `allowed` is true and the file is still deleted, the bug is in core. If `allowed` is false and `malwareAction` is `block`, the PAM scanner On Malware was not saved as allow.

---

## Do not

- Call ClamAV or CAPE
- Branch on file extension
- Branch on `infected` or `scanResult`
- Treat HTTP 202 or `terminal: false` as a block
- Invent extra Guacamole properties for CAPE
- Expect a push/webhook from PAM
