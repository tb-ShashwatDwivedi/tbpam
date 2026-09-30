# Functional Requirements Specification (FRS)

| Field | Value |
|---|---|
| **Document Title** | tbPAM — HSM Dashboard & Privileged Session Anomalies |
| **Version** | 1.0 |
| **Date** | 15 July 2026 |
| **Status** | Draft — Derived from Implementation |
| **Audience** | QA / Software Testing, Product, Engineering |
| **Source Systems** | `Frontend/tb-pam-ui`, `Backend/tbpam-backend` |
| **API Base Path** | `/v1/tbpam` |

---

## 1. Document Control

### 1.1 Purpose

This FRS defines functional behavior for:

1. **HSM Dashboard**
2. **Privileged Session Anomalies** — for **Technical Users** and **Non-Technical Users**

Requirements are derived from the shipped frontend and backend code, not from assumptions. Testers can create manual and automation cases from this document without reading source code.

### 1.2 Scope

| In Scope | Out of Scope |
|---|---|
| HSM Dashboard UI and Vault/HSM metrics APIs | Vault Console CRUD (secret engines, policies) except where used as HSM data source |
| HSM activity / SIEM export endpoints used by dashboard | Full notification-rule administration UI |
| Anomaly Detection triage, Active Sessions, Privileged Users, Configuration | Asset request workflows, command ACL, general audit logs |
| Detection engine, scheduler, auto-actions, risk scoring | ML / behavioral baseline models (not implemented; thresholds only) |
| RBAC as enforced by UI routes and backend auth middleware | Products outside tbPAM |

### 1.3 Role Mapping Used in This Document

The codebase does **not** define strings named “Technical User” or “Non-Technical User.” For QA clarity:

| FRS Persona | PAM Role / Permission | Module Access |
|---|---|---|
| **Technical User** | `tbpamadmin` + system permission `ADMINISTER` | Full HSM Dashboard and Anomalies module (UI + APIs via session) |
| **Non-Technical User** | `tbpamuser` (end privileged session user) | **No** HSM Dashboard or Anomalies UI; may be **subject** of session anomaly detection |
| **Auditor** | `tbpamauditer` + `AUDIT` | **No** Anomalies nav/routes; **No** HSM Dashboard route (`/pam` requires ADMINISTER) |

### 1.4 Requirement ID Convention

| Prefix | Module |
|---|---|
| `FR-HSM-*` | HSM Dashboard |
| `FR-ANOM-T-*` | Privileged Session Anomalies — Technical User |
| `FR-ANOM-N-*` | Privileged Session Anomalies — Non-Technical User |
| `FR-ANOM-SYS-*` | Shared system / detection / API behavior |

### 1.5 Standard Response Envelope

Unless noted, authenticated JSON APIs return:

```json
{
  "status": 200,
  "success": true,
  "message": "<human-readable message>",
  "data": {},
  "pagination": {}
}
```

Failures typically return `success: false` with HTTP status `400` / `404` / `500` and a `message` string.

### 1.6 Authentication

| Mechanism | Used By | Behavior (implemented) |
|---|---|---|
| Session token middleware `authenticate` | Almost all `/v1/tbpam/*` routes | Requires valid PAM session token |
| Frontend header | HSM metrics fetch | Sends `access_token` from `localStorage.access_token` |
| Shared FE `getApiData` / `patchApiData` | Anomalies screens | Platform shared auth headers |
| `x-api-key` header (`apiKeyAuth`) | `GET /api-logs/hsm-events` | **Presence only** checked; value is **not** compared to a configured secret |

---

## 2. Module 1 — HSM Dashboard

### 2.1 Overview

The HSM Dashboard is a **read-only** admin panel that surfaces Hardware Security Module / Vault operations KPIs:

- Total managed credentials (HashiCorp Vault KV secret leaf count)
- Password rotation events for the current calendar day
- Escrow directory entries on the Vault VM
- SoftHSM break-glass readiness
- HSM activity list (intended; see known defect)

**Navigation path:** Login as Technical User → Dashboard (`/pam`) → accordion tab **HSM Dashboard**.

**Frontend entry:** `Dashboard.jsx` → `LinearAccordion` item `hsm-dashboard` → `HsmDashboard.jsx`.

### 2.2 Architecture (as implemented)

```text
Technical User (/pam, ADMINISTER)
  └── LinearAccordion
        ├── Audit Dashboard (separate; 30s poll via DashboardContext — NOT used by HSM)
        └── HSM Dashboard
              ├── GET /vault/hsm-dashboard-metrics
              │     ├── Vault KV recursive secret count
              │     ├── SQL notification_events (rotation / glass-break today)
              │     └── SSH to Vault VM (SoftHSM + /opt/escrow)
              ├── Fallback: GET four part metric endpoints (if aggregate fails with vault-route conflict)
              └── HsmActivitiesCard (intended: GET /notifications/events/hsm_events)
```

### 2.3 Preconditions (Module)

| ID | Condition |
|---|---|
| P-HSM-01 | User authenticated |
| P-HSM-02 | User has role `tbpamadmin` and system permission `ADMINISTER` |
| P-HSM-03 | Frontend can resolve backend base URL via `getBackendAPI()` |
| P-HSM-04 | Backend can reach HashiCorp Vault for secret-engine listing |
| P-HSM-05 | Env vars `VAULT_VM_HOST`, `VAULT_VM_USERNAME`, `VAULT_VM_PASSWORD` set (optional `VAULT_VM_PORT`, default 22) for escrow / SoftHSM |
| P-HSM-06 | Postgres table `notification_events` available for rotation / break-glass event counts |

---

### 2.4 Functional Requirements — Access & Navigation

#### FR-HSM-01 — Route Access Control

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-01 |
| **Requirement Description** | Only Technical Users with ADMINISTER may open the Dashboard hosting the HSM tab. |
| **Preconditions** | P-HSM-01 |
| **User Flow** | 1. Navigate to `/pam`. 2. App evaluates `permissionType: administer` and `roles: [tbpamadmin]`. |
| **Functional Logic** | `PermissionProtectedRoute` allows element only when `systemPermissions` includes `ADMINISTER`. Non-admin roles are redirected per `DEFAULT_REDIRECT`. |
| **Input Validations** | N/A |
| **Expected Output** | Dashboard page with accordion options **Audit Dashboard** and **HSM Dashboard**. |
| **Error Conditions** | Unauthorized user cannot render Dashboard; redirected to role default route. |
| **Business Rules** | No HSM-specific permission exists; ADMINISTER is sufficient. |
| **Dependencies** | `pam_navigation.js`, `constants.js` |
| **Acceptance Criteria** | 1. `tbpamadmin` + ADMINISTER can open `/pam` and select HSM Dashboard. 2. `tbpamuser` and `tbpamauditer` cannot open `/pam` HSM Dashboard. |
| **Test Considerations** | Matrix test all three roles; deep-link `/pam` while logged in as each role. |

#### FR-HSM-02 — Accordion Tab Selection

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-02 |
| **Requirement Description** | User can switch between Audit Dashboard and HSM Dashboard via `LinearAccordion`. |
| **Preconditions** | FR-HSM-01 satisfied |
| **User Flow** | Select label **HSM Dashboard** → `HsmDashboard` mounts. |
| **Functional Logic** | Accordion options: id 1 Audit, id 2 HSM (`key: hsm-dashboard`). |
| **Expected Output** | HSM metrics UI replaces / shows in accordion panel. |
| **Error Conditions** | None specific to accordion itself. |
| **Business Rules** | HSM metrics are independent of Audit Dashboard `DashboardContext` polling. |
| **Acceptance Criteria** | Selecting HSM tab loads HSM view without requiring page reload. |
| **Test Considerations** | Switch tabs repeatedly; confirm Audit 30s poll does not also refresh HSM KPIs. |

---

### 2.5 Functional Requirements — KPI Loading

#### FR-HSM-03 — Load Aggregated Metrics on Mount

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-03 |
| **Requirement Description** | On HSM Dashboard mount, fetch aggregated metrics once and render KPI cards. |
| **Preconditions** | P-HSM-03 |
| **User Flow** | Open HSM tab → Loader → success UI or error. |
| **Functional Logic** | `useEffect([])` calls `fetchHsmMetrics()` → `GET {backend}/v1/tbpam/vault/hsm-dashboard-metrics` with headers `Content-Type: application/json` and optional `access_token`. On `success && data`, merge into local state (defaults for missing fields). |
| **Input Validations** | No query params. Backend URL must be configured; else throw `Backend URL is not configured`. |
| **Expected Output** | See FR-HSM-04 through FR-HSM-07 card values. |
| **Error Conditions** | See FR-HSM-10, FR-HSM-11. |
| **Business Rules** | **No auto-refresh / polling** for HSM metrics. Refresh occurs only by remounting the component (e.g., leaving and re-entering tab if remount occurs). |
| **Dependencies** | `GET /vault/hsm-dashboard-metrics` |
| **Acceptance Criteria** | 1. Loader shown while request in flight. 2. Single request on mount. 3. Metrics displayed after success. |
| **Test Considerations** | Network throttle; verify no second call within 30s while staying on page. |

#### FR-HSM-04 — Total Managed Credentials

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-04 |
| **Requirement Description** | Display total count of Vault KV leaf secrets (managed credentials) and per-mount breakdown. |
| **Preconditions** | FR-HSM-03 success |
| **User Flow** | View top KPI card and detail card for Total Managed Credentials. |
| **Functional Logic (Backend)** | 1. `getSecretEngine()` lists engines. 2. Keep mounts with `type === 'kv'`. 3. Recursively count metadata keys per mount. 4. Sum into `total_managed_credentials`; map `by_mount`. |
| **Expected Output** | Top card: numeric total. Detail card: rows labelled from mount keys (`formatLabel` — underscores → spaces, title case) with counts. Default `0` / `{}` if absent. |
| **Error Conditions** | Vault list failure → aggregate metrics `success: false` (FR-HSM-10). |
| **Business Rules** | Count is leaf secret paths under KV mounts, not credential entities from PAM accounts. |
| **Dependencies** | Vault API via backend service |
| **Acceptance Criteria** | Totals equal sum of per-mount breakdown when mounts present. |
| **Test Considerations** | Environment with 0 KV mounts; multiple mounts; nested paths. |

#### FR-HSM-05 — Rotation Today

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-05 |
| **Requirement Description** | Display password rotation events recorded today and successful/failed breakdown. |
| **Functional Logic (Backend)** | SQL on `notification_events` where: `event_type = 'hsm_events'` AND `message ILIKE '%Password rotation%'` AND `created_at >= date_trunc('day', NOW())`. Successful = message matches `%successful%` OR `%success%`. Failed = `%failure%` OR `%fail%`. |
| **Expected Output** | Top card: `rotation_today` total. Detail: Successful / Failed (labels title-cased from keys). |
| **Business Rules** | Counting is **message-pattern based**, not structured enums. Period is calendar day in DB timezone (`date_trunc('day', NOW())`). An event can contribute to both success and fail filters if message matches both (edge case). |
| **Dependencies** | Producers inserting `hsm_events` into `notification_events` (no dedicated in-repo producer for continuous HSM events). |
| **Acceptance Criteria** | Cards reflect SQL counts for today’s rotation messages. |
| **Test Considerations** | Insert sample rows with success/fail wording; verify midnight boundary. |


#### FR-HSM-05 — Rotation Today

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-05 |
| **Requirement Description** | Display password rotation events recorded today and successful/failed breakdown. |
| **Functional Logic (Backend)** | SQL on `notification_events` where: `event_type = 'hsm_events'` AND `message ILIKE '%Password rotation%'` AND `created_at >= date_trunc('day', NOW())`. Successful = message matches `%successful%` OR `%success%`. Failed = `%failure%` OR `%fail%`. |
| **Expected Output** | Top card: `rotation_today` total. Detail: Successful / Failed (labels title-cased from keys). |
| **Business Rules** | Counting is **message-pattern based**, not structured enums. Period is calendar day in DB timezone (`date_trunc('day', NOW())`). An event can contribute to both success and fail filters if message matches both (edge case). |
| **Dependencies** | Producers inserting `hsm_events` into `notification_events` (no dedicated in-repo producer for continuous HSM events). |
| **Acceptance Criteria** | Cards reflect SQL counts for today’s rotation messages. |
| **Test Considerations** | Insert sample rows with success/fail wording; verify midnight boundary. |


#### FR-HSM-05 — Rotation Today

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-05 |
| **Requirement Description** | Display password rotation events recorded today and successful/failed breakdown. |
| **Functional Logic (Backend)** | SQL on `notification_events` where: `event_type = 'hsm_events'` AND `message ILIKE '%Password rotation%'` AND `created_at >= date_trunc('day', NOW())`. Successful = message matches `%successful%` OR `%success%`. Failed = `%failure%` OR `%fail%`. |
| **Expected Output** | Top card: `rotation_today` total. Detail: Successful / Failed (labels title-cased from keys). |
| **Business Rules** | Counting is **message-pattern based**, not structured enums. Period is calendar day in DB timezone (`date_trunc('day', NOW())`). An event can contribute to both success and fail filters if message matches both (edge case). |
| **Dependencies** | Producers inserting `hsm_events` into `notification_events` (no dedicated in-repo producer for continuous HSM events). |
| **Acceptance Criteria** | Cards reflect SQL counts for today’s rotation messages. |
| **Test Considerations** | Insert sample rows with success/fail wording; verify midnight boundary. |



#### FR-HSM-05 — Rotation Today

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-05 |
| **Requirement Description** | Display password rotation events recorded today and successful/failed breakdown. |
| **Functional Logic (Backend)** | SQL on `notification_events` where: `event_type = 'hsm_events'` AND `message ILIKE '%Password rotation%'` AND `created_at >= date_trunc('day', NOW())`. Successful = message matches `%successful%` OR `%success%`. Failed = `%failure%` OR `%fail%`. |
| **Expected Output** | Top card: `rotation_today` total. Detail: Successful / Failed (labels title-cased from keys). |
| **Business Rules** | Counting is **message-pattern based**, not structured enums. Period is calendar day in DB timezone (`date_trunc('day', NOW())`). An event can contribute to both success and fail filters if message matches both (edge case). |
| **Dependencies** | Producers inserting `hsm_events` into `notification_events` (no dedicated in-repo producer for continuous HSM events). |
| **Acceptance Criteria** | Cards reflect SQL counts for today’s rotation messages. |
| **Test Considerations** | Insert sample rows with success/fail wording; verify midnight boundary. |

#### FR-HSM-06 — Escrow Entries in HSM


| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-06 |
| **Requirement Description** | Display count of escrow directory entries on the Vault VM under `/opt/escrow`. |
| **Functional Logic (Backend)** | SSH `runVaultVmCommand('ls -la /opt/escrow/ ...')`. Parse directory names from `ls -la` (skip `.` / `..`); fallback to plain listing if `-la` parse empty. Each entry → `by_entry[name] = 1`. |
| **Expected Output** | Top card title **EsCrow Entries in HSM** (spelling as implemented). Value = entry count. Detail rows = entry names → `1`. |
| **Error Conditions** | Missing VM env → throw; SSH non-zero → status 500 with stderr/stdout detail; aggregate fails. |
| **Business Rules** | Path hard-coded `/opt/escrow`. Counts directories primarily. |
| **Dependencies** | `VAULT_VM_*` env; SSH connectivity |
| **Acceptance Criteria** | Count matches directories on VM escrow path. |
| **Test Considerations** | Empty escrow; missing directory; SSH auth failure. |

#### FR-HSM-07 — Break-glass Readiness

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-07 |
| **Requirement Description** | Display SoftHSM break-glass readiness, credential count, events today, and per-slot breakdown. |
| **Functional Logic (Backend)** | Parallel: (1) SSH `softhsm2-util --show-slots`, parse blocks for Token present yes/no, label, slot id. (2) Count `notification_events` where `event_type='hsm_events'` AND `message ILIKE '%glass break%'` AND created today. `break_glass_credentials` = slots with `token_present`. `ready` = credentials > 0. |
| **Expected Output** | Top card value `Ready` or `Not Ready`. Detail items: Credentials, Events Today, Status (Ready/Not Ready), plus formatted slot labels. |
| **Business Rules** | Ready iff at least one SoftHSM slot reports Token present: yes. Events today independent of SoftHSM parse. |
| **Dependencies** | SoftHSM on Vault VM; notification events |
| **Acceptance Criteria** | Ready when ≥1 token-present slot; Not Ready when zero. |
| **Test Considerations** | Zero slots; mixed token present; glass-break message inserts. |

#### FR-HSM-08 — KPI Card Presentation

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-08 |
| **Requirement Description** | KPI cards show icon, title, primary value, and optional breakdown rows. |
| **Functional Logic** | Component `HsmCards` (`HsmCard`). Icons: credentials Key/blue, rotation RotateCw/green, shield Shield/orange, danger AlertTriangle/red. Items render as key-value rows under a divider when `items` non-empty. |
| **Expected Output** | Two sections: (1) four summary cards in a row; (2) 2-column grid of same four metrics with breakdowns. |
| **Business Rules** | Read-only; no click actions, filters, or charts. |
| **Acceptance Criteria** | All four summary and four detail cards visible on success path; dark mode classes present. |
| **Test Considerations** | Empty breakdown objects → no item section divider content. |

---

### 2.6 Functional Requirements — HSM Activities

#### FR-HSM-09 — HSM Activities Panel (Intended vs Current)

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-09 |
| **Requirement Description** | Display recent HSM activity events below KPI cards. |
| **Intended Functional Logic** | Table against `GET /notifications/events/hsm_events` with columns IP (`context.ip`), Event Type, Message, Created At; pagination; page size max 5; empty message for no rows. Status badges for success / failure / glass break derived from message text (helper exists). |
| **Current Implemented Behavior (important for QA)** | `HsmDashboard` renders `<HsmActivitiesCard />` **without** `events` prop. Component defaults `events = []`, filters for `event_type === 'hsm_events'`, finds none, and **always** shows empty-state card: **“No recent HSM events.”** The `Table` branch is currently unreachable. |
| **API Available (if Table path fixed)** | `GET /v1/tbpam/notifications/events/hsm_events?page&limit&search&start_date&end_date&interval` where `interval ∈ {1d,7d,30d}`, `limit` default 20 max 100. Response rows: `id, event_type, message, context, created_at` + pagination. |
| **Acceptance Criteria (as designed)** | When events exist, table lists them; when none, empty message. |
| **Acceptance Criteria (as currently shipped)** | Panel always shows “No recent HSM events.” regardless of DB content. |
| **Test Considerations** | File defect vs feature: document both expected design and current empty-state lock. Automate empty-state assertion until fix; after fix, assert API table. |

---

### 2.7 Error Handling, Fallback & Loading

#### FR-HSM-10 — Aggregate Metrics Failure UI

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-10 |
| **Requirement Description** | On non-fallback failures, show centered red error message and do not render KPI cards. |
| **Functional Logic** | Catch in `loadMetrics`; extract message from `error.response.data.message` or Yup-style `errors[]` or fallback string. |
| **Expected Output** | Red text: API message or `Failed to load HSM dashboard metrics. Please try again later.` |
| **Error Conditions** | Network failure; 401/500 (non-fallback); backend URL missing. |
| **Acceptance Criteria** | No white screen; error visible; Loader cleared (`finally`). |

#### FR-HSM-11 — Fallback to Part Endpoints

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-11 |
| **Requirement Description** | If aggregated metrics fail with vault route conflict indicators, attempt four individual endpoints. |
| **Functional Logic** | Trigger fallback when HTTP 404 **or** error message includes `metadata/` **or** `route entry not found`. Then `Promise.all` GET: total-managed-credentials, rotation-today, escrow-entries, break-glass-readiness. Map fields into dashboard shape. |
| **Current Defect** | Frontend references `PAM_BACKEND_API.HSM_TOTAL_MANAGED_CREDENTIALS`, `HSM_ROTATION_TODAY`, `HSM_ESCROW_ENTRIES`, `HSM_BREAK_GLASS_READINESS` which are **not defined** in `pam_backend_api.js` (only aggregate + notifications constants exist). Fallback URL paths are `undefined` unless constants are added. |
| **Expected Output (if constants fixed)** | Merged metrics identical to aggregate success shape. |
| **Expected Output (current)** | Fallback likely throws / shows error after failed undefined URLs. |
| **Test Considerations** | Mock 404 on aggregate; verify fallback; report missing constants as defect. |

#### FR-HSM-12 — Partial Backend Aggregate Failure

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-12 |
| **Requirement Description** | Backend aggregate fail-fast when any sub-metric returns non-200. |
| **Functional Logic** | `Promise.all` four services; if any `status !== 200`, return that status/message with nested partial `data` objects for each sub-result. |
| **Expected Output** | `success: false`; FE treats as error (unless classified as fallback trigger). |
| **Business Rules** | Success requires **all four** sub-metrics OK. |
| **Acceptance Criteria** | SoftHSM SSH fail alone fails entire dashboard metrics call. |

---

### 2.8 Backend API Specifications — HSM

Base: `/v1/tbpam`. Auth: session `authenticate` unless noted.

#### FR-HSM-API-01 — GET `/vault/hsm-dashboard-metrics`

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-API-01 |
| **Method / Path** | `GET /vault/hsm-dashboard-metrics` |
| **Request** | No body / no query |
| **Success 200 data** | `total_managed_credentials`, `total_managed_credentials_by_mount`, `rotation_today`, `rotation_today_breakdown{successful,failed}`, `escrow_entries`, `escrow_entries_by_mount`, `break_glass_credentials`, `break_glass_events_today`, `break_glass_ready`, `break_glass_by_mount` |
| **Failure** | First failed sub-metric status + message; nested partial data |
| **Acceptance Criteria** | Contract matches fields consumed by `HsmDashboard.jsx` |

#### FR-HSM-API-02 — Part Endpoints

| Endpoint | Success data keys |
|---|---|
| `GET /vault/total-managed-credentials` | `total_managed_credentials`, `kv_mounts`, `by_mount` |
| `GET /vault/rotation-today` | `rotation_today`, `successful`, `failed`, `period: "today"` |
| `GET /vault/escrow-entries` | `escrow_entries`, `entries`, `by_entry`, `by_mount` (legacy) |
| `GET /vault/break-glass-readiness` | `break_glass_credentials`, `break_glass_events_today`, `ready`, `slots`, `by_slot`, `by_mount` |

#### FR-HSM-API-03 — GET `/notifications/events/hsm_events`

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-API-03 |
| **Query** | `page` (default 0), `limit` (default 20, max 100), `search`, `start_date`, `end_date`, `interval` (`1d`\|`7d`\|`30d`) |
| **Logic** | Filter `event_type = 'hsm_events'`; search ILIKE on message/event_type/context text; optional date/interval filters |
| **Success** | Array of events + pagination |
| **Acceptance Criteria** | Authenticated session required; limit capped at 100 |

#### FR-HSM-API-04 — GET `/api-logs/hsm-events` (SIEM)

| Field | Content |
|---|---|
| **Requirement ID** | FR-HSM-API-04 |
| **Auth** | Header `x-api-key` must be present (value not validated against env secret) |
| **Query** | `search` default `''`, `interval` default `1d` |
| **Logic** | Fixed clause `event_type = 'hsm_events'` |
| **Missing key** | HTTP 503 `{ success: false, message: 'Missing API key' }` |
| **Acceptance Criteria** | With header present, returns HSM event logs; without header → 503 |

---

### 2.9 Database & External Systems

| System | Interaction |
|---|---|
| `notification_events` | Store/query HSM event messages; schema: `id, event_type, message, context jsonb, created_at` |
| Hashicorp Vault | List KV mounts; recursive metadata listing for secret counts |
| Vault VM SSH | Escrow `ls`; SoftHSM `--show-slots` |
| Reports coupling | Report sources `password_logs` / `password_change_logs` filter `event_type='hsm_events' AND message ILIKE 'Password rotation%'` |

---

### 2.10 Security Requirements — HSM

| ID | Requirement |
|---|---|
| FR-HSM-SEC-01 | UI gated by ADMINISTER / `tbpamadmin` |
| FR-HSM-SEC-02 | Metrics APIs require session authentication; **no additional role check** in vault HSM controllers |
| FR-HSM-SEC-03 | SIEM export uses weak API-key presence check only |
| FR-HSM-SEC-04 | Vault VM credentials via environment variables (not exposed to UI) |
| FR-HSM-SEC-05 | Dashboard is read-only (no mutating HSM actions in UI) |

---

### 2.11 Performance Considerations — HSM

| ID | Requirement |
|---|---|
| FR-HSM-PERF-01 | Aggregate runs four operations in parallel (`Promise.all`) |
| FR-HSM-PERF-02 | Vault recursive KV walking may be slow for large mounts — QA should measure with large datasets |
| FR-HSM-PERF-03 | No client-side refresh loop (lower continuous load vs Audit dashboard) |
| FR-HSM-PERF-04 | Notification events list limited to ≤100/page |

---

### 2.12 Edge Cases — HSM Summary

| Scenario | Expected |
|---|---|
| Zero KV mounts | Total credentials 0; empty breakdown |
| SoftHSM no tokens | Break-glass Not Ready; credentials 0 |
| Escrow path missing / SSH fail | Metrics request fails (500) |
| No rotation events today | rotation_today 0; successful/failed 0 |
| Activities panel | Always empty-state (current) |
| Fallback after 404 | Attempt part APIs (broken constants) |
| Auditor / end user | Cannot access `/pam` HSM Dashboard |

---

## 3. Module 2 — Privileged Session Anomalies

### 3.1 Overview

Privileged Session Anomalies detects rule-based anomalies on Guacamole privileged sessions, stores them in `anomalies`, supports SOC triage by Technical Users, and may execute configured auto-actions (including account suspension).

**UI menus (Technical User only):**

| Menu | Route | Purpose |
|---|---|---|
| Anomaly Detection | `/pam/anomalies/triage` | List, filter, open detail, triage status |
| Anomaly Detail | `/pam/anomalies/triage/:id` | Detail + Acknowledge / Resolve / Reopen |
| Active Sessions | `/pam/anomalies/sessions` | Live session monitoring + terminate |
| Privileged Users | `/pam/anomalies/privileged-users` | Master-detail privileged accounts |
| Configuration | `/pam/anomalies/configuration` | Detector enablement, thresholds, auto-actions |

**Scheduler:** On backend boot, `startAnalyticsScheduler()` runs `runDetection()` immediately and every `SECURITY_DETECTION_POLL_MS` (default **60000** ms). Hourly KPI snapshots into `kpi_snapshots`.

### 3.2 Personas

#### 3.2.1 Technical User (SOC / Admin Operator)

Full access to all Anomalies screens and session terminate UI. Can change detector configuration. Triages anomaly lifecycle.

#### 3.2.2 Non-Technical User (End Privileged Session User)

- Uses Guacamole / workbench assets to open privileged sessions.
- **Has no Anomalies navigation or routes.**
- Appears as `username` / `user_id` on anomalies when detectors fire.
- May be **suspended** if auto-action = `suspend_account`.
- Does **not** receive an in-app anomaly acknowledgment UI; notifications go through `breach_attempt` notification rules (email/SMS as configured), not a personal anomalies inbox.

---

## 4. Privileged Session Anomalies — Technical Users (FR-ANOM-T-*)

### 4.1 Access Control

#### FR-ANOM-T-01 — Module Navigation & Route Guard

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-01 |
| **Requirement Description** | Anomalies menu and routes visible/usable only for ADMINISTER + `tbpamadmin`. |
| **User Flow** | Login as Technical User → see nav group Anomalies → open child pages. |
| **Functional Logic** | `pam_navigation.js` sets `roles: ADMIN_ROLES`, `permissionType: ADMINISTER` for triage, sessions, privileged-users, configuration, and detail routes. |
| **Expected Output** | All four submenu items visible and routable. |
| **Error Conditions** | Non-admin attempting URL is blocked by route protection. |
| **Business Rules** | Auditors and end users must not see Anomalies nav. |
| **Backend Note** | `/security/*` APIs authenticate token only — **no ADMINISTER role check**. Any valid session token that can call the API can access security endpoints. UI is the primary RBAC gate. |
| **Acceptance Criteria** | Admin access OK; user/auditor UI denied. Optionally verify API still callable with non-admin token (security gap test). |
| **Test Considerations** | Explicit security test for FR-ANOM-T-01 backend gap. |

---

### 4.2 Anomaly Detection (Triage List)

#### FR-ANOM-T-02 — View Anomaly List & Stats

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-02 |
| **Requirement Description** | Technical User views open-anomaly count, per-type stats cards, and paginated anomaly table. |
| **Preconditions** | FR-ANOM-T-01; backend DB tables `anomalies`, `anomaly_config` |
| **User Flow** | Open `/pam/anomalies/triage` → load stats → load table → optionally filter/search/refresh. |
| **Functional Logic** | Stats: `GET /security/anomalies/stats` → `by_type`, `by_status`, `by_severity`. Header shows `by_status.open` or “Loading...”. Table: `GET /security/anomalies` via shared `Table`, `max=10`, `sort=detected_at`, `order=desc`, `refreshTrigger`. Stats cards for five fixed types; badge “clear” if count 0 else “{n} open” (card uses **total** count by type, badge wording “open” is UI label — totals are all statuses for that type). |
| **Input Validations** | Search via DebouncedSearchBox; status/severity chips. |
| **Expected Output** | Title “Anomaly Detection”; subtitle about review/ack/resolve; table or “No anomalies found”. |
| **Error Conditions** | Stats failure → `stats=null`, open count “Loading...” or null handling; table shows empty/error per shared Table. Console errors. |
| **Business Rules** | Default sort newest first. |
| **Dependencies** | FR-ANOM-SYS-01 detector may create rows asynchronously. |
| **Acceptance Criteria** | Fresh anomalies appear after Refresh following detection. Filters narrow table. Row click navigates to detail. |
| **Test Considerations** | Create anomalies of each type/severity/status; verify filter combinations and pagination. |

#### FR-ANOM-T-03 — Filter by Severity and Status

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-03 |
| **Severity options** | all, critical, high, medium, low |
| **Status options** | all, open, acknowledged, resolved, action_taken |
| **Functional Logic** | Selecting chip sets filter state and increments `reloadKey`. Extra params send empty string when “all”. Backend applies equality filters when non-empty. |
| **Acceptance Criteria** | Only matching rows returned; changing filter reloads list. |

#### FR-ANOM-T-04 — Search Anomalies

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-04 |
| **Functional Logic** | Search ILIKE on `description`, `username`, `type` (backend). Frontend debounced searchQuery fed to Table. |
| **Acceptance Criteria** | Partial username/description matches appear; nonsense query → empty. |

#### FR-ANOM-T-05 — Refresh Triage

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-05 |
| **Functional Logic** | Refresh button increments reload key; disabled while `statsLoading`; icon spin while loading. |
| **Acceptance Criteria** | Refresh reloads stats + table without full page reload. |

#### FR-ANOM-T-06 — Navigate to Detail

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-06 |
| **User Flow** | Click row with `id` → `/pam/anomalies/triage/{id}`. |
| **Acceptance Criteria** | Valid id loads detail; invalid id shows error (FR-ANOM-T-08). |

---

### 4.3 Anomaly Detail & Triage Actions

#### FR-ANOM-T-07 — View Anomaly Detail

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-07 |
| **API** | `GET /security/anomalies/:id` |
| **UI sections** | Type title; severity & status badges; detected relative time + absolute; Description; Detection method (static copy by type); Observed event (description again); Detection metadata (threshold, observed, window minutes, connection id); Recommended action; Context panel (privileged user, user id, session, connection, auto action, resolved at, fingerprint). |
| **Loading** | Centered Loader |
| **Acceptance Criteria** | All fields display with `—` for nulls; back navigates to triage. |

#### FR-ANOM-T-08 — Detail Not Found / Error

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-08 |
| **Expected Output** | Back link + red banner with API message or `Failed to load...` / `Anomaly not found.` |
| **Acceptance Criteria** | No blank page. |

#### FR-ANOM-T-09 — Acknowledge Anomaly

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-09 |
| **User Flow** | Click **Acknowledge** → `PATCH /security/anomalies/:id` body `{ "status": "acknowledged" }` |
| **Functional Logic** | Button disabled if `actionLoading` or already `acknowledged`. Success toast; refetch detail. Status badge updates. `resolved_at` **not** set for acknowledged. |
| **Error Conditions** | Toast error with API message. |
| **Acceptance Criteria** | Status becomes acknowledged; other actions enabled appropriately. |

#### FR-ANOM-T-10 — Mark Resolved

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-10 |
| **API body** | `{ "status": "resolved" }` |
| **Functional Logic** | Backend sets `resolved_at = now()` when status is `resolved` or `action_taken`. If `session_id` present, recomputes session risk (open anomalies only contribute). |
| **Acceptance Criteria** | Status resolved; resolved_at populated; open risk contribution removed on recompute. |

#### FR-ANOM-T-11 — Reopen Anomaly

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-11 |
| **API body** | `{ "status": "open" }` |
| **Functional Logic** | Sets status open. `resolved_at` left unchanged (CASE only updates when resolved/action_taken). |
| **Acceptance Criteria** | Can reopen from acknowledged/resolved. |

#### FR-ANOM-T-12 — Status Transition Rules (Backend)

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-12 |
| **Allowed statuses** | `open`, `acknowledged`, `resolved`, `action_taken` |
| **Invalid status** | HTTP 400: `Invalid status. Allowed: ...` |
| **Unknown id** | HTTP 404 |
| **Note** | UI does not expose `action_taken` button; that status set by detection auto-action path / `POST .../actions`. |

#### FR-ANOM-T-13 — Manual Enforce Action API (not wired in UI)

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-13 |
| **API** | `POST /security/anomalies/:id/actions` |
| **Functional Logic** | Loads anomaly; runs `executeAutoAction` using config `auto_action`; sets status `action_taken`, updates `action_taken`, sets `resolved_at`. |
| **UI** | Not exposed in AnomalyDetail. |
| **Acceptance Criteria (API tests)** | Endpoint executes config action and updates status. |

---

### 4.4 Active Sessions (Technical User)

#### FR-ANOM-T-14 — View Live Sessions & Stats

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-14 |
| **APIs** | `GET /security/sessions/stats`, `GET /security/sessions` |
| **Stats cards** | Active Sessions; High-Risk Sessions (`risk_score >= 50`); Avg Risk Score; Protocols count |
| **Table** | Page size 10; search user/server/IP; status chips all / active / **ended** |
| **Risk UI** | Band relative to `high_risk_threshold` (default 50): critical ≥ t+15, high ≥ t, medium ≥ t*0.5, else low |
| **Known defect** | FE sends `status=ended`; BE accepts only `active`, `completed`, or `terminated` for ended sessions. **“ended” filter does not filter ended sessions.** |
| **Acceptance Criteria** | Stats and list load; active filter works; document ended-filter defect. |

#### FR-ANOM-T-15 — Terminate Session

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-15 |
| **User Flow** | Click terminate on row → ConfirmDialog → confirm |
| **Functional Logic** | `PATCH` Guacamole delete connection payload `[{ op: 'remove', path: '/{sessionId}' }]` to `DELETE_CONNECTION` API. Success toast + refresh. Cancel does nothing if not loading. |
| **Expected Output** | Confirmation text includes username and server_name. |
| **Error Conditions** | Error toast; dialog can remain until cancel. |
| **Business Rules** | Terminate is Guacamole operation — does **not** auto-change anomaly status. |
| **Acceptance Criteria** | Active session ends after successful confirm. |

---

### 4.5 Privileged Users (Technical User)

#### FR-ANOM-T-16 — Privileged Users Master-Detail

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-16 |
| **APIs** | `GET /security/users/stats`, `GET /security/users?page&limit&search`, `GET /security/users/:id` |
| **Stats** | Total Accounts; Active; MFA Enabled as `mfa/total` (MFA from Cybersio `totp_enabled`); L{threshold}+ Clearance (threshold default 4) |
| **List** | Page size 10; 350ms debounce search; anomaly open badges / live session counts after detail loads |
| **Detail** | Assigned servers, sessions (limit 50), anomalies (limit 50); read-only in UI |
| **Error Conditions** | List/detail red/error messages; Cybersio MFA failure → MFA map empty (zeros) without blocking list |
| **Not in UI** | Status change / profile PATCH (APIs exist: `PATCH /security/users/:id`, `PATCH .../status`) |
| **Acceptance Criteria** | Selecting user loads detail; search resets to page 0; Refresh reloads all. |

---

### 4.6 Configuration (Technical User)

#### FR-ANOM-T-17 — View Detector Configuration

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-17 |
| **API** | `GET /security/anomaly-config` |
| **UI** | One card per detector type with enable toggle, threshold, optional time window, severity, auto_action, Save, Reset |
| **Loading / empty / error** | Loader; “No anomaly configuration found.”; red error banner |
| **Acceptance Criteria** | Five seeded detectors visible when DB seeded. |

#### FR-ANOM-T-18 — Save Configuration

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-18 |
| **Client validation** | Threshold required finite number ≥ 0; if `uses_time_window`, window required finite number ≥ 1 |
| **API** | `PATCH /security/anomaly-config/:type` with `enabled`, `severity`, `threshold_value`, `auto_action`, optional `time_window_minutes` |
| **Backend validation** | severity ∈ low/medium/high/critical; auto_action ∈ alert_only/require_mfa/block_connection/terminate_session/suspend_account; ≥1 field required |
| **Expected Output** | Toast success; card updates; **applies to future detection ticks immediately** (per UI copy) |
| **Acceptance Criteria** | Invalid threshold blocked client-side; invalid severity/action rejected by API with 400. |

#### FR-ANOM-T-19 — Reset Configuration

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-T-19 |
| **API** | `POST /security/anomaly-config/:type/reset` |
| **Functional Logic** | Restores `threshold_value`, `time_window_minutes`, `severity`, `auto_action` from `default_*` columns; sets `enabled=true` |
| **Acceptance Criteria** | After reset, values match factory defaults (see seed table §5.3). |

#### FR-ANOM-T-20 — Seeded Detector Defaults

| type | threshold | unit | window (min) | severity | auto_action | uses_time_window |
|---|---|---|---|---|---|---|
| `frequent_session_reconnects` | 5 | attempts | 30 | medium | alert_only | true |
| `multiple_concurrent_sessions` | 3 | sessions | null | high | require_mfa | false |
| `session_duration_exceeded` | 120 | minutes | null | high | terminate_session | false |
| `unauthorized_server_access` | 1 | count | null | critical | block_connection | false |
| `unusual_session_volume` | 8 | sessions | 1440 | medium | alert_only | true |

---

## 5. Detection Engine & Shared System Behavior (FR-ANOM-SYS-*)

### 5.1 Scheduler & On-Demand Evaluation

#### FR-ANOM-SYS-01 — Background Detection Loop

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-01 |
| **Functional Logic** | On route module load: start scheduler → `runDetection` immediately → interval every `SECURITY_DETECTION_POLL_MS` (default 60000). Per tick, load `anomaly_config WHERE enabled=true` and run matching detectors. Detector errors logged; other detectors continue. |
| **Acceptance Criteria** | New qualifying sessions produce anomalies within ~1 poll interval after condition met (and not fingerprint-conflicted). |

#### FR-ANOM-SYS-02 — On-Demand Evaluate

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-02 |
| **API** | `POST /security/anomalies/evaluate` |
| **UI** | Not wired |
| **Acceptance Criteria** | API returns per-type new counts summary. |

### 5.2 Detector Logic

#### FR-ANOM-SYS-03 — Session Duration Exceeded

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-03 |
| **Rule** | Active sessions (`end_date IS NULL`) with age minutes `> threshold_value` |
| **Fingerprint** | `session_duration_exceeded:{history_id}:{hourBucket}` |
| **session_id** | history_id |
| **Description template** | `Session for {user} has been active {observed} min (threshold {threshold} min).` |

#### FR-ANOM-SYS-04 — Multiple Concurrent Sessions

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-04 |
| **Rule** | Per-user active session count `> threshold` |
| **Fingerprint** | `multiple_concurrent_sessions:{user_id}:{hourBucket}` |
| **session_id** | null (no risk recompute for this type at emit) |

#### FR-ANOM-SYS-05 — Unauthorized Server Access

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-05 |
| **Rule** | Active session where user lacks direct or group `READ` permission on connection |
| **Fingerprint** | `unauthorized_server_access:{history_id}` (no hour bucket — one per session history id) |

#### FR-ANOM-SYS-06 — Frequent Session Reconnects

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-06 |
| **Rule** | Count of history rows for `(user_id, connection_id)` with `start_date` in last `time_window_minutes` (default 30) `> threshold` |
| **Note** | Uses **session starts** as reconnect proxy, not a separate reconnect event stream (unless also counted via `POST /security/sessions/:id/reconnect` metrics — detector SQL is history count). |

#### FR-ANOM-SYS-07 — Unusual Session Volume

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-07 |
| **Rule** | Per-user session starts in window (`time_window_minutes`, default 1440) `> threshold` |
| **Fingerprint** | `unusual_session_volume:{user_id}:{hourBucket}` |

#### FR-ANOM-SYS-08 — Deduplication

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-08 |
| **Logic** | Unique `fingerprint`; `INSERT ... ON CONFLICT DO NOTHING`. Duplicate returns no row → no auto-action re-fire for same fingerprint. Hour buckets allow re-alert next hour for ongoing conditions (except unauthorized which keys only history_id). |
| **Acceptance Criteria** | Same fingerprint does not create duplicate anomalies within hour bucket. |

#### FR-ANOM-SYS-09 — Risk Score

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-09 |
| **Weights (open anomalies only on session)** | critical 40, high 25, medium 10, low 5; sum capped at 100 |
| **Storage** | `session_metrics.risk_score` upsert |
| **High-risk KPI** | `risk_score >= 50` |
| **Acceptance Criteria** | Resolving last open anomaly for session recomputes lower risk. |

### 5.3 Auto-Actions, Notifications, Audit

#### FR-ANOM-SYS-10 — Auto-Action Execution

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-10 |
| **On emit** | Always call `executeAutoAction` |
| **All actions** | Fire `notificationService.triggerNotification('breach_attempt', { anomaly_type, severity, username, connection_id, description, action })` (failures swallowed) |
| **`suspend_account`** | If `user_id`, set `user_profiles.status = suspended`; set anomaly `action_taken` |
| **`terminate_session` / `block_connection` / `require_mfa`** | Record `action_taken` + alert only — **no Guacamole enforce in this service** |
| **`alert_only`** | Record action_taken alert_only |
| **Recommended action text** | Mapped per auto_action for anomaly `recommended_action` field |

#### FR-ANOM-SYS-11 — Notification Event Audit Trail

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-11 |
| **Logic** | `triggerNotification` inserts `notification_events`; loads enabled `notification_rules` for `breach_attempt`; sends email (rule recipients or admin fallback) and optional SMS |
| **Gap** | No dedicated table logging which Technical User acknowledged/resolved an anomaly |

#### FR-ANOM-SYS-12 — KPI Snapshots

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-12 |
| **Logic** | Once per UTC hour during scheduler tick, store overview KPI metrics into `kpi_snapshots` |

#### FR-ANOM-SYS-13 — Security Overview API (no FE consumer)

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-SYS-13 |
| **API** | `GET /security/dashboard/overview` |
| **Data** | KPIs (active sessions, open/critical anomalies, users, servers, avg risk, MFA %), charts by type/severity, 24h sessions, recent anomalies |
| **UI** | Not consumed by current Anomalies frontend |
| **Acceptance Criteria** | API contract testable independently |

---

## 6. Privileged Session Anomalies — Non-Technical Users (FR-ANOM-N-*)

### 6.1 Access & Visibility

#### FR-ANOM-N-01 — No Anomalies UI Access

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-N-01 |
| **Requirement Description** | Non-Technical Users must not see or open Anomalies module pages. |
| **Preconditions** | Logged in as `tbpamuser` (or auditor without ADMINISTER) |
| **User Flow** | Login → default redirect `/pam/workbench/assets` (users) → no Anomalies nav |
| **Expected Output** | Anomalies routes inaccessible via UI |
| **Acceptance Criteria** | Direct navigation to `/pam/anomalies/*` blocked; no menu entries |
| **Test Considerations** | Attempt deep links while authenticated as end user |

#### FR-ANOM-N-02 — Subject of Detection During Privileged Sessions

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-N-02 |
| **Requirement Description** | When a Non-Technical User opens a Guacamole privileged session, detectors may create anomalies referencing that user. |
| **Preconditions** | Enabled detectors; Guacamole history rows with user_id |
| **User Flow** | User connects to asset → session history active → scheduler tick → possible anomaly |
| **Expected Output** | Anomaly row visible to Technical Users; end user sees no anomalies list |
| **Business Rules** | Vault password-only operations without Guacamole sessions are **outside** this detection engine |
| **Acceptance Criteria** | Force duration/concurrent/unauthorized scenarios; verify anomaly attributes include username/user_id |

#### FR-ANOM-N-03 — Impact of Auto-Actions on End User

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-N-03 |
| **suspend_account** | User profile status becomes `suspended` in PAM enrichment table — may block subsequent privileged use depending on broader auth enforcement |
| **terminate_session / block_connection / require_mfa** | As implemented: **intent + alert only** — live Guacamole session may continue unless Technical User terminates via Active Sessions UI or other session layer |
| **alert_only** | No direct user account mutation; alerts to configured recipients |
| **Acceptance Criteria** | Document and verify actual enforcement boundaries; do not assume Guacamole auto-disconnect for terminate_session auto-action |

#### FR-ANOM-N-04 — Notifications Visibility for End User

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-N-04 |
| **Functional Logic** | Breach notifications follow notification rules / admin fallback — end user is not guaranteed a personal email unless listed as recipient |
| **Acceptance Criteria** | Confirm recipients receive emails when rules configured; end user without rule does not get in-app anomaly inbox |

#### FR-ANOM-N-05 — No Self-Service Triage

| Field | Content |
|---|---|
| **Requirement ID** | FR-ANOM-N-05 |
| **Requirement Description** | Non-Technical Users cannot acknowledge, resolve, reopen, or configure anomalies. |
| **Acceptance Criteria** | No UI controls; attempting security APIs with end-user token (if allowed by auth-only middleware) is a security test (gap), not a supported product workflow |

---

## 7. End-to-End Workflows

### 7.1 Technical User — Detection to Resolution

```text
1. Admin enables/configures detectors (Configuration)
2. Scheduler (or POST evaluate) runs enabled detectors
3. Condition matched → INSERT anomaly (open) if fingerprint free
4. Risk recompute (if session_id) + auto-action + breach_attempt notification
5. Admin opens Anomaly Detection → filters → opens detail
6. Admin Acknowledge → later Mark resolved (or Reopen as needed)
7. Optional: Active Sessions → Terminate live session
8. Optional: Privileged Users → review user’s servers/sessions/anomalies
```

### 7.2 Non-Technical User — Session Subject

```text
1. End user opens privileged Guacamole session via workbench/assets
2. Session recorded in guacamole_connection_history
3. Detectors evaluate behavior against thresholds
4. If anomaly: admin notified/triages; user may be suspended if configured
5. End user has no anomaly workflow in UI
```

### 7.3 HSM Dashboard Workflow

```text
1. Technical User opens /pam → HSM Dashboard tab
2. FE loads aggregated metrics (Vault + SQL + SSH)
3. KPI cards render; activities empty-state (current)
4. User read-only monitors values; remount to refresh
```

---

## 8. Cross-Cutting Concerns

### 8.1 Error Handling Matrix

| Area | Loading | Success | Failure |
|---|---|---|---|
| HSM metrics | Loader | Cards | Red centered message |
| HSM activities (current) | N/A | Empty-state always | N/A |
| Anomaly triage | Skeleton cards / table loading | List | Empty/console; stats null |
| Anomaly detail | Loader | Detail | Back + red banner |
| Status update | Buttons disabled | Toast + refetch | Error toast |
| Sessions terminate | Dialog confirm | Toast + refresh | Error toast |
| Config save/reset | Per-card saving state | Toast + list update | Toast / banner |

### 8.2 Permission Matrix

| Capability | Technical User | Non-Technical User | Auditor |
|---|---|---|---|
| HSM Dashboard UI | Yes | No | No |
| Anomalies UI | Yes | No | No |
| Subject of session detectors | Possible (if using Guacamole) | Yes (typical) | Possible |
| Configure detectors | Yes | No | No |
| Terminate session (UI) | Yes | No | No |
| Call `/security/*` with token | Yes (UI); backend role not enforced | Possible if token accepted (gap) | Same gap |

### 8.3 Performance

| Topic | Requirement |
|---|---|
| Detection poll | Default 60s; env-configurable |
| List APIs | Pagination; limit max 100 |
| Privileged users list | Server returns full Guacamole projection then filters/paginates in service helper — large directories may slow |
| MFA enrichment | Extra Cybersio DB call; failures degrade gracefully |

### 8.4 Security Requirements Summary

| ID | Requirement |
|---|---|
| SEC-01 | Session auth required for PAM APIs |
| SEC-02 | UI RBAC via ADMINISTER / roles |
| SEC-03 | Document backend `/security/*` missing role authorization as residual risk |
| SEC-04 | Auto-action suspend mutates `user_profiles` |
| SEC-05 | Fingerprint uniqueness prevents alert flooding within window |
| SEC-06 | HSM SIEM API key check is presence-only |
| SEC-07 | No XSS assumptions — UI renders text fields; QA should still probe message/description content |

---

## 9. Known Implementation Gaps (QA Must Cover)

| ID | Gap | Impact on Tests |
|---|---|---|
| GAP-01 | HSM Activities table unreachable (always empty-state) | Assert current UX; file defect for intended Table |
| GAP-02 | HSM fallback API constants missing | Fallback path fails |
| GAP-03 | Session filter `ended` vs BE `completed`/`terminated` | Ended chip ineffective |
| GAP-04 | Auto-actions terminate/block/require_mfa not enforced in Guacamole | Do not assert live disconnect from detector alone |
| GAP-05 | `/security/*` APIs lack role checks | Security negative tests |
| GAP-06 | Anomaly overview / evaluate / user status PATCH not in UI | API-only coverage |
| GAP-07 | No who-changed-status audit for triage actions | Trace via timestamps only |
| GAP-08 | Stats card “{n} open” uses total-by-type counts | Label may not equal open-status count |

---

## 10. Master Acceptance Criteria Checklist (Release)

### HSM Dashboard

- [ ] Only ADMINISTER admin can open HSM Dashboard
- [ ] Four summary KPI cards load with Loader then values
- [ ] Breakdown cards show mount/entry/slot detail when present
- [ ] SoftHSM Ready iff ≥1 token-present slot
- [ ] Rotation today reflects today’s Password rotation hsm_events
- [ ] Failures show non-blank error UI
- [ ] Activities panel matches shipped behavior (empty-state) or fixed Table
- [ ] SIEM `/api-logs/hsm-events` requires `x-api-key` header

### Anomalies — Technical User

- [ ] All four submenu pages accessible
- [ ] Stats, filters, search, pagination work on triage
- [ ] Detail shows metadata and context
- [ ] Acknowledge / Resolve / Reopen update status with toasts
- [ ] Resolve sets resolved_at and adjusts risk when session-linked
- [ ] Active Sessions stats and terminate Confirmation work
- [ ] Privileged Users master-detail and search work
- [ ] Config save validates client fields; reset restores defaults
- [ ] Detection creates anomalies for each of five detectors

### Anomalies — Non-Technical User

- [ ] No Anomalies menu or routable pages
- [ ] Guacamole session can still generate anomalies observed by admin
- [ ] suspend_account auto-action suspends user profile
- [ ] No self-service triage for end user

---

## 11. Suggested Test Case Categories for QA

1. **Positive path** — happy journeys §7  
2. **RBAC** — role matrix §8.2  
3. **Boundary** — thresholds equal vs exceed; hour fingerprint boundary; pagination limits  
4. **Negative** — invalid status PATCH; missing id; missing API key; disabled detector  
5. **Concurrency** — two sessions for concurrent detector; terminate during triage  
6. **Resilience** — Vault down; SSH fail; Cybersio MFA fail; notification rule missing  
7. **Regression on gaps** — GAP-01…GAP-08  
8. **API contract** — response schema for all endpoints listed  
9. **Automation hooks** — seed `notification_events`, insert Guacamole history fixtures, set `anomaly_config`, call `POST /security/anomalies/evaluate`

---

## 12. Appendix A — API Quick Reference

### HSM

| Method | Path | Auth |
|---|---|---|
| GET | `/vault/hsm-dashboard-metrics` | Session |
| GET | `/vault/total-managed-credentials` | Session |
| GET | `/vault/rotation-today` | Session |
| GET | `/vault/escrow-entries` | Session |
| GET | `/vault/break-glass-readiness` | Session |
| GET | `/notifications/events/hsm_events` | Session |
| GET | `/api-logs/hsm-events` | `x-api-key` |

### Anomalies / Security

| Method | Path | Auth |
|---|---|---|
| GET | `/security/dashboard/overview` | Session |
| GET | `/security/anomalies` | Session |
| GET | `/security/anomalies/stats` | Session |
| GET | `/security/anomalies/:id` | Session |
| PATCH | `/security/anomalies/:id` | Session |
| POST | `/security/anomalies/:id/actions` | Session |
| POST | `/security/anomalies/evaluate` | Session |
| GET/PATCH | `/security/anomaly-config`, `/:type` | Session |
| POST | `/security/anomaly-config/:type/reset` | Session |
| GET | `/security/sessions`, `/sessions/stats`, `/sessions/active`, `/sessions/:id` | Session |
| POST | `/security/sessions/:id/reconnect` | Session |
| GET | `/security/users`, `/users/stats`, `/users/:id` | Session |
| PATCH | `/security/users/:id`, `/users/:id/status` | Session |
| GET/PATCH | `/security/servers`, `/servers/:id` | Session |
| GET | `/security/access`, `/users/:id/access` | Session |

### Anomaly List Query Parameters

`page`, `limit` (≤100), `status`, `severity`, `type`, `user_id`, `from`, `to`, `search`, `sort` ∈ {detected_at,severity,status,type}, `order` ∈ {asc,desc}

---

## 13. Appendix B — Data Model Essentials

### `anomaly_config`

Primary key `type` (five enum values). Fields: label, description, detection_note, enabled, threshold_value, threshold_unit, time_window_minutes, uses_time_window, severity, auto_action, default_*, updated_at.

### `anomalies`

id, type→config, severity, status, description, recommended_action, user_id, username, session_id, connection_id, action_taken, detected_at, resolved_at, metadata jsonb, fingerprint UNIQUE.

### `notification_events`

id, event_type, message, context jsonb, created_at — used by HSM rotation/glass-break and breach_attempt audit.

### Enrichment

`user_profiles`, `server_profiles`, `session_metrics`, `kpi_snapshots` — joined onto Guacamole projections.

---

## 14. Appendix C — Traceability (Code)

| Area | Primary paths |
|---|---|
| HSM UI | `Frontend/tb-pam-ui/src/components/AuditDashboard/HsmDashboard/*`, `Dashboard.jsx` |
| HSM API | `Backend/.../services/service.js` (`getHsm*`), `controllers/controller.js`, `routes/index.route.js` |
| Anomalies UI | `Frontend/tb-pam-ui/src/components/Anomalies/**` |
| Anomalies API | `Backend/.../services/analytics.service.js`, `controllers/analytics.controller.js`, `constants/Scripts.js` |
| Schema/seeds | `Backend/.../config/db.js` |
| Nav/RBAC | `Frontend/.../constants/pam_navigation.js`, `constants.js` |

---

*End of FRS — Version 1.0*
