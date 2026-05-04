import React from 'react'

const Skeleton = ({ overlay = false, className = '' }) => {
  const overlayClasses = overlay ? 'absolute inset-0 z-10' : ''
  return (
    <div
      className={`w-full h-full bg-gray-200 dark:bg-gray-700 animate-pulse shadow-inner rounded ${overlayClasses} ${className}`}
    />
  )
}

export default Skeleton