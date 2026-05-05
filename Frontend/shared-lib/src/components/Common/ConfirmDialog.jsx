import React from "react";
import Modal from "./Modal";
import { Spinner } from "@radix-ui/themes";
import { useEffect } from "react";



export default function ConfirmDialog({ open, title, message, onConfirm, onCancel, buttonText = 'Delete', loading, loadingText = 'Deleting...' }) {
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
                <button
                    className="btn btn-danger flex items-center gap-2 justify-center"
                    onClick={onConfirm}
                    disabled={loading}
                >
                    {loading ? (
                        <>
                            <Spinner size="1" />
                            <span>{loadingText}</span>
                        </>
                    ) : (
                        buttonText
                    )}
                </button>
            </div>
        </Modal>
    );
};
