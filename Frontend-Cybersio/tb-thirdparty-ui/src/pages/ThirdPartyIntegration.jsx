import React, { useEffect } from 'react'
import { FormInput, Modal, ConfirmDialog } from '@tb/cybersio-platform-shared';
import { useState } from 'react';
import IntegrationCard from './GetThirdPartyIntegration';
import toast from 'react-hot-toast';
import { deleteData, getData, postData, putData } from '../components/api/fetchApi';
import { API } from '../components/api/main';
function ThirdPartyIntegration() {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        url: '',
    });
    const [pendingDelete, setPendingDelete] = useState(null);
    const [refreshTrigger, setRefreshTrigger] = useState(false);
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [getDataLoading, setGetDataLoading] = useState(false);
    const [dataList, setDataList] = useState([])
    const handleModalOpen = () => {
        setIsModalOpen(true); 
    }
    const handleModalClose = () => {
        setIsModalOpen(false);
        setFormData({
            name: '',
            url: '',
        });
        setIsEditing(false);
    }
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setLoading(true);
            const res = isEditing
                ? await putData(`${API.thirdParty}/${formData.id}`, formData)
                : await postData(API.thirdParty, formData);

            console.log("res", res);
            if (res.status === 200 || res.status === 201) {
                toast.success(isEditing ? "Updated successfully" : "Saved successfully");
                handleModalClose();
                setRefreshTrigger(prev => !prev);
            }


        } catch (error) {
            toast.error(error.response.data.error || error.message || "Something went wrong");
            console.log(error);
        } finally {
            setLoading(false);
        }
    }


    useEffect(() => {
        const fetchData = async () => {
            try {
                setGetDataLoading(true);
                const res = await getData(API.thirdParty);
                console.log("Fetched Data", res);
                setDataList(res || []);
            } catch (error) {
                console.log("error", error);
                toast.error(error.response.data.message || error.message || "Something went wrong");
            } finally {
                setGetDataLoading(false);
            }
        }
        fetchData();

    }, [refreshTrigger])
    const handleEdit = (item) => {
        setFormData({
            id: item.id,
            name: item.name,
            url: item.url,
        });
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const handleDelete = (item) => {
        setPendingDelete(item);
        setIsConfirmDeleteOpen(true);
    }
    const handleDeleteConfirm = async() => {
        // console.log("Delete Confirm", pendingDelete);
        try {
            setLoading(true);
            const res = await deleteData(`${API.thirdParty}`, pendingDelete.id);
            if (res.status === 200) {
                toast.success(res?.data?.message ||"Deleted successfully");
                setRefreshTrigger(prev => !prev);
            }
        } catch (error) {
            toast.error(error.response.data.message || error.message || "Something went wrong");
            console.log("error" , error);
        }finally{
            setIsConfirmDeleteOpen(false);
            setPendingDelete(null);
            setLoading(false);
        }
    }
    return (
        <>
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold theme-text-primary">
                        Third Party
                    </h1>
                    <p className="text-sm theme-text-secondary">
                        Manage third party integrations
                    </p>
                </div>

                <button className="btn btn-primary" onClick={handleModalOpen}>
                    Add New
                </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-4">
                {dataList.map((item) => (
                    <IntegrationCard
                        key={item.id}
                        name={item.name}
                        url={item.url}
                        onEdit={() => handleEdit(item)}
                        onDelete={() => handleDelete(item)}
                    />
                ))}
            </div>
            <Modal isOpen={isModalOpen} onClose={handleModalClose}
                title={isEditing ? "Edit" : "Add New "} size="md">
                <form action="" onSubmit={handleSubmit} className="flex flex-col gap-2">
                    <FormInput
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        label="Name"
                        type="text"
                        required
                        placeholder="Enter Name"
                        size="sm"
                    />
                    <FormInput
                        value={formData.url}
                        onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                        label="URL"
                        type="text"
                        required
                        placeholder="Enter URL"
                        size="sm"

                    />
                    <div className="flex justify-end gap-2">
                        <button className="btn btn-danger" type="button" onClick={handleModalClose}>Cancel</button>
                        <button className="btn btn-primary" type="submit" disabled={loading || !formData.name || !formData.url}>{loading ? "Saving..." : isEditing ? "Update" : "Save"}</button>
                    </div>
                </form>
            </Modal>
            <ConfirmDialog
                open={isConfirmDeleteOpen}
                loading={loading} loadingText="Deleting..."
                onCancel={() => setIsConfirmDeleteOpen(false)}
                onConfirm={handleDeleteConfirm}
                // onConfirm={handleDeleteConfirm}
                title="Delete"
                message="Are you sure you want to delete this URL?"
            />
        </>
    );
}

export default ThirdPartyIntegration;