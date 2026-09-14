/**
 * Build a consistent pagination response.
 * @param {object} params
 * @param {number} params.page - Zero-based page index.
 * @param {number} params.limit - Page size.
 * @param {number} params.total - Total number of items across all pages.
 * @returns {{page:number, limit:number, total:number, totalPages:number}}
 */
function createPagination({ page = 0, limit = 10, total = 0 } = {}) {
  const safePage = Number.isFinite(Number(page)) ? Number(page) : 0;
  const safeLimit = Number.isFinite(Number(limit)) ? Number(limit) : 10;
  const safeTotal = Number.isFinite(Number(total)) ? Number(total) : 0;

  const totalPages = safeLimit > 0 ? Math.ceil(safeTotal / safeLimit) : 0;

  return {
    page: safePage,
    limit: safeLimit,
    total: safeTotal,
    totalPages
  };
}

module.exports = { createPagination };

