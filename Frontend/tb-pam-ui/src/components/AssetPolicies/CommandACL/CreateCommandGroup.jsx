import React, { useState, useEffect } from 'react'
import {
  Modal,
  FormSelect,
  FormInput,
  FormTextarea,
  Loader
} from '@tb/cybersio-platform-shared'
import { postApiData, putApiData } from '../../../utils/api_new'
import toast from "react-hot-toast";
import { PAM_BACKEND_API } from '../../../constants/pam_backend_api'

const CreateCommandGroup = ({
  isOpen,
  setIsOpen,
  setReload,
  commandGroupInfo = null,
  isEdit = false,
  proccessing = false
}) => {

  const [processing, setProcessing] = useState(false)

  const [formValues, setFormValues] = useState({
    commandGroupName: "",
    description: "",
    status: "enabled",
    command_list: [],
  })
  const [commandInput, setCommandInput] = useState("")
  const [commandGroupNameError, setCommandGroupNameError] = useState("")

  useEffect(() => {
    if (isEdit && commandGroupInfo) {
      console.log(isEdit, commandGroupInfo)
      const commandList = commandGroupInfo?.command_list ?? commandGroupInfo?.commandList ?? []
      const rawStatus = commandGroupInfo?.status
      const statusValue =
        typeof rawStatus === "boolean"
          ? rawStatus
            ? "enabled"
            : "disabled"
          : rawStatus || "enabled"
      setFormValues({
        commandGroupName:
          commandGroupInfo?.group_name ??
          commandGroupInfo?.commandGroupName ??
          "",
        description:
          commandGroupInfo?.group_description ??
          commandGroupInfo?.description ??
          "",
        status: statusValue,
        command_list: Array.isArray(commandList) ? commandList : [],
      })
    }
  }, [commandGroupInfo, isEdit])

  const handleChange = (key, value) => {
    setFormValues(prev => ({ ...prev, [key]: value }))
    if (key === "commandGroupName") setCommandGroupNameError("")
  }

  const addCommand = () => {
    const trimmed = commandInput?.trim?.()
    if (!trimmed) return
    if (formValues.command_list.includes(trimmed)) {
      setCommandInput("")
      return
    }
    setFormValues(prev => ({
      ...prev,
      command_list: [...prev.command_list, trimmed],
    }))
    setCommandInput("")
  }

  const removeCommand = (cmd) => {
    setFormValues(prev => ({
      ...prev,
      command_list: prev.command_list.filter((c) => c !== cmd),
    }))
  }

  const getBackendPayload = () => ({
    group_name: formValues.commandGroupName?.trim?.() ?? "",
    group_description: formValues.description?.trim?.() ?? "",
    status: formValues.status === "enabled",
    command_list: Array.isArray(formValues.command_list) ? formValues.command_list : [],
  })

  const handleSubmit = async () => {
    const name = formValues.commandGroupName?.trim?.()
    if (!name) {
      setCommandGroupNameError("Command group name is required")
      return
    }
    setCommandGroupNameError("")
    try {
      setProcessing(true)
      const payload = getBackendPayload()

      if (isEdit) {
        await putApiData(
          PAM_BACKEND_API.EDIT_COMMAND_GROUP(commandGroupInfo?.id),
          payload
        )
      } else {
        await postApiData(
          PAM_BACKEND_API.CREATE_COMMAND_GROUP,
          payload
        )
      }

      toast.success(
        isEdit
          ? "Command Group Updated Successfully"
          : "Command Group Created Successfully"
      )

    } catch (error) {
      const data = error?.response?.data;
      const apiMessage =
        typeof data?.message === "string"
          ? data.message
          : Array.isArray(data?.message?.errors) && data.message.errors[0]
            ? data.message.errors[0]
            : null;
      toast.error(
        apiMessage ||
          (isEdit
            ? "Failed to update command group"
            : "Failed to create command group")
      );
    } finally {
      setIsOpen(false);
      setReload && setReload((prev) => !prev);
      setProcessing(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit Command Group" : "Create Command Group"}
      isOpen={isOpen}
      onClose={() => setIsOpen(false)}
    >
      {proccessing ? (
        <Loader />
      ) : (
        <>
          <FormInput
            label="Command Group Name"
            value={formValues.commandGroupName}
            onChange={(e) =>
              handleChange("commandGroupName", e.target.value)
            }
            required
            error={commandGroupNameError}
            disabled={isEdit}
            helpText={isEdit ? "Command group name cannot be edited" : ""}
          />
          <span className='text-sm text-red-500'>{commandGroupNameError}</span>

          <FormTextarea
            label="Description"
            value={formValues.description}
            onChange={(e) =>
              handleChange("description", e.target.value)
            }
            rows={5}
          />

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Command List
            </label>
            <div className="flex gap-2 flex-wrap items-center">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCommand())}
                placeholder="Type command and press Enter or Add"
                className="flex-1 min-w-[180px] px-3 py-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
              />
              <button
                type="button"
                onClick={addCommand}
                className="btn btn-secondary text-sm shrink-0 p-2"
              >
                Add
              </button>
            </div>
            {formValues.command_list?.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {formValues.command_list.map((cmd) => (
                  <span
                    key={cmd}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800"
                  >
                    {cmd}
                    <button
                      type="button"
                      onClick={() => removeCommand(cmd)}
                      className="ml-1 hover:text-red-600 dark:hover:text-red-400 focus:outline-none"
                      aria-label={`Remove ${cmd}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <FormSelect
            label="Status"
            options={[
              { value: "enabled", label: "Enabled" },
              { value: "disabled", label: "Disabled" }
            ]}
            value={formValues.status}
            onChange={(e) =>
              handleChange("status", e.target.value)
            }
          />

          <div className='flex justify-end mt-2 gap-2'>
            <button
              className='btn btn-primary'
              onClick={handleSubmit}
              disabled={processing}
            >
              {isEdit ? "Update" : "Create"}
            </button>

            <button
              className='btn btn-secondary'
              onClick={() => setIsOpen(false)}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

export default CreateCommandGroup
