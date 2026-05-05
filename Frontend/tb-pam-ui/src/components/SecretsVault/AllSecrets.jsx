import React, { useEffect, useState } from "react";
import {
  Lock,
  Unlock,
  Shield,
  Server,
  HardDrive,
  Activity,
  CheckCircle,
} from "lucide-react";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";
import { getApiData } from "../../utils/api_new";

const AllSecrets = () => {
  const [vaultStatus, setVaultStatus] = useState(null);
  const [haStatus, setHaStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasStats, setHasStats] = useState(null);

  useEffect(() => {
    const fetchVaultData = async () => {
      try {
        const [healthRes, haRes,hasStats] = await Promise.all([
          getApiData(PAM_BACKEND_API.HEALTH_STATUS),
          getApiData(PAM_BACKEND_API.HA_STATUS),
          getApiData(PAM_BACKEND_API.VAULT_STATS)
        ]);

        setVaultStatus(healthRes.data);
        setHasStats(hasStats);
        setHaStatus(haRes);
        
      } catch (error) {
        console.error("Failed to fetch vault status", error);
      } finally {
        setLoading(false);
      }
    };

    fetchVaultData();
  }, []);

  if (loading) {
    return (
      <div className="p-8 text-gray-500 dark:text-gray-400">
        Loading vault status...
      </div>
    );
  }

  return (
    <div className="p-8 min-h-screen">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
          Vault Dashboard
        </h1>
        <p className="text-lg text-gray-500 dark:text-gray-400 mt-2">
          Monitor and manage your privileged access vault
        </p>
      </div>

      {/* Top Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
        {/* Vault Status */}
        <div className="lg:col-span-2 rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-red-100 rounded-lg">
                {vaultStatus?.sealed ? (
                  <Lock className="w-6 h-6 text-red-600" />
                ) : (
                  <Unlock className="w-6 h-6 text-green-600" />
                )}
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-700 dark:text-white">
                  Vault Status
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {vaultStatus?.sealed ? "Sealed and secured" : "Unsealed"}
                </p>
              </div>
            </div>

            {vaultStatus?.sealed && (
              <button className="px-6 py-2 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700">
                Unlock Vault
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <StatusCard
              icon={<Shield className="w-4 h-4" />}
              label="Status"
              value={vaultStatus?.sealed ? "Locked" : "Unlocked"}
            />
            <StatusCard
              icon={<Lock className="w-4 h-4" />}
              label="Sealed"
              value={vaultStatus?.sealed ? "Yes" : "No"}
            />
            <StatusCard
              icon={<HardDrive className="w-4 h-4" />}
              label="Storage"
              value={vaultStatus?.storage_type ?? "—"}
            />
            <StatusCard
              icon={<CheckCircle className="w-4 h-4" />}
              label="Initialized"
              value={vaultStatus?.initialized ? "Yes" : "No"}
            />
          </div>
        </div>

        {/* HA Status */}
        <div className="rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Server className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-700 dark:text-white">
                HA Status
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                High Availability
              </p>
            </div>
          </div>

          <div className="rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-slate-600" />
              <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                HA Mode
              </span>
            </div>
            <p className="text-lg font-semibold text-gray-500 dark:text-gray-400">
              {haStatus ? "Enabled" : "Disabled"}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          icon={<Shield className="w-6 h-6 text-blue-600" />}
          bg="bg-blue-100"
          value={(hasStats?.data?.sec_engines_count - 2) ?? 0}
          label="Secrets Engines"
        />
        <StatCard
          icon={<Lock className="w-6 h-6 text-green-600" />}
          bg="bg-green-100"
          value={hasStats?.data?.auth_methods_count ?? 0}
          label="Auth Methods"
        />
        <StatCard
          icon={<Server className="w-6 h-6 text-amber-600" />}
          bg="bg-amber-100"
          value={hasStats?.data?.acl_policies_count ?? 0}
          label="Policies"
        />
        <StatCard
          icon={<Activity className="w-6 h-6 text-rose-600" />}
          bg="bg-rose-100"
          value={vaultStatus?.active_tokens ?? 0}
          label="Active Tokens"
        />
      </div>
    </div>
  );
};

/* ---------------- Helper Components ---------------- */

const StatusCard = ({ icon, label, value }) => (
  <div className="rounded-lg p-4">
    <div className="flex items-center gap-2 mb-2 text-gray-500 dark:text-gray-400">
      {icon}
      <span className="text-sm font-medium">{label}</span>
    </div>
    <p className="text-lg font-semibold">{value}</p>
  </div>
);

const StatCard = ({ icon, bg, value, label }) => (
  <div className="rounded-xl shadow-sm border border-slate-200 p-6">
    <div className={`p-3 ${bg} rounded-lg w-fit mb-4`}>{icon}</div>
    <h3 className="text-3xl font-bold text-gray-500 dark:text-gray-400 mb-1">
      {value}
    </h3>
    <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
  </div>
);

export default AllSecrets;
