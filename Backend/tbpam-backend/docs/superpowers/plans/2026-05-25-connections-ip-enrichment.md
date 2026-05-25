# Connections IP Enrichment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a top-level `ip` field to each item returned by `service.connections()` using Guacamole's `hostname` connection parameter, without changing the rest of the `/connections` response shape.

**Architecture:** Keep the route and controller unchanged. In `service.connections()`, keep the existing Guacamole fetch and pagination behavior, then enrich only the current page of connections with one batched DB lookup against `guacamole_connection_parameter` for `parameter_name = 'hostname'`. Missing hostname rows should produce `ip: null`.

**Tech Stack:** Node.js, Jest, PostgreSQL, existing service helpers

---

### Task 1: Add a regression test for connection IP enrichment

**Files:**
- Modify: `__tests__/services/service.test.js`
- Test: `__tests__/services/service.test.js`

- [ ] **Step 1: Write the failing test**

```javascript
it('should attach top-level ip to paginated connections from hostname parameters', async () => {
  const token = 'test-token';

  getHelperFunction.mockResolvedValueOnce({
    status: 200,
    data: [
      { identifier: '133', name: 'asset-1', protocol: 'ssh' },
      { identifier: '209', name: 'asset-2', protocol: 'rdp' },
      { identifier: '999', name: 'asset-3', protocol: 'ssh' },
    ],
  });

  query.mockResolvedValueOnce({
    rows: [
      { connection_id: 133, hostname: '192.168.0.19' },
      { connection_id: 209, hostname: '192.168.0.20' },
    ],
  });

  const result = await service.connections({ token, page: 0, limit: 2, search: '' });

  expect(result.status).toBe(200);
  expect(result.data).toEqual([
    { identifier: '133', name: 'asset-1', protocol: 'ssh', ip: '192.168.0.19' },
    { identifier: '209', name: 'asset-2', protocol: 'rdp', ip: '192.168.0.20' },
  ]);
  expect(result.pagination.totalRecords).toBe(3);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- --runInBand __tests__/services/service.test.js`
Expected: FAIL because `service.connections()` does not yet attach `ip`.

### Task 2: Implement batched IP enrichment in the connections service

**Files:**
- Modify: `src/constants/Scripts.js`
- Modify: `src/services/service.js`
- Test: `__tests__/services/service.test.js`

- [ ] **Step 1: Add a batched SQL helper**

```javascript
GET_CONNECTION_IPS_BY_IDS: `
    SELECT connection_id,
           TRIM(parameter_value) AS hostname
    FROM guacamole_connection_parameter
    WHERE parameter_name = 'hostname'
      AND connection_id = ANY($1::int[])
`,
```

- [ ] **Step 2: Implement minimal enrichment after pagination**

```javascript
const paginated = paginationHelper({
  data: connectionsArray,
  page,
  limit,
  search,
  searchable: ['name', 'identifier', 'protocol'],
});

const connectionIds = paginated.data
  .map((item) => Number(item.identifier))
  .filter(Number.isInteger);

const ipByConnectionId = new Map();

if (connectionIds.length > 0) {
  const result = await query(script.GET_CONNECTION_IPS_BY_IDS, [connectionIds]);
  result.rows.forEach((row) => {
    ipByConnectionId.set(String(row.connection_id), row.hostname || null);
  });
}

return {
  status: 200,
  ...paginated,
  data: paginated.data.map((item) => ({
    ...item,
    ip: ipByConnectionId.get(String(item.identifier)) ?? null,
  })),
};
```

- [ ] **Step 3: Run test to verify it passes**

Run: `npm test -- --runInBand __tests__/services/service.test.js`
Expected: PASS including the new `connections` regression test.

### Task 3: Verify touched files

**Files:**
- Modify: `src/constants/Scripts.js`
- Modify: `src/services/service.js`
- Modify: `__tests__/services/service.test.js`

- [ ] **Step 1: Run focused lint/test verification**

Run: `npm test -- --runInBand __tests__/services/service.test.js`
Expected: PASS

- [ ] **Step 2: Check editor diagnostics**

Run Cursor lints for:
- `src/constants/Scripts.js`
- `src/services/service.js`
- `__tests__/services/service.test.js`
