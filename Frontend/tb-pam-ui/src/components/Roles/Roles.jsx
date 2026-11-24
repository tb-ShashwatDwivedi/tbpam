import React, { useState } from 'react';
import useIamMeta from '../../hooks/useIamMeta';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import { Plus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import SelectField from '../Common/SelectField';
import { RoleHeaderCells } from './RoleHeaderCells';
import RoleModal from './RoleModal';
import RoleDetailModal from './RoleDetailModal';
import ConfirmDialog from '../../utils/delete_table_item';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamDelete } from '../../utils/iamApi';
import { parseErrorMessage } from '../../utils/errorHandler';
import { findPamProduct, PAM_PRODUCT_CODE } from '../../utils/iamFormat';

const STATUS_OPTIONS = [
    { value: '', label: 'All status' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
];

const Roles = () => {
    const { products, loading: productsLoading } = useIamMeta();
    const pamProductId = findPamProduct(products)?.id || '';
    const [searchQuery, setSearchQuery] = useState('');
    const [status, setStatus] = useState('');
    const [reload, setReload] = useState(false);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState(null);

    const [detailOpen, setDetailOpen] = useState(false);
    const [viewingRole, setViewingRole] = useState(null);

    const [deleteOpen, setDeleteOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);

    const openEditModal = (role) => {
        setDetailOpen(false);
        setEditingRole(role);
        setModalOpen(true);
    };

    const onDeleteClick = (role) => {
        setDetailOpen(false);
        setPendingDelete(role);
        setDeleteOpen(true);
    };

    const confirmDelete = async () => {
        if (!pendingDelete) return;

        try {
            await iamDelete(PAM_BACKEND_API.IAM_ROLE(pendingDelete.id));
            toast.success('Role deleted successfully');
            setReload((prev) => !prev);
        } catch (err) {
            toast.error(parseErrorMessage(err, 'Failed to delete role'));
        } finally {
            setDeleteOpen(false);
            setPendingDelete(null);
        }
    };

    return (
        <>
            <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="w-full lg:w-1/3">
                    <h1 className="mb-1 text-3xl font-bold text-gray-700 dark:text-white">Roles</h1>
                    <p className="text-lg text-gray-500 dark:text-gray-400">
                        Manage tbPAM roles and their permissions.
                    </p>
                </div>

                <div className="flex w-full flex-row items-start justify-end gap-2 lg:w-2/3">
                    <div className="w-64">
                        <DebouncedSearchBox setSearchQuery={setSearchQuery} placeholder="Search roles..." />
                    </div>
                    <div className="w-44">
                        <SelectField
                            options={STATUS_OPTIONS}
                            value={status}
                            onChange={(event) => setStatus(event.target.value)}
                        />
                    </div>
                    <button
                        onClick={() => {
                            setEditingRole(null);
                            setModalOpen(true);
                        }}
                        className="table-buttons gap-2"
                    >
                        <Plus className="h-4 w-4" />
                        Create Role
                    </button>
                </div>
            </div>

            {pamProductId ? (
            <Table
                apiEndpoint={PAM_BACKEND_API.IAM_ROLES}
                extraParams={{ product: PAM_PRODUCT_CODE, productId: pamProductId, ...(status ? { status } : {}) }}
                columns={RoleHeaderCells(
                    (role) => {
                        setViewingRole(role);
                        setDetailOpen(true);
                    },
                    openEditModal,
                    onDeleteClick
                )}
                pagination
                showColumnSelector={false}
                searchQuery={searchQuery}
                refreshTrigger={reload}
                max={15}
            />
            ) : (
                <p className="text-sm text-gray-500">{productsLoading ? 'Loading…' : 'tbPAM product was not found.'}</p>
            )}

            {modalOpen && (
                <RoleModal
                    isOpen={modalOpen}
                    onClose={() => {
                        setModalOpen(false);
                        setEditingRole(null);
                    }}
                    role={editingRole}
                    onSuccess={() => setReload((prev) => !prev)}
                />
            )}

            {detailOpen && viewingRole && (
                <RoleDetailModal
                    isOpen={detailOpen}
                    onClose={() => setDetailOpen(false)}
                    role={viewingRole}
                    onEdit={openEditModal}
                    onDelete={onDeleteClick}
                />
            )}

            <ConfirmDialog
                open={deleteOpen}
                title="Delete Role"
                message={`Do you want to delete role ${pendingDelete?.name ?? ''}? This action cannot be undone.`}
                onConfirm={confirmDelete}
                onCancel={() => {
                    setDeleteOpen(false);
                    setPendingDelete(null);
                }}
            />
        </>
    );
};

export default Roles;
