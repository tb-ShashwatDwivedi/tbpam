import React, { Children, useState } from 'react';

// Header component for the accordion tabs
const Header = ({ headerOptions, activeTab, setActiveTab }) => {
    return (
        <div className="flex  mb-4 flex-shrink-0">
            {headerOptions.map((option) => (
                <button
                    key={option.key}
                    onClick={() => setActiveTab(option.key)}
                    className={`px-4 py-2 text-sm font-medium transition-colors dark:text-white cursor-pointer ${
                        activeTab === option.key
                            ? 'theme-text-primary border-b-2 border-blue-500 dark:border-blue-400'
                            : 'theme-text-secondary hover:theme-text-primary hover:theme-bg-tertiary'
                    }`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
};

// Body component for the accordion content
const Body = ({ activeTab, allOptions }) => {
    const activeOption = allOptions.find(option => option.key === activeTab);
    
    if (!activeOption) {
        return (
            <div className="text-center py-8 theme-text-secondary">
                No content available
            </div>
        );
    }

    return (
        <div className="flex-1 min-h-0 overflow-y-auto h-full">
            {activeOption.component()}
        </div>
    );
};

const LinearAccordion = ({ allOptions , children , onTabChange }) => {
    const impValues = allOptions.map((option) => option.key);

    const [activeTab, setActiveTab] = useState(
        impValues.includes(window.location.pathname.split('/').pop()) 
            ? window.location.pathname.split('/').pop() 
            : allOptions[0]["key"]
    );

    const activeTabSetting = (newValue) => {
        setActiveTab(newValue);
        if (onTabChange) onTabChange(newValue);
    };

    return (
        <div className="accordion h-full flex gap-3 flex-col min-h-0">
            <Header 
                headerOptions={allOptions} 
                activeTab={activeTab} 
                setActiveTab={activeTabSetting} 
            />
            {children}
            <Body 
                activeTab={activeTab} 
                allOptions={allOptions} 
            />
        </div>
    );
};

export default LinearAccordion;
