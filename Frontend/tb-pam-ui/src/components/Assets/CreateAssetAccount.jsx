import React, { useState } from 'react'
import { Modal, FormInput, FormTextarea, FormRadio, Loader } from '@tb/cybersio-platform-shared'
import toast from 'react-hot-toast'

const CreateAssetAccount = ({ isOpen, setIsOpen, onSuccess, formValues, setFormValues }) => {
    const [processing, setProcessing] = useState(false)
    const [errors, setErrors] = useState({})
    const initialAccount = {
        name: "",
        username: "",
        password: "",
        privileged: "off",
        is_active: "off",
        secret_type: "password",
        push_now: "off",
        comment: "",
    }
    const [account, setAccount] = useState(initialAccount)

    const handleChange = (key, value) => {
        setAccount({ ...account, [key]: value })
        // Clear error for this field when user starts typing
        if (errors[key]) {
            setErrors((prev) => ({ ...prev, [key]: undefined }))
        }
    }

    const validateForm = () => {
        const newErrors = {}
        
        // Validate name is required
        if (!account.name || account.name.trim() === "") {
            newErrors.name = "Name is required"
        }
        
        setErrors(newErrors)
        console.log(newErrors)
        
        if (Object.keys(newErrors).length > 0) {
            const requiredErrors = Object.values(newErrors)
            toast.error(requiredErrors.join(", "))
            return false
        }
        
        return true
    }

    const handleSubmit = async () => {
        // Validate form
        if (!validateForm()) {
            return
        }
        
        try {
            // setProcessing(true)
            const updatedAccounts = [...(formValues.accounts || []), account]
            setFormValues({ ...formValues, accounts: updatedAccounts })
            setAccount(initialAccount)
            setIsOpen(false)
        } catch (error) {
            console.log("---------------ERROR WHILE SUBMITTING FORM VALUES---------------",error)
        }
    }

    return (
        <Modal isOpen={isOpen} onClose={() => {
            setAccount(initialAccount)
            setIsOpen(false)
            onSuccess()
        }} title="Create Account" size="md">
            {processing ? <Loader /> : (
                <>
            <FormInput
                label="Name"
                type="text"
                value={account.name}
                onChange={(e) => handleChange("name", e.target.value)}
                required
            />
            {errors.name && (
                <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                    {errors.name}
                </span>
            )}
            <FormInput
                label="Protocol"
                type="text"
                value={account.username}
                onChange={(e) => handleChange("protocol", e.target.value)}
            />
            <FormRadio
                label="Privileged"
                options={[{ label: "Yes", value: "on" }, { label: "No", value: "off" }]}
                value={account.privileged}
                onChang     e={(e) => handleChange("privileged", e.target.value)}
            />
            <FormInput
                label="Password"
                type="password"
                value={account.password}
                onChange={(e) => handleChange("password", e.target.value)}
            />
            <FormRadio
                label="Push Now"
                options={[{ label: "Yes", value: "on" }, { label: "No", value: "off" }]}
                value={account.push_now}
                onChange={(e) => handleChange("push_now", e.target.value)}
            />
            <FormRadio
                label="Is Active"
                options={[{ label: "Yes", value: "on" }, { label: "No", value: "off" }]}
                value={account.is_active}
                onChange={(e) => handleChange("is_active", e.target.value)}
            />
            <FormTextarea
                label="Comment"
                value={account.comment}
                onChange={(e) => handleChange("comment", e.target.value)}
            />
            <div className='flex justify-end gap-2 m-2'>
                <button className='btn btn-primary' onClick={handleSubmit}>Create</button>
            </div>
            </>
            )}
        </Modal>
    )
}

export default CreateAssetAccount