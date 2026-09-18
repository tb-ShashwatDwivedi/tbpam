# Task 1 Report: CAPE report contract

## Files changed

| File | Action |
|------|--------|
| `Backend/tbpam-backend/src/helpers/capeSandboxClient.js` | Created |
| `Backend/tbpam-backend/__tests__/services/capeSandboxClient.test.js` | Created |

## RED (tests before implementation)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/capeSandboxClient.test.js
```

**Result:** FAIL — `Cannot find module '../../src/helpers/capeSandboxClient.js'`

## GREEN (after implementation)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/capeSandboxClient.test.js
```

**Result:** PASS — 15 tests, 0 failures

## Syntax check

**Command:**
```bash
node --check /Documents/tb-PAM/Backend/tbpam-backend/src/helpers/capeSandboxClient.js
```

**Result:** exit 0 (no errors)

## Self-review

### Spec compliance

- Exports: `getCapeTaskStatus`, `verdictFromCapeReport`, `submitCapeFile`, `getCapeTask`, `getCapeReport`
- Status reads `payload.data.status` only; `guest.status='stopping'` never treated as report-ready
- Verdict uses top-level `signatures`, `target.file.yara`, `target.file.cape_yara`; ignores `statistics.signatures`
- Noisy YARA names filtered; names deduplicated; each signal list capped at 50
- Scoring: CAPE YARA 5, community YARA 2, behavioral severity (min 1); thresholds 8/4 applied
- Missing duration or `info.timeout` → `review`/`suspicious` with score preserved
- Compact camelCase output keys per spec
- Native fetch/FormData/Blob; configurable timeouts; HTTP errors attach `statusCode`
- Reuses `parseServerEndpoint` from `antimalwareScannerClient.js`

### Concerns

1. **`healthPath` unused** — config shape includes it for scanner parity, but Task 1 has no health probe; deferred to later tasks.
2. **Task view/report paths are fixed defaults** — only `scanPath` is configurable for submission; view/report paths use CAPE defaults with `{id}` substitution. Sufficient for current plan; extend if multi-version CAPE deployments need overrides.
3. **Score vs stored signals** — score counts all unique detections; persisted signal lists are capped at 50, so very noisy reports may show score > implied by visible signal names.

---

## Review fixes (Task 1 Important findings)

### Fix 1: Filter noisy YARA before capping persisted lists

**Problem:** `filterYaraNames` capped at 50 unique names first, then removed noisy entries — noisy hits could displace real signal names from the persisted list.

**Change:** Drop noisy entries before `uniqueBoundedNames`; scoring unchanged (still counts all valid deduplicated detections via `scoreYara`).

### Fix 2: Preserve `statusCode` on non-2xx with non-JSON body

**Problem:** `parseJsonResponse` threw `Invalid JSON` before HTTP status was checked, so non-2xx plain-text responses lost `statusCode`.

**Change:** Replaced with `parseCapeResponse` — checks `res.ok` first, attaches `statusCode` on HTTP errors (JSON or plain text body), only throws `Invalid JSON` on 2xx with unparseable body. Applied to `submitCapeFile`, `getCapeTask`, and `getCapeReport`.

### RED (focused regression tests)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/capeSandboxClient.test.js -t "filters noisy YARA before capping|non-2xx even when body is not JSON"
```

**Result:** FAIL — 2 tests
- `filters noisy YARA before capping`: `real_hit` missing from `signals.yara` (39 keeper names only)
- `non-2xx even when body is not JSON`: `err.statusCode` undefined; message was `Invalid JSON from CAPE report (HTTP 503): Gateway Timeout`

### GREEN (after fixes)

**Command:**
```bash
cd /Documents/tb-PAM/Backend/tbpam-backend && npm test -- __tests__/services/capeSandboxClient.test.js
```

**Result:** PASS — 17 tests, 0 failures

**Syntax check:**
```bash
node --check /Documents/tb-PAM/Backend/tbpam-backend/src/helpers/capeSandboxClient.js
```
**Result:** exit 0
