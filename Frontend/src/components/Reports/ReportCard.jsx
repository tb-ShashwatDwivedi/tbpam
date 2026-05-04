import { Card } from '@tb/cybersio-platform-shared'
import GenerateModal from './GenerateModal'
import { useState } from 'react'

const ReportCard = ({ logo, title, description, buttonText = 'Generate' }) => {
    const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false)
    return (
         <Card className='w-3/4 p-8'>     
            <div
                className="h-12 w-12 rounded-lg flex items-center justify-center mb-4
             bg-gradient-to-r from-blue-200 to-indigo-100 dark:from-blue-900/40 dark:to-indigo-900/40 text-blue-600 dark:text-blue-600 "
            >
                {logo}
            </div>

            <div className='text-xl font-semibold text-gray-900 dark:text-gray-100 mb-1'>{title}</div>
            <p className='text-md text-gray-500 dark:text-gray-300 mb-4'>{description}</p>
            <button
                onClick={() => setIsGenerateModalOpen(true)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-lg font-medium"
            >
                {buttonText}
             </button>    
             <GenerateModal 
                isOpen={isGenerateModalOpen}
                onClose={() => setIsGenerateModalOpen(false)}
                onGenerate={(payload) => {
                    // TODO: hook backend generate once ready
                    console.log('Generate report payload:', payload)
                }}
             />
         </Card>
    )
}

export default ReportCard