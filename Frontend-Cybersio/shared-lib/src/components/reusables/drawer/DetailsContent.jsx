import React from 'react';
import { Copy, Check } from 'lucide-react';
import LinearAccordion from '../../Common/LinearAccordion';


// Component for Table View
const TableView = ({ selectedData }) => {

    const flattenObject = (obj, prefix = '') => {
        const flattened = {};

        Object.keys(obj).forEach(key => {
            const newKey = prefix ? `${prefix}.${key}` : key;

            if (obj[key] !== null && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
                // Recursively flatten nested objects
                Object.assign(flattened, flattenObject(obj[key], newKey));
            } else {
                // Add the flattened key-value pair
                flattened[newKey] = obj[key];
            }
        });

        return flattened;
    };

    const renderValue = (value) => {
        if (value === null || value === undefined) {
            return (
                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                    N/A
                </span>
            );
        }

        if (typeof value === 'boolean') {
            return (
                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${value
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200'
                        : 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200'
                    }`}>
                    {value ? 'True' : 'False'}
                </span>
            );
        }

        if (Array.isArray(value)) {
            if (value.length === 0) {
                return null;
            }

            return (
                <div>
                    {value.map((item, index) => (
                        <div
                            key={index}
                            className="font-mono text-sm theme-text-secondary mb-1 last:mb-0"
                        >
                            {typeof item === 'object' && item !== null
                                ? JSON.stringify(item)
                                : String(item)
                            }
                            {index < value.length - 1 && ','}
                        </div>
                    ))}
                </div>
            );
        }

        return (
            <span className="font-mono text-sm theme-text-secondary">
                {String(value)}
            </span>
        );
    };

    const formatFieldName = (fieldName) => {
        return fieldName
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, str => str.toUpperCase())
            .trim();
    };

    // Count properties and flatten the selectedData object
    const flattenedData = selectedData ? flattenObject(selectedData) : {};
    
    // Filter out empty arrays from the flattened data
    const filteredData = Object.fromEntries(
        Object.entries(flattenedData).filter(([key, value]) => {
            // Remove entries where value is an empty array
            return !(Array.isArray(value) && value.length === 0);
        })
    );

    return (
        <div className="h-full flex flex-col">
            {selectedData ? (
                <div className="theme-bg-tertiary p-4 rounded-lg border theme-border-primary font-mono text-sm overflow-y-auto scrollbar-hide min-h-0 flex-1 mx-4 mb-4" style={{ maxHeight: 'calc(100vh - 150px)' }}>
                    {Object.entries(filteredData).map(([key, value], index) => (
                        <React.Fragment key={key}>
                            <div className="grid grid-cols-[250px_1fr] gap-6 mb-4 last:mb-0 items-start">
                                <div className="theme-text-secondary font-bold font-mono break-words leading-relaxed">
                                    {formatFieldName(key)}:
                                </div>
                                <div>
                                    {renderValue(value)}
                                </div>
                            </div>
                            {index < Object.entries(filteredData).length - 1 && (
                                <hr className="m-2 border-gray-200 dark:border-gray-600" />
                            )}
                        </React.Fragment>
                    ))}
                    {/* Add some extra content to ensure scrolling */}
                    {Array.from({ length: 2 }, (_, i) => (
                        <div key={i} className="p-2 rounded m-2">
                          
                        </div>
                    ))}

                </div>
            ) : (
                <div className="theme-text-secondary text-center py-8">
                    No data available
                </div>
            )}
        </div>
    );
};

// Component for JSON View
const JsonView = ({ selectedData }) => {
    const [copied, setCopied] = React.useState(false);

    const copyToClipboard = () => {
        const jsonString = JSON.stringify(selectedData, null, 2);
        navigator.clipboard.writeText(jsonString).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000); // Reset after 2 seconds
        });
    };

    return (
        <div className="h-full flex flex-col">
            <div className="flex justify-between items-center mb-4 relative p-4">
                {/* Copy Success Popup */}
                {/* {copied && (
                    <div className="absolute  left-10 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-3 py-2 rounded-md shadow-lg border border-green-200 dark:border-green-700 text-sm font-medium animate-in slide-in-from-top-2 duration-200">
                        Copied!
                    </div>
                )} */}

                <button
                    onClick={copyToClipboard}
                    className={`p-2 rounded-md transition-colors ${copied
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                            : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600'
                        }`}
                    title={copied ? "Copied!" : "Copy JSON"}
                    disabled={copied}
                >
                    {copied ? (
                        <Check className="w-4 h-4 text-green-700 dark:text-green-300" />
                    ) : (
                        <Copy className="w-4 h-4 theme-text-secondary cursor-pointer" />
                    )}
                </button>
            </div>

            {selectedData ? (
                <div className="theme-bg-tertiary rounded-lg border theme-border-primary font-mono text-sm overflow-y-auto scrollbar-hide min-h-0 flex-1 mx-4 mb-4" style={{ maxHeight: 'calc(100vh - 150px)' }}>
                    <pre className="m-0 whitespace-pre-wrap leading-relaxed theme-text-secondary p-4">
                        {JSON.stringify(selectedData, null, 2)}
                    </pre>

                    {/* Add some extra content to ensure scrolling */}
                    {Array.from({ length: 4 }, (_, i) => (
                        <div key={i} className="p-2 rounded m-2">
                            <p className="text-xs ">
                               
                            </p>
                        </div>
                    ))}


                </div>
            ) : (
                <div className="theme-text-secondary text-center py-8">
                    No data available
                </div>
            )}


        </div>
    );
};



const DetailsContent = ({ selectedId, selectedData, onClose, showTableView = true }) => {
    // Define accordion options
     const allOptions = [
    ...(showTableView
      ? [{
          id: 1,
          key: 'table',
          label: 'Table View',
          component: () => <TableView selectedData={selectedData} />
        }]
      : []),

    {
      id: 2,
      key: 'json',
      label: 'JSON View',
      component: () => <JsonView selectedData={selectedData} />
    }
  ];
    return (
        <LinearAccordion allOptions={allOptions} />
    );
};

export default DetailsContent;
