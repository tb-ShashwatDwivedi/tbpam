import React, { useEffect, useState , useRef} from 'react'
import { Loader, Modal, FormInput, FormTextarea, FormMultiSelect, FormRadio } from '@tb/cybersio-platform-shared'
import { getApiData, postApiData, patchApiData } from '../../utils/api_new'
import toast from 'react-hot-toast'
import { PAM_BACKEND_API } from '../../constants/pam_backend_api'
import { validateCreateAccountForm } from "../../validations/createAccountValidation"
import { scrollToFirstError } from '../../utils/scroll_to_error'

const CreateAccount = ({ isOpen, setIsOpen, onSuccess, editAccount, accountDetails=null, setEditAccount=null, isLoading=false, setReload }) => {
    const [processing, setProcessing] = useState(false)
    const [assets, setAssets] = useState([])
    const [showPassword, setShowPassword] = useState(false)
    const [formValues, setFormValues] = useState({
        name: "",
        username: "",
        privileged: "off",
        is_active: "on",
        secret: "",
        secret_type: "password",
        password: "",
        assets: [],
        comment: "",
    })
    const [errors, setErrors] = useState({})
    const fieldRefs = {
        name:useRef(null),
        username: useRef(null),
        password: useRef(null),
        assets: useRef(null)
    }

    useEffect(() => {
        if (editAccount && accountDetails) {
            setFormValues(
                {
                    name: accountDetails?.name || "",
                    username: accountDetails?.username || "",
                    privileged: accountDetails?.privileged ,
                    is_active: accountDetails?.is_active ,
                    secret: accountDetails?.secret || "",
                    assets: accountDetails?.asset?.id || [],
                    comment: accountDetails?.comment || "",
                }
            )
        }
    }, [accountDetails])

    const handleChange = (key, value) => {
        setFormValues({ ...formValues, [key]: value })
    }

    const getAssets = async () => {
        try {
        const response = await getApiData(PAM_BACKEND_API.ASSETS_LIST)
        setAssets(response?.data?.map((item) => ({
            value: item?.id,
            label: item?.name
        })))
        } catch (error) {
            console.log("---------------ERROR WHILE GETTING ASSETS---------------", error)
        }
    }
    useEffect(() => {
        getAssets()
    }, [])

    const handleSubmit = async () => {
        const {errors: validationErrors, isValid} = await validateCreateAccountForm(formValues, editAccount)
        setErrors(validationErrors)
        if(!isValid){
            scrollToFirstError(errors, fieldRefs)
            return;
        }
        try {
            setProcessing(true)
            if (editAccount) {
                await patchApiData(PAM_BACKEND_API.EDIT_ACCOUNT(accountDetails.id), formValues)
            } else {
                await postApiData(PAM_BACKEND_API.CREATE_ACCOUNT, formValues)
            }      
            toast.success(editAccount ? "Account updated successfully" : "Account created successfully")
            setReload && setReload((prev) => !prev)
            setIsOpen(false)
            onSuccess && onSuccess()
            if (editAccount) {
                setEditAccount(false)
            }
        } catch (error) {
            const apiError = error?.response?.data;

            // Field-level validation errors
            if (apiError?.message && typeof apiError.message === "object") {
              const formattedErrors = {};
              Object.keys(apiError.message).forEach((key) => {
                formattedErrors[key] = apiError.message[key][0]; // take first error
              });

              setErrors(formattedErrors);
              scrollToFirstError(formattedErrors, fieldRefs);
              return;
            }
      
      // Generic fallback
        toast.error(editAccount ? "Failed to update account" : "Failed to create account");
        }
        finally {
            setProcessing(false)     
        }
    }
    return (
      <Modal
        isOpen={isOpen}
        onClose={() => {
            if (editAccount) {
              setEditAccount(false);
            }
          setIsOpen(false);
        }}
        title={editAccount ? "Edit Account" : "Create Account"}
      >
        {processing || isLoading ? (
          <Loader />
        ) : (
          <>
            {/* name */}
            <div className="flex flex-col gap-2" ref={fieldRefs.name}>
              <FormInput
                label="Name"
                type="text"
                value={formValues.name}
                onChange={(e) => handleChange("name", e.target.value)}
                required
              />
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.name}
              </span>
            </div>
            {/* username */}
            <div className="flex flex-col gap-2" ref={fieldRefs.username}>
              <FormInput
                label="Username"
                type="text"
                value={formValues.username}
                onChange={(e) => handleChange("username", e.target.value)}
                required
              />
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.username}
              </span>
            </div>
            {/* password */}
            <div className="flex flex-col gap-2" ref={fieldRefs.password}>
              <FormInput
                label={
                    editAccount
                      ? "New Password (leave blank to keep current)"
                      : "Password"
                  }
                type="password"
                showPasswordToggle
                showPassword={showPassword}
                onTogglePassword={() => setShowPassword((prev) => !prev)}
                value={formValues.password}
                onChange={(e) => handleChange("password", e.target.value)}
                required
              />
              <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                {errors.password}
              </span>
            </div>
            <div className="flex gap-8">
              {/* is active */}
              <FormRadio
                label="Is Active"
                options={[
                  { label: "Yes", value: true },
                  { label: "No", value: false },
                ]}
                value={formValues.is_active}
                onChange={(e) => handleChange("is_active", e.target.value === "true")}
              />
              {/* privileged */}
              <FormRadio
                label="Privileged"
                options={[
                  { label: "Yes", value: true },
                  { label: "No", value: false },
                ]}
                value={formValues.privileged}
                onChange={(e) => handleChange("privileged", e.target.value === "true")}
              />
            </div>
            {/* assets */}
            {!editAccount && (
              <div className="flex flex-col gap-2" ref={fieldRefs.assets}>
                <FormMultiSelect
                  label="Assets"
                  options={assets}
                  value={formValues.assets}
                  onChange={(newValue) =>
                    setFormValues((prev) => ({
                      ...prev,
                      assets: newValue || [],
                    }))
                  }
                  required
                />
                <span className="mt-1 block text-sm font-medium text-red-500 dark:text-red-400">
                  {errors.assets}
                </span>
              </div>
            )}
            {/* comment */}
            <FormTextarea
              label="Comment"
              value={formValues.comment}
              onChange={(e) => handleChange("comment", e.target.value)}
            />
            <div className="flex justify-end gap-2 m-2">
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={processing}
              >
                {processing ? "Creating..." : editAccount ? "Update" : "Create"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setIsOpen(false);
                  if (editAccount) setEditAccount(false);
                }}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </Modal>
    );
}

export default CreateAccount