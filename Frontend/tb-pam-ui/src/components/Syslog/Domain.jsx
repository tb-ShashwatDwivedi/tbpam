import React, { useCallback, useEffect, useState } from "react";
import { Table, Loader, Modal } from "@tb/cybersio-platform-shared";
import toast from "react-hot-toast";
import ConfirmDialog from "../../utils/delete_table_item";
import { DomainHeaderCells } from "./DomainHeaderCells";
import CreateAdConfiguration from "./CreateAdConfiguration";
import { deleteApiData, getApiData } from "../../utils/api_new";
import { PAM_BACKEND_API } from "../../constants/pam_backend_api";

const Domain = () => {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const fetchConfigurations = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await getApiData(PAM_BACKEND_API.AD_CONFIGURATION);
      const rows = Array.isArray(response?.data) ? response.data : [];
      setConfigs(rows);
    } catch (err) {
      console.error("Fetch AD configurations failed:", err);
      const message =
        err?.response?.data?.message ||
        "Failed to load AD configurations. Please try again later.";
      setError(message);
      setConfigs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfigurations();
  }, [fetchConfigurations, reloadKey]);

  const openCreateModal = () => {
    setEditId(null);
    setIsFormOpen(true);
  };

  const openEditModal = (row) => {
    if (!row?.id) return;
    setEditId(row.id);
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    setIsFormOpen(false);
    setEditId(null);
  };

  const onDeleteClick = (id, name) => {
    setPendingDelete({ id, name });
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!pendingDelete?.id) return;

    try {
      const response = await deleteApiData(
        PAM_BACKEND_API.AD_CONFIGURATION_BY_ID(pendingDelete.id),
      );
      toast.success(
        response?.message || "AD configuration deleted successfully",
      );
      setReloadKey((key) => key + 1);
      setDeleteDialogOpen(false);
      setPendingDelete(null);
    } catch (err) {
      console.error("Delete AD configuration failed:", err);
      toast.error(
        err?.response?.data?.message ||
          "Failed to delete AD configuration",
      );
    }
  };

  const handleFormSuccess = () => {
    setReloadKey((key) => key + 1);
    closeFormModal();
  };

  const hasConfig = configs.length > 0;
  const existingConfig = configs[0] ?? null;

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-700 dark:text-white">
            Domain
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Manage Active Directory integration for tbPAM
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!loading && (
            hasConfig ? (
              <button
                type="button"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium whitespace-nowrap"
                onClick={() => openEditModal(existingConfig)}
              >
                Edit
              </button>
            ) : (
              <button
                type="button"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium whitespace-nowrap"
                onClick={openCreateModal}
              >
                Add Domain
              </button>
            )
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader />
        </div>
      ) : error ? (
        <div className="text-red-500 text-center py-8 text-sm">{error}</div>
      ) : configs.length === 0 ? (
        <div className="text-center py-12 text-sm text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
          No AD configurations found.
        </div>
      ) : (
        <Table
          data={configs}
          columns={DomainHeaderCells(onDeleteClick)}
          pagination
          max={10}
          showColumnSelector={false}
        />
      )}

      <Modal
        isOpen={isFormOpen}
        onClose={closeFormModal}
        title={editId ? "Edit AD Configuration" : "Add AD Configuration"}
        size="lg"
      >
        <CreateAdConfiguration
          key={editId ?? "create"}
          editId={editId}
          onSuccess={handleFormSuccess}
        />
      </Modal>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete AD Configuration"
        message={
          pendingDelete?.name
            ? `Are you sure you want to delete "${pendingDelete.name}"? This removes the database record only and does not revert the applied configuration.`
            : "Are you sure you want to delete this AD configuration?"
        }
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setPendingDelete(null);
        }}
      />
    </>
  );
};

export default Domain;
