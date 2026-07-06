import { getApiData } from "./api_new";
import { PAM_BACKEND_API } from "../constants/pam_backend_api";

let cachedPromise = null;

export const resolveCoreUrl = async () => {
  if (!cachedPromise) {
    cachedPromise = getApiData(PAM_BACKEND_API.RESOLVE_CORE_URL)
      .then((res) => {
        const payload = res?.data ?? res;
        const coreUrl = payload?.coreUrl || "";
        const recordingUrl = payload?.recording_url || "";

        if (!coreUrl && !recordingUrl) {
          throw new Error("Core URL not available");
        }

        return {
          coreUrl,
          recordingUrl,
          coreId: payload?.coreId || "",
          coreBaseUrl: payload?.coreBaseUrl || "",
        };
      })
      .catch((error) => {
        cachedPromise = null;
        throw error;
      });
  }

  return cachedPromise;
};
