import React, { useEffect, useMemo, useState } from 'react';

// Header component for the accordion tabs
const Header = ({ headerOptions, activeTab, setActiveTab }) => {
    return (
        <div className="flex mb-4 flex-shrink-0 gap-1 overflow-x-auto">
            {headerOptions.map((option) => (
                <button
                    key={option.key}
                    onClick={() => setActiveTab(option.key)}
                    className={`px-3 sm:px-4 py-2 text-sm font-medium transition-colors dark:text-white cursor-pointer whitespace-nowrap ${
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
const Body = ({ activeTab, allOptions, bodyClassName = '' }) => {
    const activeOption = allOptions.find(option => option.key === activeTab);
    
    if (!activeOption) {
        return (
            <div className="text-center py-8 theme-text-secondary">
                No content available
            </div>
        );
    }

    return (
        <div className={`flex-1 min-h-0 overflow-y-auto h-full ${bodyClassName}`.trim()}>
            {activeOption.component()}
        </div>
    );
};

const LinearAccordion = ({ allOptions, children, onTabChange, activeTab, setActiveTab, bodyClassName }) => {
    const impValues = useMemo(() => allOptions.map((option) => option.key), [allOptions]);

    const getDefaultTab = () => {
        const fromPath = window.location.pathname.split('/').pop();
        return impValues.includes(fromPath) ? fromPath : allOptions?.[0]?.key;
    };

    const [internalActiveTab, setInternalActiveTab] = useState(getDefaultTab);
    const isControlled = typeof activeTab !== "undefined";
    const currentActiveTab = isControlled ? activeTab : internalActiveTab;

    useEffect(() => {
        if (!isControlled && !impValues.includes(internalActiveTab)) {
            setInternalActiveTab(getDefaultTab());
        }
    }, [allOptions, impValues, internalActiveTab, isControlled]);

    const activeTabSetting = (newValue) => {
        if (isControlled) {
            setActiveTab && setActiveTab(newValue);
        } else {
            setInternalActiveTab(newValue);
        }
        if (onTabChange) onTabChange(newValue);
    };

    return (
        <div className="accordion h-full flex gap-3 flex-col min-h-0">
            <Header 
                headerOptions={allOptions} 
                activeTab={currentActiveTab} 
                setActiveTab={activeTabSetting} 
            />
            {children}
            <Body 
                activeTab={currentActiveTab} 
                allOptions={allOptions} 
                bodyClassName={bodyClassName}
            />
        </div>
    );
};

export default LinearAccordion;
