import { FormSelect, FormInput } from '@tb/cybersio-platform-shared';
import { useState } from 'react';

const protocolOptions = [
    {
        label: "SSH",
        value: "ssh"
    },

    {
        label: "SFTP",
        value: "sftp"
    },

    {
        label: "FTP",
        value: "ftp"
    },
    {
        label: "TELNET",
        value: "telnet"
    },
    {
        label: "VNC",
        value: "vnc"
    },
    {
        label: "RDP",
        value: "rdp"
    },
    {
        label: "HTTP",
        value: "http"
    },
]

const ProtocolForm = ({type=null, protocol, handleProtocolUpdate=null, isAdd=false, setAddProtocolModalOpen=null, setProtocols=null }) => {
    const databaseProtocolOptions = [{
        label: protocol.name,
        value: protocol.name
    }]
    return (
        <>  
            {/* protocol name, port, remove */}
            <div className='flex flex-row gap-4'>
                <FormSelect
                    className='mb-4'
                    label="Protocol Name"
                    options={type==="database" ? databaseProtocolOptions:protocolOptions}
                    value={protocol?.name}
                    onChange={(e) => handleProtocolUpdate(protocol?.name, "updatename", e.target.value, isAdd)}
                />
                <FormInput
                    className='mb-4'
                    label="Port"
                    type="number" value={protocol?.port}
                    onChange={(e) => handleProtocolUpdate(protocol?.name, "update", parseInt(e.target.value))}
                />
                {type!=="database" && <button
                    className='btn btn-sm btn-error'
                    onClick={() => { 
                        if(isAdd){
                            setAddProtocolModalOpen(false)
                        }else{
                            handleProtocolUpdate(protocol?.name, "remove")
                        }
                    }}
                >
                    Remove
                </button>}
            </div>
        </>
    )
}

export default ProtocolForm