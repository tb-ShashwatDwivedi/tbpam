import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getApiData, patchApiData, postApiData } from "../../../utils/api_new";
import { PAM_BACKEND_API } from "../../../constants/pam_backend_api";
import {
  buildAnomalyPatchPayload,
  getApiErrorMessage,
  normalizeAnomalyConfig,
  validateAnomalyDraft,
} from "./anomalyConfigUtils";

const extractConfigList = (response) => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data.map(normalizeAnomalyConfig) : [];
};

const extractConfigItem = (response) => {
  const data = response?.data ?? response;
  return normalizeAnomalyConfig(data);
};

export const useAnomalyConfig = () => {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingType, setSavingType] = useState("");
  const [resettingType, setResettingType] = useState("");

  const fetchAllConfigs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getApiData(PAM_BACKEND_API.ANOMALY_CONFIG_LIST);
      setConfigs(extractConfigList(response));
    } catch (err) {
      console.error("Failed to load anomaly configuration:", err);
      const message = getApiErrorMessage(
        err,
        "Failed to load anomaly configuration. Please try again later.",
      );
      setError(message);
      setConfigs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllConfigs();
  }, [fetchAllConfigs]);

  const updateConfigInList = useCallback((updated) => {
    setConfigs((prev) =>
      prev.map((item) => (item.type === updated.type ? updated : item)),
    );
  }, []);

  const fetchConfigByType = useCallback(async (type) => {
    const response = await getApiData(PAM_BACKEND_API.ANOMALY_CONFIG_BY_TYPE(type));
    return extractConfigItem(response);
  }, []);

  const saveConfig = useCallback(
    async (type, draft) => {
      const validationError = validateAnomalyDraft(draft);
      if (validationError) {
        toast.error(validationError);
        return null;
      }

      try {
        setSavingType(type);
        const response = await patchApiData(
          PAM_BACKEND_API.ANOMALY_CONFIG_BY_TYPE(type),
          buildAnomalyPatchPayload(draft),
        );
        const updated = extractConfigItem(response);
        updateConfigInList(updated);
        toast.success(response?.message || "Anomaly configuration updated successfully");
        return updated;
      } catch (err) {
        console.error(`Failed to update anomaly config (${type}):`, err);
        toast.error(
          getApiErrorMessage(err, "Failed to update anomaly configuration"),
        );
        return null;
      } finally {
        setSavingType("");
      }
    },
    [updateConfigInList],
  );

  const resetConfig = useCallback(
    async (type) => {
      try {
        setResettingType(type);
        const response = await postApiData(
          PAM_BACKEND_API.ANOMALY_CONFIG_RESET(type),
          {},
        );
        const refreshed = await fetchConfigByType(type);
        updateConfigInList(refreshed);
        toast.success(response?.message || "Anomaly configuration reset to defaults");
        return refreshed;
      } catch (err) {
        console.error(`Failed to reset anomaly config (${type}):`, err);
        toast.error(
          getApiErrorMessage(err, "Failed to reset anomaly configuration"),
        );
        return null;
      } finally {
        setResettingType("");
      }
    },
    [fetchConfigByType, updateConfigInList],
  );

  return {
    configs,
    loading,
    error,
    savingType,
    resettingType,
    fetchAllConfigs,
    saveConfig,
    resetConfig,
  };
};
