import React, { useState } from 'react';
import useIamMeta from '../../hooks/useIamMeta';
import { DebouncedSearchBox, Table } from '@tb/cybersio-platform-shared';
import { Plus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { ProfileHeaderCells } from './ProfileHeaderCells';
import ProfileModal from './ProfileModal';
import ProfileDetailModal from './ProfileDetailModal';
import ConfirmDialog from '../../utils/delete_table_item';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';
import { iamDelete } from '../../utils/iamApi';
import { parseErrorMessage } from '../../utils/errorHandler';
import { findPamProduct, PAM_PRODUCT_CODE } from '../../utils/iamFormat';

const Profiles = () => {
    const { products, loading: productsLoading } = useIamMeta();
    const pamProductId = findPamProduct(products)?.id || '';
    const [searchQuery, setSearchQuery] = useState('');
    const [reload, setReload] = useState(false);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingProfile, setEditingProfile] = useState(null);

    const [detailOpen, setDetailOpen] = useState(false);
    const [viewingProfile, setViewingProfile] = useState(null);

    const [deleteOpen, setDeleteOpen] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);

    const openEditModal = (profile) => {
        setDetailOpen(false);
        setEditingProfile(profile);
        setModalOpen(true);
    };

    const onDeleteClick = (profile) => {
        setDetailOpen(false);
        setPendingDelete(profile);
        setDeleteOpen(true);
    };

    const confirmDelete = async () => {
        if (!pendingDelete) return;

        try {
            await iamDelete(PAM_BACKEND_API.IAM_PROFILE(pendingDelete.id));
            toast.success('Profile deleted successfully');
            setReload((prev) => !prev);
        } catch (err) {
            toast.error(parseErrorMessage(err, 'Failed to delete profile'));
        } finally {
            setDeleteOpen(false);
            setPendingDelete(null);
        }
    };

    return (
        <>
            <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="w-full lg:w-1/3">
                    <h1 className="mb-1 text-3xl font-bold text-gray-700 dark:text-white">Profile</h1>
                    <p className="text-lg text-gray-500 dark:text-gray-400">
                        Bundle tbPAM roles and users into a reusable access profile.
                    </p>
                </div>

                <div className="flex w-full flex-row items-start justify-end gap-2 lg:w-2/3">
                    <div className="w-64">
                        <DebouncedSearchBox
                            setSearchQuery={setSearchQuery}
                            placeholder="Search profiles..."
                        />
                    </div>
                    <button
                        onClick={() => {
                            setEditingProfile(null);
                            setModalOpen(true);
                        }}
                        className="table-buttons gap-2"
                    >
                        <Plus className="h-4 w-4" />
                        Create Profile
                    </button>
                </div>
            </div>

            {pamProductId ? (
            <Table
                apiEndpoint={PAM_BACKEND_API.IAM_PROFILES}
                extraParams={{ product: PAM_PRODUCT_CODE, productId: pamProductId }}
                columns={ProfileHeaderCells(
                    (profile) => {
                        setViewingProfile(profile);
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
                <ProfileModal
                    isOpen={modalOpen}
                    onClose={() => {
                        setModalOpen(false);
                        setEditingProfile(null);
                    }}
                    profile={editingProfile}
                    onSuccess={() => setReload((prev) => !prev)}
                />
            )}

            {detailOpen && viewingProfile && (
                <ProfileDetailModal
                    isOpen={detailOpen}
                    onClose={() => setDetailOpen(false)}
                    profile={viewingProfile}
                    onEdit={openEditModal}
                    onDelete={onDeleteClick}
                />
            )}

            <ConfirmDialog
                open={deleteOpen}
                title="Delete Profile"
                message={`Do you want to delete profile ${pendingDelete?.name ?? ''}? This action cannot be undone.`}
                onConfirm={confirmDelete}
                onCancel={() => {
                    setDeleteOpen(false);
                    setPendingDelete(null);
                }}
            />
        </>
    );
};

export default Profiles;
