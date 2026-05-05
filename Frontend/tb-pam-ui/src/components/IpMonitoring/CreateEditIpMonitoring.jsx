import React, { useEffect, useState } from "react";
import { Modal, FormInput, FormSelect } from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import { postApiData, patchApiData, putApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const REPUTATION_OPTIONS = [
  { label: "Malicious", value: "malicious" },
  { label: "Clean", value: "clean" },
  // { label: "Suspicious", value: "suspicious" },
];

const CreateEditIpMonitoring = ({
  isOpen,
  setIsOpen,
  isEdit,
  editingRow,
  onSuccess,
}) => {
  const [formData, setFormData] = useState({
    ip_address: "",
    location: "",
    reputation: "",
    score: "1",
    // expiry_date: "",
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && isEdit && editingRow) {
      setFormData({
        ip_address: editingRow.ip_address || "",
        location: editingRow.location || "",
        reputation: editingRow.reputation || "",
        score:
          editingRow.score !== undefined && editingRow.score !== null
            ? String(editingRow.score)
            : "1",
        // expiry_date: editingRow.expiry_date || "",
      });
    } else if (isOpen && !isEdit) {
      setFormData({
        ip_address: "",
        location: "",
        reputation: "",
        score: "1",
        // expiry_date: "",
      });
    }
    if (isOpen) setErrors({});
  }, [isOpen, isEdit, editingRow]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.ip_address?.trim()) {
      newErrors.ip_address = "IP Address is required";
    }
    // if (!formData.location?.trim()) {
    //   newErrors.location = "Location is required";
    // }
    if (!["malicious", "clean"].includes(formData.reputation)) {
      newErrors.reputation = "Reputation is required (Malicious, Clean)";
    }
    const scoreNum = Number(formData.score);
    if (
      formData.score === "" ||
      formData.score === null ||
      formData.score === undefined
    ) 
    {
      newErrors.score = "Score is required";
    }
     else if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      newErrors.score = "Enter a number between 0 and 100";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const scoreNum = Number(formData.score);
      const payload = {
        ip: formData.ip_address.trim(),
        reputation: formData.reputation,
        score: scoreNum,
        source: "threat-intelligence",
      };

      if (isEdit && editingRow?.id) {
        await putApiData(PAM_BACKEND_API.IP_MONITORING_EDIT(editingRow.id), payload);
      } else {
        await postApiData(PAM_BACKEND_API.IP_MONITORING_CREATE, payload);
      }

      toast.success(isEdit ? "IP monitoring updated successfully" : "IP monitoring created successfully");
      onSuccess?.({
        type: isEdit ? "edit" : "create",
        data: isEdit ? { ...payload, ip_address: payload.ip, id: editingRow.id } : { ...payload, ip_address: payload.ip },
      });
      setIsOpen(false);
    } catch (error) {
      console.error("IP monitoring form error:", error);
      toast.error(error?.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setErrors({});
  };

  return (
    <Modal
      title={isEdit ? "Edit IP Monitoring" : "Create IP Monitoring"}
      isOpen={isOpen}
      onClose={handleClose}
      size="md"
    >
      <div className="space-y-4">
        <FormInput
          label="IP Address"
          value={formData.ip_address}
          onChange={(e) => handleChange("ip_address", e.target.value)}
          error={errors.ip_address || ""}
          required
          placeholder="e.g. 192.168.1.1"
          disabled={loading}
        />
        <span className="text-sm text-red-600">{errors.ip_address}</span>
        {/* <FormInput
          label="Location"
          value={formData.location}
          onChange={(e) => handleChange("location", e.target.value)}
          error={errors.location || ""}
          required
          placeholder="e.g. Data Center A"
          disabled={loading}
        /> */}
        <FormSelect
          label="Reputation"
          options={REPUTATION_OPTIONS}
          value={formData.reputation}
          onChange={(e) => handleChange("reputation", e.target.value)}
          error={errors.reputation || ""}
          required
          placeholder="Select reputation (Malicious, Clean)"
          disabled={loading}
        />
        {/* <FormInput
          label="Score"
          type="number"
          value={formData.score}
          onChange={(e) => handleChange("score", e.target.value)}
          error={errors.score || ""}
          required
          placeholder="0–100"
          disabled={loading}
          min={0}
          max={100}
          onWheel={(e) => e.target.blur()}
        />
        <span className="text-sm text-red-600">{errors.score}</span> */}
        {/* <FormInput
          label="Expiry Date"
          type="date"
          value={formData.expiry_date}
          onChange={(e) => handleChange("expiry_date", e.target.value)}
          error={errors.expiry_date || ""}
          required
          disabled={loading}
        /> */}
      </div>
      <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleClose}
          disabled={loading}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? "Saving..." : isEdit ? "Update" : "Create"}
        </button>
      </div>
    </Modal>
  );
};

export default CreateEditIpMonitoring;
