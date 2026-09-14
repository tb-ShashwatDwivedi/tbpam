# CyberSIO ↔ TBPAM user sync

**Trigger:** backend HMAC only. No browser dual-create. No PAM-side retry/outbox.

## Create
- **TBPAM UI:** if `CYBERSIO_API_URL` + `INTERNAL_SERVICE_SECRET` set → HMAC-create CyberSIO (license + email + password policy) **then** Guacamole. Peer error → block. Guacamole fail after new CyberSIO user → HMAC-delete CyberSIO (compensate). Duplicate CyberSIO username → continue. Unset secret/URL → PAM-only.
- **CyberSIO UI:** commit locally → HMAC upsert TBPAM. TBPAM down → `tbpam_sync_queue` retries.

## Password / email
- **TBPAM:** HMAC CyberSIO first; fail request if peer rejects; then Guacamole.
- **CyberSIO:** save locally → HMAC TBPAM upsert (create if missing); queue on failure.
- Loop: `skipTbpamSync` / `skipCybersioSync`.

## Login
- Lookup CyberSIO only. Do not register.

## Auth
- Peer: HMAC (`X-Internal-Timestamp`, `X-Internal-Signature`).
- Guacamole admin token minted inside TBPAM after HMAC (`getAdminToken`).
