# tbpam-core — session close, logout, and outcome PATCH

See implementation in `sftp-scan-gate/` (`SftpScanHoldService.closeSessionHolds`, `SftpScanConfig` message constants, `SftpScanGate.onSessionClosed`, `frontend-patches/sftp-scan-gate.js` `cleanupScanHoldSession`).

| User action | PATCH status | errorMessage |
|-------------|--------------|----------------|
| Cancel transfer | `failed` | `Cancelled by user` |
| Logout / disconnect / tunnel end | `expired` | `Session closed. This file is no longer available for review.` |
| Transfer OK | `completed` | — |
| 24h disk orphan (sweeper) | `expired` | — |

**Not** the same as PAM `FILE_SCAN_REVIEW_TTL_HOURS` (admin review window on tbpam-backend).

**Startup:** clear in-memory registry + 24h disk sweeper only — do not PATCH all holds on redeploy.

**API:** `PATCH {base}/v1/tbpam/file-scan-events/{eventId}/outcome` with `X-API-Key`.
