import React from 'react'


function NotFound() {
  
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center space-y-4">
      <div className="text-6xl font-bold theme-text-primary">404</div>
      <div className="text-xl theme-text-secondary">Page not found</div>
      <div className="text-sm theme-text-secondary">The page you are looking for doesn’t exist or has been moved or you don't have access to it.</div>
     
    </div>
  )
}

export default NotFound


