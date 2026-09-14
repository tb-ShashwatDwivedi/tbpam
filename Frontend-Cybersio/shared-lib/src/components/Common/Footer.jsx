import React from 'react'

function Footer() {
    return (
        <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
                © {new Date().getFullYear()}, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
        </div>
    )
}

export default Footer