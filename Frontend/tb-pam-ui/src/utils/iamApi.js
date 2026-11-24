import { getApiData, postApiData, patchApiData, deleteApiData } from './api_new';

/**
 * IAM (identity & access) helpers for the tb-pam backend.
 *
 * Every call goes to the tb-pam backend (`BACKEND_URL` + `/v1/tbpam/iam/...`),
 * which proxies to the CyberSIO identity service — the UI never talks to the
 * IAM service directly.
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
