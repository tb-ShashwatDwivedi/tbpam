/**
 * Import-map entry for `react/jsx-runtime` with named jsx/jsxs/Fragment exports.
 */
import jr from "/react@18.3.1/es2022/jsx-runtime.mjs";

const api = jr?.default ?? jr;

export const Fragment = api.Fragment;
export const jsx = api.jsx;
export const jsxs = api.jsxs;

export default api;
