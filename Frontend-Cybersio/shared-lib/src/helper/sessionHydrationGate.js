import axios from "axios";

const HYDRATION_ALLOWLIST = [
  "/api/auth/current-user",
  "/config.json",
  "/microfrontends.json",
];

let isHydrating = false;
let hydrationDonePromise = Promise.resolve();
let resolveHydrationDone = null;
let axiosGateInstalled = false;

const getRequestUrl = (config) => {
  const base = config?.baseURL || "";
  const path = config?.url || "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path}`;
};

export const isHydrationAllowedRequest = (config) => {
  if (config?.skipSessionHydration) return true;
  const url = getRequestUrl(config);
  return HYDRATION_ALLOWLIST.some((segment) => url.includes(segment));
};

export const beginSessionHydration = () => {
  if (isHydrating) return;
  isHydrating = true;
  hydrationDonePromise = new Promise((resolve) => {
    resolveHydrationDone = resolve;
  });
};

export const endSessionHydration = () => {
  if (!isHydrating) return;
  isHydrating = false;
  if (resolveHydrationDone) {
    resolveHydrationDone();
    resolveHydrationDone = null;
  }
};

export const isSessionHydrating = () => isHydrating;

export const waitUntilSessionHydrated = async (config) => {
  if (!isHydrating || isHydrationAllowedRequest(config)) return;
  await hydrationDonePromise;
};

export const installAxiosSessionHydrationGate = () => {
  if (axiosGateInstalled) return;
  axiosGateInstalled = true;

  axios.interceptors.request.use(
    async (config) => {
      await waitUntilSessionHydrated(config);
      return config;
    },
    (error) => Promise.reject(error)
  );
};

installAxiosSessionHydrationGate();
