import React from 'react';
import { ChevronRight } from 'lucide-react';
    
  const BreadCrumb = ({breadcrumbItems, navigate}) => {
    return (
        <nav className="flex items-center space-x-2 text-sm">
            {breadcrumbItems.map((item, index) => (
                <React.Fragment key={index}>
                    <button
                        onClick={() => navigate(item.path)}
                        className={`hover:text-blue-600 transition-colors ${
                            index === breadcrumbItems.length - 1 
                                ? 'text-gray-500 cursor-default' 
                                : 'text-blue-600 hover:underline'
                        }`}
                        disabled={index === breadcrumbItems.length - 1}
                    >
                        {item.label}
                    </button>
                    {index < breadcrumbItems.length - 1 && (
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                    )}
                </React.Fragment>
            ))}
        </nav>
    );
};

export default BreadCrumb;