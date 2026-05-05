import React from 'react'

const Loader = () => {
    return (
        <div className="p-8">
            <div className="flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                <span className="ml-2 theme-text-secondary">Loading...</span>
            </div>
        </div>
    )
}

export default Loader