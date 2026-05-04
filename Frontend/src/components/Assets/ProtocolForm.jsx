import { FormSelect, FormInput } from '@tb/cybersio-platform-shared';


const ProtocolForm = ({type=null, protocol, handleProtocolUpdate=null, isAdd=false, setAddProtocolModalOpen=null, setProtocols=null, protocolOptions=[] }) => {
    
    return (
        <>  
            {/* protocol name, port, remove */}
            <div className='flex flex-row gap-4'>
                <FormSelect
                    className='mb-4 w-1/2'
                    label="Protocol Name"
                    options={protocolOptions}
                    value={protocol?.name}
                    onChange={(e) => handleProtocolUpdate(protocol?.name, "updatename", e.target.value, isAdd)}
                />
                <FormInput
                    className='mb-4'
                    label="Port"
                    type="number" value={protocol?.port}
                    onWheel={(e) => e.target.blur()}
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
export default ProtocolForm;
