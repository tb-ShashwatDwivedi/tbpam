import { deleteApiData, patchApiData } from "./api_new.js";
import React from "react";
import { Modal } from "@tb/cybersio-platform-shared";
import { toast } from "react-hot-toast";

export default function ConfirmDialog({ open, title, message, onConfirm, onCancel }) {

  if (!open) return null;
  return (
    <Modal
      isOpen={open}
      onClose={onCancel}
      title={title}
      size="sm"
    >
      <div className="flex flex-col gap-4">
        <p className="mt-2 text-gray-700 dark:text-gray-300 text-center">{message}</p>
      </div>
      <div className="flex justify-end gap-2 mt-6 m-2">
        <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn btn-danger" onClick={onConfirm}>Delete</button>
      </div>
    </Modal>
  );
};

export const handleDeleteRow = async (id, endpoint, options = {}) => {
  const {
    onSuccess,
    successMessage = "Deleted successfully!",
    errorMessage = "Failed to delete. Please try again.",
  } = options;

  try {
    const response = await deleteApiData(`${endpoint}`);
    toast.success(successMessage);

    if (onSuccess) onSuccess(response);
  } catch (error) {
    toast.error(errorMessage);
  }

};
export const handleDeletePatch = async (id, endpoint, options = {}) => {
  const {
    onSuccess,
    successMessage = "Deleted successfully!",
    errorMessage = "Failed to delete. Please try again.",
  } = options;

  try {
    await patchApiData(`${endpoint}`);
    toast.success(successMessage);

    if (onSuccess) onSuccess();
  } catch (error) {
    toast.error(errorMessage);
  }

};
