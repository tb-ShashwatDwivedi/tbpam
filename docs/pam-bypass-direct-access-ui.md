# PAM bypass — Direct Access UI reference

This document describes **only the tb-pam-ui frontend** for detecting privileged logins that did not go through tbPAM (often called “PAM bypass”). In the product shell the feature is named **Direct Access**; code lives under `Frontend/tb-pam-ui/src/components/DirectAccess/`.

Backend behaviour, collectors, and correlation rules are out of scope except where the UI calls an API or displays a field.

---

## Product intent (what the UI is for)

Administrators review **host logins** pulled agentlessly from managed assets (SSH on Linux, Security log 4624/4625 on Windows) and see whether each login was:

| User-facing label | Typical `correlation_outcome` | Meaning in copy on the page |
|-------------------|-------------------------------|-----------------------------|
| **PAM access** | `pam_brokered`, `pam_brokered_noise` | Login source IP is the PAM/Guacamole gateway and a brokered session overlaps the correlation window. |
| **Direct access** | `direct_access` | Successful login from another IP (bypass). |
| **Failed** | `suspicious` (labelled “Failed” in UI) | Failed auth that is not treated as PAM noise. |
| *(hidden from table)* | `collector_self` | Collector’s own SSH/WinRM pull; backend excludes these from list queries. |
| **Pending** | `pending` | Not yet correlated; shown as “Pending” if it appears. |

Linux page copy: *“PAM access is an SSH login from the PAM server. A command-line login from another IP is Direct access.”*

Windows page copy: *“PAM access is a logon from the PAM server. A logon from another IP is Direct access.”*

---

## What we ship in the UI (in navigation)

| Nav item | Route | Component | Status |
|----------|-------|-----------|--------|
| Direct Access → **Linux activity** | `/pam/direct-access/linux` | `DirectAccessEvents.jsx` | **Active** — primary Linux bypass activity view. |
| Direct Access → **Windows activity** | `/pam/direct-access/windows` | `DirectAccessWindowsActivity.jsx` | **Active** — same UX pattern as Linux for RDP/WinRM assets. |

Defined in `Frontend/tb-pam-ui/src/constants/pam_navigation.js`:

- Sidebar group: `name: "Direct Access"`, `keyparameter: "DirectAccess"`, icon `DoorOpen`.
- `permissionType: PERMISSION_TYPES.ADMINISTER`, `roles: ADMIN_ROLES`.
- Routes registered in `pamNavigationRoutes` with the same permission.

Users without **ADMINISTER** do not see this section (navigation is filtered by Guacamole system permissions).

---

## What we keep in code but do **not** expose in nav

| Artifact | Purpose | Why kept |
|----------|---------|----------|
| `DirectAccessFindings.jsx` | Read-only findings table (`GET /findings`) | Implemented for ops/debug; product decision: **not** in sidebar. No ack/resolve actions. |
| `DirectAccessFindingsHeaderCells.jsx` | Columns for findings | Used only by findings page. |
| API constants for unused endpoints | `SUMMARY`, `TARGETS`, `RUNS`, `FINDING`, `REPROCESS_CORRELATION`, etc. | Shared `pam_backend_api.js` surface; reserved for future or admin tooling. |

To open findings today you would need a manual route or temporary nav entry — **no route is registered** in `pam_navigation.js`.

---

## What we removed or explicitly do **not** build (UI)

| Removed / out of scope | Notes |
|------------------------|--------|
| **Linux Targets** page | Monitoring toggle, reset log window, per-target health UI — removed; nav is activity-only. |
| **Findings** in sidebar | Findings component exists; not linked. |
| **Ack / Resolve** on findings | Read-only list; backend may still expose `PATCH /findings/:id` — UI does not call it. |
| **Safe** outcome filter | `collector_self` rows are filtered server-side; UI has no “Safe” dropdown option. |
| **Message / log text search** on activity pages current Linux/Windows activity filters use **Source IP** only (≥2 chars sent as `sourceIp`). |
| **Separate “Collect logs” vs “Refresh list”** | Single **Refresh list** button: always runs collect (one asset or all) then reloads table. |
| **Break-glass suppressions** | Not in UI. |
| Legacy paths | `/pam/direct-access/events` and `/pam/direct-access/targets` → redirect to `/pam/direct-access/linux`. |

Windows scheduled-collector banner (`DIRECT_ACCESS_WINDOWS_ENABLED=false`) is **implemented but commented out** in `DirectAccessWindowsActivity.jsx`; config is still fetched via `GET /direct-access/config`.

---

## Source file map

All paths relative to `Frontend/tb-pam-ui/src/components/DirectAccess/`.

| File | Role |
|------|------|
| `DirectAccessEvents.jsx` | Linux activity page (container, filters, export, auto-collect on mount). |
| `DirectAccessWindowsActivity.jsx` | Windows activity page (same layout; RDP assets; no auto-collect-all on mount). |
| `DirectAccessFindings.jsx` | Standalone findings page (not routed). |
| `DirectAccessEventsHeaderCells.jsx` | Linux table columns. |
| `DirectAccessWindowsHeaderCells.jsx` | Windows table columns (+ logon type, event id 4624/4625). |
| `DirectAccessFindingsHeaderCells.jsx` | Findings table columns. |
| `LinuxAssetFilter.jsx` | Searchable asset combobox (shared; `allLabel` prop for Windows). |
| `EventLogDetailModal.jsx` | Modal: metadata, message, raw line, correlation JSON. |
| `useLinuxActivityList.js` | Paginated `GET /events` with `sourceOs=linux`. |
| `useWindowsActivityList.js` | Same with `sourceOs=windows`. |
| `useDirectAccessCollect.js` | `POST /run` or `POST /targets/:id/collect`. |
| `useSshAssetPicker.js` | One-shot `GET /ssh-assets?limit=300`, client-side search. |
| `useRdpAssetPicker.js` | One-shot `GET /rdp-assets?limit=300`. |
| `useEventDetail.js` | Opens modal; `GET /events/:id` for full `raw_line`. |
| `directAccessOutcome.js` | Label + Tailwind colour for outcomes. |
| `directAccessFormatTime.js` | `event_time_display` preferred over parsed `event_time`. |
| `directAccessTableUtils.js` | `resolvePageNumber` for shared `Table` pagination callbacks. |

API path builders: `Frontend/tb-pam-ui/src/constants/pam_backend_api.js` (`DIRECT_ACCESS_*`).

HTTP helpers: `getApiData` / `postApiData` from `utils/api_new.js`.

Shared UI: `@tb/cybersio-platform-shared` — `Table`, `Loader`, `DebouncedSearchBox`.

Export: `utils/export_logs.js` (CSV and PDF via `jspdf` + `jspdf-autotable`).

---

## API endpoints — used vs defined

| Constant | Path | Used by UI |
|----------|------|------------|
| `DIRECT_ACCESS_SSH_ASSETS` | `GET .../ssh-assets` | Linux asset filter |
| `DIRECT_ACCESS_RDP_ASSETS` | `GET .../rdp-assets` | Windows asset filter |
| `DIRECT_ACCESS_EVENTS` | `GET .../events` | Both activity pages + export |
| `DIRECT_ACCESS_EVENT` | `GET .../events/:id` | Detail modal |
| `DIRECT_ACCESS_RUN` | `POST .../run?sourceOs=` | Collect all (scoped OS) |
| `DIRECT_ACCESS_COLLECT_TARGET` | `POST .../targets/:connectionId/collect` | Collect one asset |
| `DIRECT_ACCESS_CONFIG` | `GET .../config` | Windows page only (optional banner; currently commented) |
| `DIRECT_ACCESS_FINDINGS` | `GET .../findings` | `DirectAccessFindings.jsx` only |
| `DIRECT_ACCESS_SUMMARY` | `GET .../summary` | **Not called** |
| `DIRECT_ACCESS_TARGETS` | `GET .../targets` | **Not called** |
| `DIRECT_ACCESS_TARGET` | `GET .../targets/:id` | **Not called** |
| `DIRECT_ACCESS_RUNS` | `GET .../runs` | **Not called** |
| `DIRECT_ACCESS_FINDING` | `GET .../findings/:id` | **Not called** |
| `DIRECT_ACCESS_REPROCESS_CORRELATION` | `POST .../events/reprocess-correlation` | **Not called** |

### Common query parameters (activity list & export)

| Param | Source in UI | Notes |
|-------|----------------|-------|
| `page`, `limit` | List: page 1-based, limit **15**. Export: page 1, limit **2000**. | |
| `outcome` | Dropdown: `all`, `pam_brokered`, `direct_access`, `failed` | `failed` → backend `auth_result = 'failed'`. |
| `interval` | `7d` or `30d` | Passed as `intervalDays` backend-side from string. |
| `sourceIp` | Debounced search; only if trimmed length **≥ 2** | |
| `connectionId` | Asset filter when an asset is selected | Cleared when user picks “All … assets”. |
| `sourceOs` | `linux` or `windows` | **Required** so pages do not mix OS families in one table. |

Findings page (if enabled): `status`, `interval` (`7d` / `30d` / `90d`), `search`, page size **10**, auto-refresh every **60s**.

---

## Linux activity page — behaviour detail

### On first load

1. `useSshAssetPicker` loads up to **300** SSH assets.
2. When loading finishes and `assetCount > 0`, **one** automatic `runCollect(undefined)` runs (all Linux assets). Guarded by `autoCollectedRef` so Strict Mode / `runCollect` identity changes do not double-sweep.
3. If `assetCount === 0`, auto-collect is skipped.
4. `useLinuxActivityList` loads page 0 of stored events in parallel with the above.

On unmount, `cancelCollect()` aborts the **client** HTTP wait only (server collect may continue).

### Header

- Title: **Linux activity**.
- Badges: **Updating…** (list refetch while rows already shown), **Fetching this asset…** / **Fetching all assets…** (collect in flight).
- **Refresh list**: `runCollect(connectionIdRef.current || undefined)` — selected asset or all; disabled while `loading || collecting || exporting`.

### Collect banner (amber)

Shown while `collecting`. Copy differs for single-asset vs all-assets; stresses stored rows stay visible until pull completes.

### Filter bar

| Control | Behaviour |
|---------|-----------|
| **Asset** | `LinuxAssetFilter`: local search over loaded assets; select triggers `applyAsset` → sets `connectionId`, resets page, **immediate collect** for that host. Clear → all assets, no auto-collect on clear. |
| **Source IP** | `DebouncedSearchBox`; resets page on change. |
| **Outcome** | All / PAM access / Direct access / Failed. |
| **Time range** | 7 days / 30 days. |
| **Export format** | CSV or PDF. |
| **Export** | Disabled if `total === 0` or busy. Uses current filters, not current page. Filename base `linux_activity`. Columns in export: `event_time`, `outcome`, `asset`, `os_user`, `source_ip`, `auth`, `message`. |

### Table

- Page size **15**, external pagination, `showColumnSelector={false}`.
- Columns: Event time, Outcome, Asset, OS user (strips `(uid=…)` suffix), Source IP, Auth, View.
- Empty states: no SSH assets in Guacamole; no events for selected asset; no events in range.

### Detail modal

**View** → `useEventDetail`: shows list row immediately, then merges `GET /events/:id`. Linux **raw** block is auth.log text. **Correlation** block if `correlation_detail` is JSON.

---

## Windows activity page — differences from Linux

| Topic | Windows behaviour |
|-------|-------------------|
| Asset API | `rdp-assets`, limit 300 |
| Asset label | `allLabel="All Windows assets"` |
| List hook | `useWindowsActivityList` with `sourceOs: 'windows'` |
| Collect | `sourceOs: 'windows'` on `POST /run` |
| Auto collect on open | **No** — only manual **Refresh list** or picking an asset |
| Config fetch | `GET /direct-access/config`; `windowsEnabled === false` banner is commented out |
| Asset load error | Red banner above table |
| Table columns | Adds **Logon type** (`auth_method`), **Event** (4624/4625 inferred from `auth_result` because list truncates `raw_line`) |
| Export | `windows_activity`; includes `logon_type` instead of `auth` |
| Empty copy | References RDP assets and Security logons |

Collect toasts (via `useDirectAccessCollect`): Windows-specific warnings `invalid_json` (WinRM), `no_lines` for Security log.

---

## Collect hook (`useDirectAccessCollect`) — UI contract

Single-flight: second client invoke → toast *“A collect is already running…”*.

| Target | Endpoint | Client timeout |
|--------|----------|----------------|
| One asset | `POST .../targets/:connectionId/collect` | 180000 ms |
| All assets | `POST .../run?sourceOs=linux|windows` | 600000 ms |

Response handling:

- `busy` → toast error (server collect in progress).
- `skipped` + `advisory_lock` / `already_running_in_process` → informational toast.
- Other `skipped.reason` → error toast with reason.
- Success toasts show inserted counts; all-asset run shows `eventsInserted` and `durationMs`.
- HTTP **409** → *“Collect already in progress”*.
- Client **timeout** → toast that server may still be running; **does not** call `onAfterCollect` (avoids stale empty reload).
- Abort on unmount → silent (abort errors ignored).

After successful collect, `onAfterCollect` reloads the event list (passes `connectionId` override when relevant).

---

## List hooks — loading semantics

Both `useLinuxActivityList` and `useWindowsActivityList`:

- **Stale response guard**: monotonic `requestIdRef`; older responses discarded.
- **No AbortController** on list GET (aborts previously left UI stuck).
- First load: full `loading`; subsequent filter/page changes: `refreshing` while keeping prior rows.
- Connection change: clears rows, shows loading.
- GET timeout **20000** ms.
- Pagination total from `pagination.total` or `pagination.totalRecords`.

---

## Outcome display (`directAccessOutcome.js`)

```text
pam_brokered, pam_brokered_noise → "PAM access" (green)
direct_access → "Direct access" (red)
suspicious → "Failed" (red)   // note: label says Failed, not Suspicious
collector_self → "Safe" (blue) — should not appear in list API results
pending → "Pending"
```

Filter value `failed` is separate: it filters `auth_result = 'failed'`, not the string `suspicious`.

---

## Findings page (code only)

- Title: **Direct Access Findings**; subtitle: logins that did not match a tbPAM-brokered session.
- Filters: search (host, user, reason), status (`open`, `acknowledged`, `resolved`, `false_positive`, `all`), interval up to **90d**.
- Columns: Detected, Type, Severity, Asset, OS user, Source IP, Reason, Status.
- Poll: silent refresh every 60 seconds.
- No row actions, no detail drawer, no link from activity rows.

---

## Permissions and auth

- Routes require `PERMISSION_TYPES.ADMINISTER` and `ADMIN_ROLES`.
- API calls use shared PAM token headers via `api_new.js` (same as rest of admin UI).

---

## Lazy loading

In `pam_navigation.js`:

```javascript
const DirectAccessEvents = lazy(() => import('../components/DirectAccess/DirectAccessEvents.jsx'));
const DirectAccessWindowsActivity = lazy(() => import('../components/DirectAccess/DirectAccessWindowsActivity.jsx'));
```

`DirectAccessFindings` is not lazy-imported anywhere in navigation.

---

## Mental model: user workflow

```mermaid
flowchart LR
  subgraph nav [Sidebar]
    DA[Direct Access]
    L[Linux activity]
    W[Windows activity]
    DA --> L
    DA --> W
  end
  subgraph linux [Linux page]
    A1[Load ssh-assets]
    C1[Auto POST /run linux]
    E1[GET /events sourceOs=linux]
    R1[Refresh list = collect + reload]
    A1 --> C1
    C1 --> E1
    R1 --> E1
  end
  subgraph win [Windows page]
    A2[Load rdp-assets]
    E2[GET /events sourceOs=windows]
    R2[Refresh list = collect + reload]
    A2 --> E2
    R2 --> E2
  end
  L --> linux
  W --> win
```

---

## Related repo docs (not UI-only)

- `docs/direct-access-module-progress.md` — chronological backend + UI changelog.
- `docs/direct-access-linux-windows-tasks.md` — task spec (some items superseded by current UI, e.g. Windows built, Failed filter added, PDF export).

---

## Quick checklist for UI changes

When touching this module:

1. Keep **OS scoping** (`sourceOs`) on every events list and export call.
2. Do not reintroduce per-keystroke asset API search — filter client-side.
3. Preserve single-flight collect + timeout messaging.
4. List queries: avoid aborting in-flight GET on filter change unless you reimplement stale-safe refresh.
5. If adding Findings to nav, confirm product still wants read-only, no PATCH from UI.

*Document generated from tb-pam-ui source as of repository snapshot; backend field names match API responses consumed in components.*
