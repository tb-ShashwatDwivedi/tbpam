# Task 2 Report: Scanner routing contract

## Files changed

| File | Action |
|------|--------|
| `Backend/tbpam-backend/src/helpers/fileScanRouting.js` | Created |
| `Backend/tbpam-backend/__tests__/services/fileScanRouting.test.js` | Created |

## RED (tests before implementation)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/fileScanRouting.test.js
```

**Result:** FAIL — `Cannot find module '../../src/helpers/fileScanRouting.js' from '__tests__/services/fileScanRouting.test.js'`

## GREEN (after implementation)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/fileScanRouting.test.js
```

**Result:** PASS — 22 tests, 0 failures

## Syntax check

**Command:**
```bash
node --check /Documents/tb-PAM/Backend/tbpam-backend/src/helpers/fileScanRouting.js
```

**Result:** exit 0 (no errors)

## Self-review

### Spec compliance

- Exports: `isAntimalwareCovered(fileName): boolean`, `selectScanRoute({ fileName, hasAntimalware, hasSandbox }): 'antimalware' | 'sandbox' | 'bypass'`
- Covered extensions (case-insensitive): `.txt`, `.gz`, `.bz2`, `.xz`, `.tar`, `.zip`, `.7z`, `.cpio`, `.uue`
- Safe handling for missing (`null`/`undefined`/empty), path-like (`/var/...`, `C:\...`), and extensionless names
- AV active → always `antimalware` (initial route; CAPE fallback deferred to service layer)
- No AV + uncovered + sandbox → `sandbox`
- No AV + covered + sandbox → `bypass` (required AV scanner absent per policy)
- No AV + no sandbox → `bypass`
- Routing matrix from plan plus uppercase and missing-filename cases covered in tests
- No service changes; no new dependencies

### Concerns

1. **Extension-only routing hint** — design spec notes future libmagic may replace extension heuristic; this helper is intentionally extension-based for Task 2.
2. **Double extensions** — `file.tar.gz` resolves to `.gz` (covered); compound archive names with non-covered final suffix (e.g. `.7z.part`) route to sandbox when only sandbox is configured.
