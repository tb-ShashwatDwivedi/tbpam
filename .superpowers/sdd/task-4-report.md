# Task 4 — Asynchronous CAPE submission

## RED

- Added `sandboxScanWorkflow.test.js` before changing production code.
- Focused RED run: 13 failed, 1 passed.
- Failures showed the old antimalware-only resolution and `503/no_scanner` blocking behavior instead of the required scanner matrix and asynchronous CAPE responses.

## GREEN

- Added type-aware active scanner resolution while retaining antimalware as the default type.
- Added AV-first routing, uncovered-file CAPE fallback, sandbox-only routing, and audited bypass decisions.
- Added raw-buffer and scanner-specific size checks before AV/CAPE submission.
- Added durable queued CAPE event fields, compact submission response storage, expiry, HTTP 202 response, and five-second polling guidance.
- Added sandbox submission failure handling for allow, block, and escalate without changing AV failure policy.
- Focused GREEN run: 14/14 tests passed.

## Checks

- Required focused/regression command: 5 suites passed, 77/77 tests passed.
- `node --check src/services/scannerService.js`: passed.
- `node --check __tests__/services/sandboxScanWorkflow.test.js`: passed.
- Changed-file IDE diagnostics: no linter errors.

## Concerns

- No live PostgreSQL or CAPE integration was run; external and database boundaries are mocked as required by the task.
- Jest prints its existing experimental VM modules and force-exit/open-handle warnings despite all requested suites passing.

## Review findings follow-up

### RED

- Added assertions that a valid queued HTTP 202 response has `success: true` while remaining `allowed: false` and `terminal: false`.
- Replaced the weak queued-event value assertion with exact SQL parameter mapping checks for `action_taken = NULL`, `scan_status = 'sandbox_queued'`, sandbox task/status, scanner ID, result, and expiry.
- Focused RED result: 1 failed, 13 passed. The failure was the expected `success` mismatch (`false` received, `true` expected).

### GREEN

- Decoupled API operation success from transfer allowance through an explicit response-builder input.
- Queued CAPE submissions now return `success: true` and persist/return `actionTaken: null`; terminal decisions and failure policies are unchanged.
- Focused GREEN result: 14/14 tests passed.

### Checks

- Listed focused/regression suites: 5 suites passed, 77/77 tests passed.
- `node --check src/services/scannerService.js`: passed.
- `node --check __tests__/services/sandboxScanWorkflow.test.js`: passed.
- Changed-file IDE diagnostics: no linter errors.

### Concerns

- No new concerns. The existing Jest experimental VM modules and force-exit/open-handle warnings remain.
