# Task 3 Report — Scanner Malware Policy and CAPE Configuration

Status: DONE

## Files

- `Backend/tbpam-backend/src/config/db.js`
  - Added `scanner_configurations.malware_action` and its allowed-value constraint.
  - Added idempotent CAPE/review columns and indexes for `file_scan_events`.
- `Backend/tbpam-backend/src/services/scannerService.js`
  - Added malware-action validation, serialization, persistence, and snapshots.
  - Enforced `block` for antimalware and allowed `block|review` for sandbox.
  - Added scanner-type-specific default scan paths while preserving stored paths on unrelated updates.
  - Corrected endpoint health checks to retain the requested scanner type.
- `Backend/tbpam-backend/__tests__/services/scannerPolicy.test.js`
  - Added focused scanner policy, path-default, update-preservation, and health-routing coverage.
- `Frontend/tb-pam-ui/src/components/ScannerIntegration/scannerConstants.js`
  - Added malware-action options, labels, and default form value.
- `Frontend/tb-pam-ui/src/components/ScannerIntegration/AddScannerModal.jsx`
  - Added sandbox-only On Malware selection, load/submit behavior, antimalware reset, and current sandbox copy.
- `Frontend/tb-pam-ui/src/components/ScannerIntegration/ScannerCard.jsx`
  - Added meaningful On Malware display.
- `Frontend/tb-pam-ui/src/components/ScannerIntegration/ScannerHeaderCells.jsx`
  - Added the On Malware table column.

## RED / GREEN

- RED: `npm test -- __tests__/services/scannerPolicy.test.js`
  - Failed 6 of 7 tests before implementation.
  - Missing/invalid malware policies returned 500 instead of 400; `malwareAction` and the sandbox default path were absent from results/SQL.
- Additional RED: type-change assertion failed because an existing sandbox `review` policy would have been persisted when switching to antimalware.
- Initial GREEN: `npm test -- __tests__/services/scannerPolicy.test.js`
  - 8 of 8 tests passed.

## Syntax and Lint

- `node --check src/config/db.js && node --check src/services/scannerService.js && node --check __tests__/services/scannerPolicy.test.js`
  - Passed.
- Focused frontend ESLint over all four changed scanner UI files
  - Passed with zero errors.
- IDE diagnostics over all changed implementation and test files
  - No errors.

## Concerns

- The SQL migrations were not applied to a live PostgreSQL instance in this task; JavaScript syntax and migration definitions were inspected, but runtime database execution remains deployment verification.
- Jest still prints the repository's existing experimental VM Modules and forced-exit notices.
- Frontend ESLint passes but prints the existing `MODULE_TYPELESS_PACKAGE_JSON` warning for `eslint.config.js`.
- CAPE workflow and review APIs were intentionally not implemented.

## Task 3 Review Fix — Scanner Type Transitions

- Root cause:
  - `updateScanner` preserved `existing.scan_path` whenever `payload.scanPath` was omitted, including scanner-type changes.
  - `endpointConfigChanged` compared endpoint and paths but not `scanner_type`, allowing stale health state when only the type changed.
- RED: `npm test -- __tests__/services/scannerPolicy.test.js`
  - Exit code 1.
  - 3 tests failed and 7 passed (10 total).
  - Sandbox to antimalware persisted `/custom/submit` instead of `/scan`.
  - Antimalware to sandbox persisted `/custom/scan` instead of `/apiv2/tasks/create/file/`.
  - An explicit same-path type change ran zero sandbox health checks instead of one.
- Minimal fix:
  - Omitted `scanPath` now uses the new type's default only when `scannerType` changes.
  - Omitted `scanPath` still preserves the existing path when `scannerType` is unchanged.
  - Scanner type is now included in endpoint/config change detection.
- GREEN: `npm test -- __tests__/services/scannerPolicy.test.js`
  - Exit code 0.
  - 10 of 10 tests passed.
- Final verification:
  - `npm test -- __tests__/services/scannerPolicy.test.js && node --check src/services/scannerService.js && node --check __tests__/services/scannerPolicy.test.js`
  - Exit code 0; 10 of 10 tests passed and both syntax checks passed.
  - IDE diagnostics reported no errors in the changed service, test, or report.
