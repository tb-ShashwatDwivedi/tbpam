export default function GridItem({ children, className = "", title = "" }) {
    return (
      <div
        className={`rounded-lg border p-4 shadow-sm 
                    bg-gray-200 border-gray-300 text-gray-900
                    dark:bg-gray-800 dark:border-gray-700 dark:text-gray-100
                    transition-all duration-200 ease-in-out
                    hover:border-gray-400 dark:hover:border-gray-600 hover:shadow-md
                    ${className}`}
      >
        <div className="flex justify-between">
            <div className='text-lg font-bold text-gray-900 dark:text-gray-100 mb-2'>{title}</div>
        </div>
        {children}
      </div>
    );
  }
  