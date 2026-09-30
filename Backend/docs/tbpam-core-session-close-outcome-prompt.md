# tbpam-core — session close, logout, and outcome PATCH (standalone prompt)

Copy this into the **tbpam-core** repo (Guacamole + `sftp-scan-gate`). PAM backend is assumed deployed at `{tbpam-backend-url}` (e.g. `https://<host>:4002`) with a valid `X-API-Key`.

**Problem this fixes:** After PAM user **logout** or **tunnel close**, File Activity Log still shows **Held** / **Pending review** because core stopped polling but **never PATCHed PAM**. Admins think the file is still waiting; it is not.

**Do not confuse with:** `TBPAM_SCAN_HOLD_TTL` (24h disk orphan cleanup). That is **not** PAM’s admin review window. PAM review TTL is `FILE_SCAN_REVIEW_TTL_HOURS` on tbpam-backend.

---

## Golden rules

| User action | Core must PATCH PAM | `errorMessage` (if any) | PAM / UI expectation |
|-------------|----------------------|---------------------------|----------------------|
| **Cancel transfer** (Guacamole button) | `failed` | **`Cancelled by user`** (exact phrase, case-insensitive OK on PAM) | **Cancelled by user** — not “Session closed” |
| **Logout / disconnect / close tab / tunnel end** | `expired` | Optional: `Session closed. This file is no longer available for review.` | **Session closed** / **Expired** — not **Held**, not “Cancelled by user” |
| **Transfer finished OK** | `completed` | — | Completed |
| **SFTP write failed after allow** | `failed` | Real error text (not “Cancelled by user”) | Failed |
| **24h+ orphaned hold on disk** (sweeper) | `expired` | — | Expired |

Never use `failed` + “Cancelled by user” for logout. Never leave holds **without** an outcome PATCH when the session is gone (except completed transfers already PATCHed `completed`).

---

## Outcome API (mandatory)

```http
PATCH {tbpam-backend-url}/v1/tbpam/file-scan-events/{eventId}/outcome
Content-Type: application/json
X-API-Key: <key>
```

```json
{ "status": "completed" }
{ "status": "failed", "errorMessage": "Cancelled by user" }
{ "status": "failed", "errorMessage": "<real transfer error>" }
{ "status": "expired", "errorMessage": "Session closed. This file is no longer available for review." }
```

- Retry PATCH on failure (at least 2–3 attempts). Log `Scan outcome PATCH OK` vs `httpStatus=500`.
- PAM **must return 200** on `failed` after bind fix; if you still see SQL errors on `$2`, upgrade tbpam-backend — do not work around with wrong status codes.
- `expired` is **idempotent** (safe to send twice).

---

## Session close / logout (required behavior)

### When it runs

1. **Browser:** `DELETE /api/session/tunnels/{tunnelUuid}/scan-hold` (session cleanup from `cleanupScanHoldSession` in `sftp-scan-gate.js`).
2. **Tunnel disconnect:** `StreamInterceptingTunnel` / tunnel teardown → `SftpScanGate.onSessionClosed(sessionId)`.
3. **`applicationState === 'sessionEnded'`** or client **DISCONNECTED** → call `tunnelService.cleanupScanHoldSession(tunnel)` (same DELETE as above).

### What `onSessionClosed` / `detachSession` must do

For **every** non-`COMPLETED` hold for that `sessionId` (registry **and** on-disk hold dir):

1. Cancel PAM status poll for that `eventId`.
2. Delete local hold bytes.
3. Remove registry entry.
4. **`PATCH outcome` `expired`** with session-closed message (see table above).

**Do not** only detach in-memory state and leave PAM in `pending_review` — that is the bug.

**Do not** call `DELETE .../scan-hold/{eventId}` (user cancel endpoint) on logout — that PATCHes `failed` + **Cancelled by user**.

### Constants (suggested)

```java
public static final String CANCELLED_BY_USER_MESSAGE = "Cancelled by user";
public static final String SESSION_CLOSED_MESSAGE =
    "Session closed. This file is no longer available for review.";
```

- User cancel: `cancelHoldByUser` → `failed` + `CANCELLED_BY_USER_MESSAGE`.
- Session close: `discardHold(..., "expired", SESSION_CLOSED_MESSAGE)`.

---

## User cancel (unchanged contract)

- `DELETE /api/session/tunnels/{tunnel}/scan-hold/{eventId}` → `cancelHoldByUser`.
- Local hold delete is best-effort; **PAM PATCH is mandatory**.
- Frontend `sftpScanCancelHold` must **not** run on logout; only on explicit Cancel.

---

## Startup / redeploy (do not expire all PAM rows)

On JVM start:

- Clear **in-memory** hold registry only.
- Run disk **TTL sweeper** for holds **older than** `TBPAM_SCAN_HOLD_TTL` (e.g. 24h).
- **Do not** PATCH `expired` for every hold just because the WAR restarted (that was old bad behavior).

Session close PATCH is per **live disconnect**, not startup purge.

---

## Frontend (`sftp-scan-gate.js`) checklist

- [ ] `cleanupScanHoldSession(tunnel)` → `DELETE .../scan-hold` (session), **not** per-event cancel DELETE.
- [ ] `beforeunload`, `sessionEnded`, tunnel **DISCONNECTED** → `cleanupScanHoldSession`.
- [ ] Poll cancel on disconnect is OK; must still trigger server session cleanup so PAM gets `expired`.
- [ ] Explicit Cancel → `cancelUrl` DELETE per `eventId` only.

---

## Verification

### A. Logout while file is Held / sandbox polling / pending review

1. Upload file → PAM returns `terminal: false`, `eventId` set.
2. Log out or close Guacamole session (do **not** press Cancel).
3. Core log: `Scan hold session closed` / `Scan outcome PATCH OK` with `expired`.
4. PAM: `GET .../file-scan-events/{id}/status` → `terminal: true`, `scanStatus: "expired"`, `transferStatus: "expired"`.
5. File Activity: **not** Held; **Session closed** / Expired (not Cancelled by user).

### B. Cancel transfer

1. Press **Cancel transfer**.
2. PATCH `failed` + `Cancelled by user` → 200.
3. File Activity: **Cancelled by user**.

### C. Quick SQL on PAM (optional)

```sql
SELECT id, file_name, scan_status, transfer_status, decision_reason, user_message
FROM file_scan_events WHERE id = <eventId>;
```

After logout: `decision_reason = expired`, not `cancelled_by_user`.

---

## Reference implementation (tb-PAM tree)

If merging from upstream tb-PAM, align with:

- `sftp-scan-gate/.../SftpScanHoldService.java` — `detachSession` expires all session holds via `discardHold(..., "expired", SESSION_CLOSED_MESSAGE)`.
- `sftp-scan-gate/.../SftpScanConfig.java` — message constants.
- `sftp-scan-gate/.../SftpScanGate.java` — `onSessionClosed`.
- `sftp-scan-gate/frontend-patches/sftp-scan-gate.js` — `cleanupScanHoldSession`.

Full scan/poll algorithm: see `docs/tbpam-core-cape-integration-prompt.md` in tb-PAM (PAM repo).

---

## SSL / `pamPatched=false`

If PATCH never reaches PAM (SSL trust, wrong URL, 401), fix connectivity first. UI will stay wrong until PATCH returns **200**. That is not fixed by changing cancel vs expired logic alone.
