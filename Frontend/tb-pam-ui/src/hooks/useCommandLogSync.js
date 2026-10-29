import { useEffect } from "react";
import { postApiData } from "../utils/api_new.js";
import { PAM_BACKEND_API } from "../constants/pam_backend_api.js";

const DEFAULT_INTERVAL_MS = 30_000;

/**
 * Pulls command logs from the PAM core (SSH file sync) into command_logs, then refreshes the table.
 * guacd may also insert into PostgreSQL directly; refresh still picks up those rows.
 */
export function useCommandLogSync(onRefresh, intervalMs = DEFAULT_INTERVAL_MS) {
  useEffect(() => {
    let cancelled = false;

    const runSync = () => {
      postApiData(PAM_BACKEND_API.SYNC_COMMAND_LOGS, {})
        .catch(() => {})
        .finally(() => {
          if (!cancelled && typeof onRefresh === "function") {
            onRefresh();
          }
        });
    };

    runSync();
    const timer = setInterval(runSync, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [onRefresh, intervalMs]);
}
