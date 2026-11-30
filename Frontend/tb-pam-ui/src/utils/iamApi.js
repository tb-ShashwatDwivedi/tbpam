import { getApiData, postApiData, patchApiData, deleteApiData } from './api_new';

/**
 * IAM (identity & access) helpers for the tb-pam backend.
 *
 * Every call goes to the tb-pam backend (`BACKEND_URL` + `/v1/tbpam/roles|profiles|...`),
 * which proxies to the identity service with a service key. The UI is gated by
 * `tbpam.role.*` / `tbpam.permission.*` / `tbpam.profile.*` CRUD keys, not
 * `cybersio.role.read` / `cybersio.permission.read` / `cybersio.profile.read`.
 *
 * tb-pam list envelope:
 *   { status, data: [...], pagination: { totalRecords, totalPages, currentPage, limit } }
 */

export const iamGet = (apiUrl, params = {}) => getApiData(apiUrl, params);
export const iamPost = (apiUrl, data) => postApiData(apiUrl, data);
export const iamPatch = (apiUrl, data) => patchApiData(apiUrl, data);
export const iamDelete = (apiUrl) => deleteApiData(apiUrl);

/**
 * List helper: builds the endpoint from the tb-pam query parameters
 * (page / limit / search / status) and falls back to paging only when the
 * deployment rejects the optional filters.
 */
export const iamGetList = async (buildPath, { page = 0, limit = 15, search = '', status = '' } = {}) => {
    try {
        return await getApiData(buildPath({ page, limit, search, status }));
    } catch {
        return await getApiData(buildPath({ page, limit }));
    }
};

/** Pull the resource out of a tb-pam response (`{ status, data }`). */
export const unwrapData = (response) => {
    if (!response) return null;

    if (response.success === false) {
        const error = new Error(
            response.message?.message ?? response.message ?? response.error?.message ?? 'Request failed'
        );
        error.response = { data: response };
        throw error;
    }

    return response.data ?? response;
};

/**
 * Fetch a single IAM resource by id.
 *
 * `GET /v2/api/roles/{id}` and `GET /v2/api/profiles/{id}` return the full
 * record — embedded permissions / roles / users included — inside the usual
 * tb-pam envelope (`{ status, data }`). `unwrapData` pulls the resource out;
 * the extra unwrapping below tolerates the `{ data: { role } }` /
 * `{ data: { profile } }` variants some deployments use.
 *
 * @param {(id: string) => string} buildPath endpoint builder (e.g. PAM_BACKEND_API.IAM_ROLE)
 * @param {string|number} id resource id
 */
export const iamGetById = async (buildPath, id) => {
    const response = await iamGet(buildPath(id));
    const data = unwrapData(response);

    if (!data || typeof data !== 'object') return null;

    const nested = data.role ?? data.profile;
    const record = nested && typeof nested === 'object' ? nested : data;

    /* Some deployments answer a failure with `{ status: false, message }` and
       no `success` flag. A payload without an id is not a record — report it
       as an error so the UI falls back to the list row instead of rendering a
       broken record. */
    if (record.id === undefined || record.id === null) {
        const message =
            response?.message?.message ??
            response?.message ??
            response?.error?.message ??
            'Resource not found';
        throw new Error(message);
    }

    return record;
};

/** Normalize a tb-pam list payload into `{ items, pagination }`. */
export const normalizeList = (response, fallbackLimit = 15) => {
    const payload = response ?? {};
    const source = payload.data ?? payload;

    let items = [];
    if (Array.isArray(source)) {
        items = source;
    } else if (Array.isArray(source?.items)) {
        items = source.items;
    } else if (Array.isArray(source?.data)) {
        items = source.data;
    } else if (Array.isArray(source?.results)) {
        items = source.results;
    }

    const meta =
        payload.pagination ??
        source?.pagination ??
        (Array.isArray(source) ? null : source) ??
        {};

    const totalItems =
        meta.totalRecords ??
        meta.totalItems ??
        meta.totalCount ??
        meta.total ??
        items.length;

    const limit = meta.limit ?? meta.pageSize ?? fallbackLimit;

    const totalPages =
        meta.totalPages ??
        meta.pageCount ??
        (totalItems ? Math.ceil(totalItems / limit) : 1);

    return {
        items,
        pagination: {
            page: meta.currentPage ?? meta.page ?? 0,
            limit,
            totalItems,
            totalPages: Math.max(Number(totalPages) || 1, 1),
        },
    };
};
