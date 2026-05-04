import React, { useEffect, useState } from 'react'
import { FormInput, FormSelect, FormTextarea } from '@tb/cybersio-platform-shared'

const Selector = ({formValues, setFormValues, hostDetails}) => {

    const [SelectorValue, setSelectorValue] = useState(
        {
            autofill: "disabled",
            script: "",
            username_selector: "",
            password_selector: "",
            submit_selector: "",
        }
    )

    useEffect(() => {
        if(hostDetails){
            setSelectorValue(hostDetails?.selector || {
                autofill: hostDetails?.autofill?.value || "disabled",
                script: hostDetails?.script || "",
                username_selector: hostDetails?.username_selector || "",
                password_selector: hostDetails?.password_selector || "",
                submit_selector: hostDetails?.submit_selector || "",
            })
        }
    }, [hostDetails])

    const handleChange = (key, value) => {
        setSelectorValue({ ...SelectorValue, [key]: value })
        setFormValues({ ...formValues, [key]: value })
    }
    
    return (
        <div className='mb-4'>
            <FormSelect
                label="Selector"
                options={[{ label: "Disabled", value: "disabled" }, { label: "Basic", value: "basic" }, { label: "Script", value: "script" }]}
                value={SelectorValue.autofill}
                onChange={(e) => handleChange("autofill", e.target.value)}
            />

            {SelectorValue.autofill === "basic" && (
                <div className='flex flex-row gap-2 mt-4'>
                    <FormInput
                        label="Username Selector"
                        type="text"
                        placeholder='name=username'
                        value={SelectorValue.username_selector}
                        onChange={(e) => handleChange("username_selector", e.target.value)}
                    />
                    <FormInput
                        label="Password Selector"
                        type="text"
                        placeholder='name=password'
                        value={SelectorValue.password_selector}
                        onChange={(e) => handleChange("password_selector", e.target.value)}
                    />
                    <FormInput
                        label="Submit Selector"
                        type="text"
                        placeholder='id=login_button'
                        value={SelectorValue.submit_selector}
                        onChange={(e) => handleChange("submit_selector", e.target.value)}
                    />
                </div>
            )}

            {SelectorValue.autofill === "script" && (
                <div>
                    <FormTextarea
                        label="Script"
                        className='text-sm text-green-500'
                        placeholder='Enter your script here'
                        value={SelectorValue.script}
                        onChange={(e) => handleChange("script", e.target.value)}
                    />
                    {SelectorValue.script && (
                        <div className="text-sm mb-4">
                            {(() => {
                                try {
                                    const parsed = JSON.parse(SelectorValue.script)

                                    if (Array.isArray(parsed) && parsed.every(item => typeof item === "object" && item !== null && !Array.isArray(item))) {
                                        return <h1 className="text-green-500">Valid JSON array of objects</h1>
                                    } else {
                                        return <h1 className="text-red-500">JSON must be an array of objects</h1>
                                    }
                                } catch (e) {
                                    return <h1 className="text-red-500">Invalid JSON</h1>
                                }
                            })()}
                        </div>
                    )}

                </div>
            )}
        </div>
    )
}

export default Selector