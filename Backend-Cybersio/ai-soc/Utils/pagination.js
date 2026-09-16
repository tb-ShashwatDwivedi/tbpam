const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 100;

/**
 * Parse and clamp page/limit query params for offset pagination.
 * @param {{ page?: string|number, limit?: string|number }} query
 * @returns {{ page: number, limit: number, from: number }}
 */
function parsePagination(query = {}) {
    const rawPage = Number.parseInt(query.page, 10);
    const rawLimit = Number.parseInt(query.limit, 10);

    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : DEFAULT_PAGE;
    let limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : DEFAULT_LIMIT;
    if (limit > MAX_LIMIT) {
        limit = MAX_LIMIT;
    }

    return {
        page,
        limit,
        from: (page - 1) * limit
    };
}

/**
 * Build pagination metadata for API responses.
 * @param {number} page
 * @param {number} limit
 * @param {number} total
 * @returns {{ page: number, limit: number, total: number, totalPages: number }}
 */
function buildPaginationMeta(page, limit, total) {
    const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
    return {
        page,
        limit,
        total: safeTotal,
        totalPages: safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit)
    };
}

module.exports = {
    DEFAULT_PAGE,
    DEFAULT_LIMIT,
    MAX_LIMIT,
    parsePagination,
    buildPaginationMeta
};
