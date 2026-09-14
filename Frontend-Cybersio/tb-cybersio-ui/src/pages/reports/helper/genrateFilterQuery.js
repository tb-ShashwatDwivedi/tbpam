import { genrateHeaderCells } from './genrateHeaderCell';
import { getFieldType } from './getFieldType';
import { mapping } from './mapping';

// Operator mapping for different field types
export const operatorMap = {
    keyword: ["is", "is not", "is one of", "is not one of", "exists", "does not exists"],
    text: ["is", "is not", "exists", "does not exists", "is one of", "is not one of"],
    integer: ["is", "is not", "is one of", "is not one of", "is between", "is not between", "exists", "does not exists"],
    long: ["is", "is not", "is one of", "is not one of", "is between", "is not between", "exists", "does not exists"],
    float: ["is", "is not", "is between", "is not between", "exists", "does not exists"],
    double: ["is", "is not", "is between", "is not between", "exists", "does not exists"],
    date: ["is", "is not", "is between", "is not between", "exists", "does not exists"],
    boolean: ["is", "is not", "exists", "does not exists"],
    ip: ["is", "is not", "exists", "does not exists"],
};

// Function to get operators based on selected field
export const getOperatorsForField = (selectedField) => {
    if (!selectedField) return [];
    const fieldType = getFieldType(selectedField);
    return operatorMap[fieldType] || [];
};

// Function to generate query string from filter data
export const generateQuery = (field, operator, value, values, startValue, endValue) => {
    if (!field || !operator) return '';

    const fieldName = field.toLowerCase().replace(/\s+/g, '.');
    let query = '';

    switch (operator) {
        case 'is':
            const fieldTypeIs = getFieldType(field);
            if (fieldTypeIs === 'date') {
                const valueISO = value 
                query = `${fieldName}: ${valueISO}`;
            } else {
                query = `${fieldName}: ${value}`;
            }
            break;
        case 'is not':
            const fieldTypeIsNot = getFieldType(field);
            if (fieldTypeIsNot === 'date') {
                const valueISONot = value 
                query = `NOT ${fieldName}: ${valueISONot}`;
            } else {
                query = `NOT ${fieldName}: ${value}`;
            }
            break;
        case 'is one of':
            query = `${fieldName}: ${values.join(' OR ')}`;
            break;
        case 'is not one of':
            query = `NOT ${fieldName}: ${values.join(' OR ')}`;
            break;
        case 'is between':
            const fieldType = getFieldType(field);
            if (fieldType === 'date') {
                const startISO = startValue 
                const endISO = endValue 
                query = `${fieldName}: ${startISO} TO ${endISO}`;
            } else {
                query = `${fieldName}: ${startValue} TO ${endValue}`;
            }
            break;
        case 'is not between':
            const fieldTypeNot = getFieldType(field);
            if (fieldTypeNot === 'date') {
                const startISONot = startValue 
                const endISONot = endValue 
                query = `NOT ${fieldName}: ${startISONot} TO ${endISONot}`;
            } else {
                query = `NOT ${fieldName}: ${startValue} TO ${endValue}`;
            }
            break;
        case 'exists':
            query = `${fieldName}: *`;
            break;
        case 'does not exists':
            query = `NOT ${fieldName}: *`;
            break;
        default:
            query = '';
    }

    return query;
};

// Function to create filter data object
export const createFilterData = (field, operator, value, values, startValue, endValue) => {
    const query = generateQuery(field, operator, value, values, startValue, endValue);
    const isBetweenOperator = ['is between', 'is not between'].includes(operator);
    const isMultipleValuesOperator = ['is one of', 'is not one of'].includes(operator);
    const fieldType = getFieldType(field);
    
    let payloadValue = value;
    let payloadStartValue = startValue;
    let payloadEndValue = endValue;
    
    // if (fieldType === 'date') {
    //     if (value) {
    //         payloadValue = new Date(value + 'Z').toISOString();
    //     }
    //     if (startValue) {
    //         payloadStartValue = new Date(startValue + 'Z').toISOString();
    //     }
    //     if (endValue) {
    //         payloadEndValue = new Date(endValue + 'Z').toISOString();
    //     }
    // }
    
    return {
        field,
        operator,
        value: isMultipleValuesOperator ? values : (isBetweenOperator ? `${payloadStartValue} - ${payloadEndValue}` : payloadValue),
        startValue: isBetweenOperator ? payloadStartValue : '',
        endValue: isBetweenOperator ? payloadEndValue : '',
        query,
        customLabel: field
    };
};

// Simple helper for chart-driven filters (supports single or multi-value)
export const addFilterFromChart = (filters, field, operator, value) => {
    const newFilter = {
        field,
        operator,
        value,
        startValue: '',
        endValue: '',
        query: `${field}: ${Array.isArray(value) ? value.join(',') : value}`,
        customLabel: field
    };

    const alreadyExists = filters.some(
        f =>
            f.field === newFilter.field &&
            f.operator === newFilter.operator &&
            JSON.stringify(f.value) === JSON.stringify(newFilter.value)
    );

    if (alreadyExists) {
        return filters;
    }

    return [...filters, newFilter];
};

// Extract value from different chart payloads
export const extractValueFromChart = (sliceData, chartType , needStackedBarMappedKey = false) => {
    if (!sliceData) return null;

    if (chartType === 'area') {
        return sliceData.dataKey || null;
    }

    if (chartType === 'stackedBar') {
        // All series keys except the x-axis key
        console.log(sliceData);

        if (needStackedBarMappedKey) {
            return sliceData.mappedKey || null;
        }
        const payload = sliceData.payload || {};
        const keys = Object.keys(payload).filter(key => key !== 'mappedKey');
        return keys.length ? keys : null;
    }

    if (chartType === 'doughnut') {
        return sliceData.payload?.key || null;
    }
    if (chartType === 'line') {
        console.log(sliceData);
        
        return sliceData.dataKey || null;
    }

    if (chartType === 'bubble') {
       
        return sliceData.version || null;
    }

    return null;
};

// Function to validate filter data
export const validateFilterData = (field, operator, value, values, startValue, endValue) => {
    if (!field || !operator) return false;
    
    if (['exists', 'does not exists'].includes(operator)) {
        return true; // No value needed for these operators
    }
    
    const isBetweenOperator = ['is between', 'is not between'].includes(operator);
    const isMultipleValuesOperator = ['is one of', 'is not one of'].includes(operator);
    
    if (isBetweenOperator) {
        return startValue && endValue;
    }
    
    if (isMultipleValuesOperator) {
        return values.length > 0;
    }
    
    return value && value.trim() !== '';
};

// Function to reset filter state
export const getInitialFilterState = () => ({
    field: '',
    operator: '',
    value: '',
    values: [],
    startValue: '',
    endValue: '',
    fieldSearch: '',
    operatorSearch: '',
    showFieldDropdown: false,
    showOperatorDropdown: false
});

// Function to handle field selection
export const handleFieldSelection = (selectedField, allAvailableColumns, setState) => {
    const selectedColumn = allAvailableColumns.find(col => col.field === selectedField);
    setState(prev => ({
        ...prev,
        field: selectedField,
        fieldSearch: selectedColumn ? selectedColumn.headerName : selectedField,
        operator: '',
        operatorSearch: '',
        value: '',
        values: [],
        startValue: '',
        endValue: '',
        showFieldDropdown: false
    }));
};

// Function to handle operator selection
export const handleOperatorSelection = (selectedOperator, setState) => {
    setState(prev => ({
        ...prev,
        operator: selectedOperator,
        operatorSearch: selectedOperator,
        value: '',
        values: [],
        startValue: '',
        endValue: '',
        showOperatorDropdown: false
    }));
};

// Function to parse existing filter data for editing
export const parseFilterDataForEdit = (filterData) => {
    if (!filterData) return null;
    
    const { field, operator, value, startValue, endValue } = filterData;
    
    // Find the column header name for display
    const allAvailableColumns = genrateHeaderCells(mapping ,'default');
    const selectedColumn = allAvailableColumns.find(col => col.field === field);
    const fieldSearch = selectedColumn ? selectedColumn.headerName : field;
    
    let parsedValues = [];
    let parsedValue = '';
    let parsedStartValue = '';
    let parsedEndValue = '';
    
    // Handle different operator types
    if (['is one of', 'is not one of'].includes(operator)) {
        // For multiple values operators, value should be an array
        if (Array.isArray(value)) {
            parsedValues = value;
        } else if (typeof value === 'string' && value.includes(' OR ')) {
            // Parse from query string format
            parsedValues = value.split(' OR ');
        } else {
            parsedValues = [value];
        }
    } else if (['is between', 'is not between'].includes(operator)) {
        // For between operators, parse start and end values
        if (startValue && endValue) {
            parsedStartValue = startValue;
            parsedEndValue = endValue;
        } else if (typeof value === 'string' && value.includes(' - ')) {
            // Parse from combined value format
            const [start, end] = value.split(' - ');
            parsedStartValue = start;
            parsedEndValue = end;
        }
    } else {
        // For single value operators
        parsedValue = value;
    }
    
    return {
        field,
        fieldSearch,
        operator,
        operatorSearch: operator,
        value: parsedValue,
        values: parsedValues,
        startValue: parsedStartValue,
        endValue: parsedEndValue
    };
};
