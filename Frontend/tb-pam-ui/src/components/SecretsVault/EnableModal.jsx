import React, { useState } from "react";
import { X } from "lucide-react";
import axios from "axios";
import toast from "react-hot-toast";
import { postApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const EnableMethodModal = ({ isOpen, onClose }) => {
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    syslogName: "",
    protocol: "udp",
    host: "",
    port: "",
  });

  if (!isOpen) return null;

  const handleChange = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleCreateSyslog = async () => {
    const payload = {
      syslogName: formData.syslogName.trim(),
      protocol: formData.protocol,
      host: formData.host.trim(),
      port: formData.port,
    };

    if (!payload.syslogName || !payload.host || !payload.port) {
      toast.error("All fields are required");
      return;
    }

    try {
      setLoading(true);

     const res = await postApiData(PAM_BACKEND_API.CREATE_SECRET_ENGINE,payload)
// console.log(res)
      toast.success("Syslog created successfully");
      onClose();
    } catch (error) {
      console.error("Create syslog error:", error);

      const message =
        error?.response?.data?.message ||
        "Failed to create syslog";

      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 dark:bg-black/70"
        onClick={onClose}
      />

      {/* Modal */}
      <div
        className="relative w-full max-w-lg p-6 rounded-xl shadow-xl
          bg-white text-slate-900
          dark:bg-slate-900 dark:text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold">
            Enable Authentication Method
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600
              dark:text-slate-300 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <div className="space-y-5">
          {/* Syslog Name */}
          <div>
            <label className="block text-sm font-medium mb-1
              text-slate-700 dark:text-slate-300">
              Syslog Name
            </label>
            <input
              type="text"
              value={formData.syslogName}
              onChange={(e) => handleChange("syslogName", e.target.value)}
              className="w-full rounded-lg border px-4 py-2
                bg-white text-slate-900 border-slate-300
                dark:bg-slate-800 dark:text-white dark:border-slate-700
                focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Protocol */}
          <div>
            <label className="block text-sm font-medium mb-1
              text-slate-700 dark:text-slate-300">
              Protocol
            </label>
            <select
              value={formData.protocol}
              onChange={(e) => handleChange("protocol", e.target.value)}
              className="w-full rounded-lg border px-4 py-2
                bg-white text-slate-900 border-slate-300
                dark:bg-slate-800 dark:text-white dark:border-slate-700
                focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="udp">UDP</option>
              <option value="tcp">TCP</option>
            </select>
          </div>

          {/* Host */}
          <div>
            <label className="block text-sm font-medium mb-1
              text-slate-700 dark:text-slate-300">
              Host
            </label>
            <input
              type="text"
              value={formData.host}
              onChange={(e) => handleChange("host", e.target.value)}
              className="w-full rounded-lg border px-4 py-2
                bg-white text-slate-900 border-slate-300
                dark:bg-slate-800 dark:text-white dark:border-slate-700
                focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Port */}
          <div>
            <label className="block text-sm font-medium mb-1
              text-slate-700 dark:text-slate-300">
              Port
            </label>
            <input
              type="number"
              value={formData.port}
              onChange={(e) => handleChange("port", e.target.value)}
              onWheel={(e) => e.target.blur()}
              className="w-full rounded-lg border px-4 py-2
                bg-white text-slate-900 border-slate-300
                dark:bg-slate-800 dark:text-white dark:border-slate-700
                focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 mt-8">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2 rounded-lg border
              border-slate-300 text-slate-700 hover:bg-slate-50
              dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={handleCreateSyslog}
            disabled={loading}
            className="px-5 py-2 rounded-lg bg-blue-600 text-white
              hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? "Creating..." : "Enable Method"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EnableMethodModal;
