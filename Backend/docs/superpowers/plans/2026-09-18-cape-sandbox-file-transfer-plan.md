# CAPE Sandbox File Transfer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add asynchronous CAPE analysis, configurable malware review, durable polling state, admin decisions, and complete held-file lifecycle guidance to the existing SFTP scan system.

**Architecture:** The PAM backend runs antimalware first, routes uncovered formats to CAPE, persists the CAPE task on the existing scan event, and resumes polling after restart. tbpam-core buffers pending files and polls only PAM; the admin UI changes review state in PAM, which core observes and applies.

**Tech Stack:** Node.js ESM and native fetch/FormData, Express, PostgreSQL, Jest, React, existing shared API/Table components.

## Global Constraints

- Do not add a dependency.
- CAPE readiness is `data.status === "reported"`; ignore `guest.status` for report readiness.
- Never store the full CAPE report or file bytes in PostgreSQL.
- Preserve audit rows after session expiration; remove expired rows only from the active review queue.
- This workspace is not a Git repository, so commit steps cannot run.

---

### Task 1: CAPE report contract

**Files:**
- Create: `Backend/tbpam-backend/src/helpers/capeSandboxClient.js`
- Create: `Backend/tbpam-backend/__tests__/services/capeSandboxClient.test.js`

**Interfaces:**
- Produces `getCapeTaskStatus(payload): string | null`.
- Produces `verdictFromCapeReport(report): { action, scanResult, score, threat, reason, signals, file, duration, platform }`.
- Produces `submitCapeFile(buffer, filename, config): Promise<{ taskId, statusCode }>`.
- Produces `getCapeTask(taskId, config)` and `getCapeReport(taskId, config)`.

- [ ] **Step 1: Write failing status and verdict tests**

```js
expect(getCapeTaskStatus({ data: { status: 'reported', guest: { status: 'stopping' } } }))
  .toBe('reported');
expect(verdictFromCapeReport({
  info: { duration: 30, machine: { platform: 'linux' } },
  target: { file: {
    yara: [{ name: 'contains_base64' }, { name: 'real_hit' }],
    cape_yara: [{ name: 'cape_hit' }],
  } },
  signatures: [{ name: 'network_cnc', severity: 2 }],
  statistics: { signatures: [{ name: 'timing_only' }] },
}).signals).toEqual({
  capeYara: ['cape_hit'],
  yara: ['real_hit'],
  signatures: ['network_cnc'],
});
```

- [ ] **Step 2: Run focused tests and confirm missing-module failure**

Run: `cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/capeSandboxClient.test.js`

Expected: FAIL because `capeSandboxClient.js` does not exist.

- [ ] **Step 3: Implement pure parsing and bounded compact output**

Use unique signal names, exclude the approved noisy-YARA set, ignore `statistics.signatures`, cap each stored signal list at 50 names, and return suspicious when analysis duration is absent or timeout is true.

- [ ] **Step 4: Add failing network-envelope tests**

Stub `global.fetch` and assert submission reads `data.task_ids[0]`, task polling reads `data.status`, report failures include HTTP status, and request timeout uses the configured seconds.

- [ ] **Step 5: Implement native CAPE HTTP calls**

Build URLs from the configured scanner base URL and CAPE paths, use `FormData` with a `Blob`, submit `platform=linux` and `tags=linux`, parse JSON defensively, and attach HTTP status to thrown errors.

- [ ] **Step 6: Run the focused test**

Expected: PASS with no open handles.

---

### Task 2: Scanner routing contract

**Files:**
- Create: `Backend/tbpam-backend/src/helpers/fileScanRouting.js`
- Create: `Backend/tbpam-backend/__tests__/services/fileScanRouting.test.js`

**Interfaces:**
- Produces `isAntimalwareCovered(fileName): boolean`.
- Produces `selectScanRoute({ fileName, hasAntimalware, hasSandbox }): 'antimalware' | 'sandbox' | 'bypass'`.

- [ ] **Step 1: Write the routing matrix test**

```js
test.each([
  ['file.zip', true, true, 'antimalware'],
  ['file.pdf', true, true, 'antimalware'],
  ['file.pdf', false, true, 'sandbox'],
  ['file.txt', false, true, 'bypass'],
  ['file.pdf', true, false, 'antimalware'],
  ['file.pdf', false, false, 'bypass'],
])('%s with AV=%s sandbox=%s starts at %s', (fileName, hasAntimalware, hasSandbox, route) => {
  expect(selectScanRoute({ fileName, hasAntimalware, hasSandbox })).toBe(route);
});
```

The service performs CAPE fallback only after antimalware returns clean and `isAntimalwareCovered(fileName)` is false.

- [ ] **Step 2: Run and verify the expected missing-module failure**

- [ ] **Step 3: Implement the covered extension set**

Use `.txt`, `.gz`, `.bz2`, `.xz`, `.tar`, `.zip`, `.7z`, `.cpio`, and `.uue`; normalize case and safely handle missing names.

- [ ] **Step 4: Run and verify PASS**

---

### Task 3: Durable schema and scanner malware policy

**Files:**
- Modify: `Backend/tbpam-backend/src/config/db.js`
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/scannerConstants.js`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/AddScannerModal.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/ScannerCard.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/ScannerHeaderCells.jsx`

**Interfaces:**
- Scanner API adds `malwareAction: 'block' | 'review'`.
- Scan events add durable CAPE and review fields.

- [ ] **Step 1: Add a failing scanner-policy helper test**

Assert sandbox accepts only `block` or `review`, defaults to `block`, and antimalware remains `block`.

- [ ] **Step 2: Add idempotent migrations**

Add scanner column `malware_action VARCHAR(16) NOT NULL DEFAULT 'block'`. Add event columns:

```sql
scan_status VARCHAR(32) NOT NULL DEFAULT 'allowed',
sandbox_task_id BIGINT,
sandbox_status VARCHAR(32),
sandbox_score INTEGER,
sandbox_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
reviewed_by VARCHAR(255),
review_comment TEXT,
review_decided_at TIMESTAMPTZ,
expires_at TIMESTAMPTZ,
cancelled_at TIMESTAMPTZ
```

Add indexes on `(scan_status, updated_at)` and `sandbox_task_id`.

- [ ] **Step 3: Extend scanner CRUD**

Validate, persist, and format `malwareAction`; include it in policy snapshots.

- [ ] **Step 4: Add sandbox-only UI control**

Show `On Malware` only when scanner type is sandbox, with Block and Hold for admin review options. Display the value on scanner cards/table without changing the existing failure policy.

- [ ] **Step 5: Run focused backend test and frontend lint**

Run: `cd /Documents/tb-PAM/Frontend/tb-pam-ui && npm run lint -- src/components/ScannerIntegration`

---

### Task 4: Asynchronous CAPE submission

**Files:**
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`
- Create: `Backend/tbpam-backend/__tests__/services/sandboxScanWorkflow.test.js`

**Interfaces:**
- Existing `scanFileBuffer()` returns HTTP 202 with `terminal: false` for a CAPE task.
- Immediate decisions include `terminal: true` and `scanStatus`.

- [ ] **Step 1: Write failing service tests**

Cover:

```text
neither scanner -> allowed/skipped/no_scanner_configured
AV-only covered clean -> allowed
AV-only uncovered clean -> allowed/skipped/sandbox_not_configured
sandbox-only uncovered -> 202/sandbox_queued
sandbox-only covered -> allowed/skipped/antimalware_not_configured
AV malicious -> terminal policy decision
AV clean uncovered + sandbox -> 202/sandbox_queued
```

Mock only database and external HTTP boundaries.

- [ ] **Step 2: Run and verify failures describe old no-scanner blocking behavior**

- [ ] **Step 3: Resolve scanners by type and implement routing**

Always run active antimalware first when present. After a clean result, submit uncovered files to active CAPE. Persist task ID, status, expiry deadline, compact scanner snapshots, and return `pollAfterSeconds: 5`.

- [ ] **Step 4: Apply submission failure policy**

Use the sandbox scanner's `failureAction`. `allow` is terminal skipped, `block` is terminal blocked, and `escalate` becomes pending review.

- [ ] **Step 5: Run focused tests and verify PASS**

---

### Task 5: Restart-safe CAPE worker

**Files:**
- Create: `Backend/tbpam-backend/src/services/sandboxScanScheduler.js`
- Modify: `Backend/tbpam-backend/src/routes/index.route.js`
- Modify: `Backend/tbpam-backend/__tests__/services/sandboxScanWorkflow.test.js`

**Interfaces:**
- Produces `processSandboxScanBatch(): Promise<void>`.
- Produces `startSandboxScanScheduler(): void`.

- [ ] **Step 1: Write failing transition tests**

Assert queued/running tasks:

```text
pending/processing/running -> sandbox_running
reported + clean -> allowed
reported + suspicious -> pending_review
reported + malicious + block -> blocked
reported + malicious + review -> pending_review
failed_* or timeout -> scanner failure policy
expired review -> expired
```

- [ ] **Step 2: Run and verify missing scheduler failure**

- [ ] **Step 3: Implement one guarded scheduler**

Every five seconds, claim due non-terminal rows, call CAPE task status, fetch exactly one report after `reported`, compute the compact verdict, and atomically update the event. Prevent overlapping batches inside this single backend process.

- [ ] **Step 4: Make restart recovery database-driven**

Start the scheduler with existing application schedulers. Its first pass must process already persisted queued/running events; no in-memory task map is allowed.

- [ ] **Step 5: Run focused tests and verify PASS**

---

### Task 6: Core status, review, and expiration APIs

**Files:**
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`
- Modify: `Backend/tbpam-backend/src/controllers/scannerController.js`
- Modify: `Backend/tbpam-backend/src/routes/index.route.js`
- Modify: `Backend/tbpam-backend/__tests__/services/sandboxScanWorkflow.test.js`

**Interfaces:**
- `GET /v1/tbpam/file-scan-events/:id/status` uses API-key auth.
- `PATCH /v1/tbpam/file-scan-events/:id/review` uses PAM session auth.
- Existing outcome endpoint accepts `expired`.

- [ ] **Step 1: Write failing legal-transition tests**

Approve/reject only pending review; capture `req.pam_current_user.username`; return 409 for repeated/stale decisions; make repeated `expired` outcome idempotent.

- [ ] **Step 2: Implement compact status response**

Return `eventId`, `terminal`, `scanStatus`, `allowed`, `pollAfterSeconds`, `actionTaken`, `scanResult`, `userMessage`, and expiry. Do not return CAPE report JSON.

- [ ] **Step 3: Implement review transition**

Approval sets `scan_status=approved`, `action_taken=allowed`, transfer remains not started. Rejection sets `scan_status=rejected`, `action_taken=blocked`.

- [ ] **Step 4: Extend outcome normalization**

Accept `expired`; set `scan_status=expired`, `transfer_status=expired`, `cancelled_at`, and completion timestamp without deleting the row.

- [ ] **Step 5: Add API-key routes before global session authentication**

Keep status/outcome service-to-service routes before `router.use(authenticate)`. Keep review with the authenticated admin routes.

- [ ] **Step 6: Run focused tests and verify PASS**

---

### Task 7: Admin activity and review UI

**Files:**
- Modify: `Frontend/tb-pam-ui/src/constants/pam_backend_api.js`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/FileActivityLog.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/FileActivityLogHeaderCells.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/fileActivityLogConstants.js`
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`

**Interfaces:**
- `FILE_SCAN_EVENT_REVIEW(id)` points at the review endpoint.
- Activity rows include CAPE status/score and review metadata.

- [ ] **Step 1: Extend backend row formatting and filters**

Return scan status, sandbox task/status/score/summary, reviewer/comment/time, and expiry. Pending-review stats must count only active `pending_review`, not expired rows.

- [ ] **Step 2: Add Approve/Reject controls**

Only pending rows display controls. Use `patchApiData`, confirm rejection/approval, disable both controls while saving, show toast, and refresh rows/stats after success.

- [ ] **Step 3: Render asynchronous states**

Show Sandbox queued/running, Pending review, Approved, Rejected, and Expired distinctly. Add CAPE score without rendering raw signals in the table.

- [ ] **Step 4: Run frontend lint and production build**

Run:

```bash
cd /Documents/tb-PAM/Frontend/tb-pam-ui
npm run lint
npm run build:vite
```

Expected: no newly introduced errors; document unrelated pre-existing failures separately.

---

### Task 8: Full verification and tbpam-core handoff

**Files:**
- Create: `docs/tbpam-core-cape-integration-prompt.md`

**Interfaces:**
- Produces a self-contained implementation prompt for the separate Guacamole codebase.

- [ ] **Step 1: Run all backend tests**

Run: `cd /Documents/tb-PAM/Backend/tbpam-backend && npm test`

- [ ] **Step 2: Run backend syntax checks**

Run `node --check` on every changed backend JavaScript file.

- [ ] **Step 3: Write the tbpam-core prompt**

Include exact APIs, headers, response states, spool path, safe atomic writes, permissions, top-right UI notifications, five-second PAM polling, automatic approved transfer, outcome callback, disconnect cleanup, graceful shutdown hook, startup purge, periodic TTL purge, and Docker volume/tmpfs configuration.

- [ ] **Step 4: Include required Guacamole checks**

Require tests proving no held file remains after success, failure, block, reject, disconnect, refresh, polling interruption, graceful shutdown, unclean restart/startup purge, or TTL expiry.

- [ ] **Step 5: Review diagnostics**

Run changed-file lints and ensure API names in the prompt exactly match implemented routes.
