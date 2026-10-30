import { Loader } from "@tb/cybersio-platform-shared";
import { RefreshCw, ShieldCheck } from "lucide-react";
import AnomalyConfigCard from "./AnomalyConfigCard";
import { ANOMALY_TYPE_META } from "./anomalyConfigConstants";
import { useAnomalyConfig } from "./useAnomalyConfig";

const AnomalyConfiguration = () => {
  const {
    configs,
    loading,
    error,
    savingType,
    resettingType,
    fetchAllConfigs,
    saveConfig,
    resetConfig,
  } = useAnomalyConfig();

  const cards = configs.map((config) => ({
    ...config,
    iconKey: ANOMALY_TYPE_META[config.type]?.icon || "shield-alert",
  }));

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white px-5 py-4 shadow-sm dark:border-slate-700/70 dark:from-[#0f1728] dark:to-[#111827]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-blue-500 dark:text-blue-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Privileged Session Anomaly Detection
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
                {/* Configure detection thresholds and automated responses for each anomaly type. */}
                Configure detection thresholds for each anomaly type.
                Changes apply to all future sessions immediately.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchAllConfigs}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      ) : null}

      {!error && cards.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
          No anomaly configuration found.
        </div>
      ) : (
        <div className="space-y-5">
          {cards.map((config) => (
            <AnomalyConfigCard
              key={config.type}
              config={config}
              saving={savingType === config.type}
              resetting={resettingType === config.type}
              onSave={(draft) => saveConfig(config.type, draft)}
              onReset={() => resetConfig(config.type)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default AnomalyConfiguration;
