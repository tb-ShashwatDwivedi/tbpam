// Function to recursively extract all nested properties from mapping
const extractNestedProperties = (properties, prefix = '') => {
    const fields = [];
    
    Object.keys(properties).forEach(key => {
        const currentPath = prefix ? `${prefix}.${key}` : key;
        
        if (properties[key].properties) {
            // If it has nested properties, recursively extract them
            fields.push(...extractNestedProperties(properties[key].properties, currentPath));
        } else {
            // If it's a leaf property, add it to the fields array
            fields.push(currentPath);
        }
    });
    
    return fields;
};

// Helper function to safely get nested value from an object by path (strict)
const getNestedValue = (obj, path) => {
    if (!obj || !path) return undefined;
    const pathParts = path.split('.');
    let current = obj;
    for (const part of pathParts) {
        if (current === null || current === undefined) return undefined;
        current = current[part];
    }
    return current;
};

// Extract value for a field path with flexible nested matching
const extractStrictValueFromRow = (row, fieldPath) => {
    const searchLocations = [
        row,
        row?._source,
        row?.fields,
        row?.data,
        row?.source,
        row?.log,
        row?.event
    ];
    
    // For nested paths (more than 1 part), try both full path and path without first part
    const pathParts = fieldPath.split('.');
    const pathsToTry = [fieldPath];
    
    // If it's a nested path (e.g., 'data.os.name'), also try without first part ('os.name')
    if (pathParts.length > 1) {
        const shortPath = pathParts.slice(1).join('.');
        pathsToTry.push(shortPath);
    }
    
    for (const location of searchLocations) {
        if (!location) continue;
        
        for (const path of pathsToTry) {
            const value = getNestedValue(location, path);
            if (value !== undefined && value !== null) {
                return value;
            }
        }
    }
    
    return undefined;
};

export const genrateHeaderCells = (mapping , type) => {
    // Extract all nested properties from the mapping
    const allFields = type==='default' ? extractNestedProperties(mapping[0].properties) : mapping;
    
    // Create header cells for each field
    return allFields.map(field => ({
        field,
        headerName: field, // Use the full field path as header name
        flex: 1,
        renderCell: (params) => {
            // Extract value with flexible nested matching
            let value = extractStrictValueFromRow(params.row, field);
            
            // Handle special cases for better display
            if (value !== null && value !== undefined) {
                // Format dates
                if (field.includes('timestamp') && typeof value === 'string') {
                    try {
                        const date = new Date(value);
                        if (!isNaN(date.getTime())) {
                            return date.toLocaleString('en-GB', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                                hour12: false
                            });
                        }
                    } catch (e) {
                        // If date parsing fails, return original value
                    }
                }
                
                // Truncate long strings
                if (typeof value === 'string' && value.length > 100) {
                    return value.substring(0, 100) + '...';
                }
                
                // Handle arrays
                if (Array.isArray(value)) {
                    return value.join(', ');
                }
                
                // Handle objects
                if (typeof value === 'object' && value !== null) {
                    return JSON.stringify(value);
                }
            }
            
            return value !== undefined && value !== null ? value : '-';
        }
    }));
};
