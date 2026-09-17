# File Scan Activity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make SFTP scan logs complete, semantically accurate, and correctly paginated.

**Architecture:** Keep the existing scan endpoint as the decision point and persist one event per request. Return its event ID so tbpam-core can report the actual transfer completion through a small outcome endpoint.

**Tech Stack:** Node.js ESM, Express, PostgreSQL, React, shared Table component.

## Global Constraints

- Upload is inbound to the managed asset; download is outbound.
- Malware is blocked, not called quarantined without quarantine storage.
- PAM computes SHA-256 and applies policy; tbpam-core supplies transfer metadata and final outcome.

---

### Task 1: Pure audit contract helpers

**Files:**
- Create: `Backend/tbpam-backend/src/helpers/fileScanEvent.js`
- Test: `Backend/tbpam-backend/__tests__/services/fileScanEvent.test.js`

**Interfaces:**
- Produces `normalizeTransferDirection(value)`, `parsePagination(query)`, and `sanitizeScanMetadata(input)`.

- [ ] Write tests for upload/download/unknown direction and one-based pagination.
- [ ] Run the focused test and verify failure before the helper exists.
- [ ] Implement the minimal helper.
- [ ] Run the focused test and verify pass.

### Task 2: Persist every scan decision

**Files:**
- Modify: `Backend/tbpam-backend/src/config/db.js`
- Modify: `Backend/tbpam-backend/src/controllers/scannerController.js`
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`
- Test: `Backend/tbpam-backend/__tests__/services/fileScanEvent.test.js`

**Interfaces:**
- Scan response adds `data.eventId`.
- Metadata headers map to bounded database fields.

- [ ] Add failing assertions for metadata normalization and action semantics.
- [ ] Add idempotent schema migrations for audit metadata and transfer status.
- [ ] Compute SHA-256, record scan duration, and insert events for clean, malicious, too-large, no-scanner, and scanner-error decisions.
- [ ] Ensure malicious action is `blocked`.
- [ ] Run focused tests.

### Task 3: Record actual transfer outcome

**Files:**
- Modify: `Backend/tbpam-backend/index.js`
- Modify: `Backend/tbpam-backend/src/controllers/scannerController.js`
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`

**Interfaces:**
- Produces `PATCH /v1/tbpam/file-scan-events/:id/outcome` with `{status, errorMessage}`.

- [ ] Add service/controller test for valid and invalid outcome states.
- [ ] Add API-key-protected endpoint.
- [ ] Update only the identified event and completion timestamp.
- [ ] Run focused tests.

### Task 4: Fix list pagination and activity UI

**Files:**
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/FileActivityLog.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/FileActivityLogHeaderCells.jsx`
- Modify: `Frontend/tb-pam-ui/src/components/ScannerIntegration/fileActivityLogConstants.js`
- Modify: `Backend/tbpam-backend/src/services/scannerService.js`

**Interfaces:**
- List API pagination includes `totalPages`.
- UI callback accepts number/string and object page shapes.

- [ ] Normalize all shared Table callback forms.
- [ ] Render null direction as Unknown.
- [ ] Replace inaccurate quarantine card with Blocked.
- [ ] Show threat/reason and actual transfer status.
- [ ] Run frontend lint/build and backend focused tests.

### Task 5: End-to-end verification

**Files:**
- No new files.

- [ ] Restart backend so migrations/routes load.
- [ ] Scan a clean payload and an EICAR payload.
- [ ] Verify both events appear with correct actions.
- [ ] Verify page 2 uses the expected SQL offset.
- [ ] Run changed-file diagnostics and report any environment blockers.
