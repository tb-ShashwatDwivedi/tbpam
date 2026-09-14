/**
 * Import-map entry for `react-dom`: named exports from default-only vendor bundle.
 */
import ReactDOM from "/react-dom@18.3.1/es2022/react-dom.mjs";

export default ReactDOM;

export const {
  __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED,
  createPortal,
  createRoot,
  findDOMNode,
  flushSync,
  hydrate,
  hydrateRoot,
  render,
  unmountComponentAtNode,
  unstable_batchedUpdates,
  unstable_renderSubtreeIntoContainer,
  version,
} = ReactDOM;
