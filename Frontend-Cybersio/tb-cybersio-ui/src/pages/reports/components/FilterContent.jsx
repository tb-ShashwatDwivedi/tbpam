import React, { useState, useEffect } from 'react';
import { X, Plus } from 'lucide-react';
import { allColumns } from '../helper/allAvailableColumns';
import { getFieldType } from '../helper/getFieldType';
import {
    getOperatorsForField,
    createFilterData,
    validateFilterData,
    parseFilterDataForEdit
} from '../helper/genrateFilterQuery';

function FilterContent({ onSave, onCancel, existingFilter, isEditing = false }) {
    const [field, setField] = useState('');
    const [operator, setOperator] = useState('');
    const [value, setValue] = useState('');
    const [values, setValues] = useState([]);
    const [startValue, setStartValue] = useState('');
    const [endValue, setEndValue] = useState('');
    const [showFieldDropdown, setShowFieldDropdown] = useState(false);
    const [showOperatorDropdown, setShowOperatorDropdown] = useState(false);
    const [fieldSearch, setFieldSearch] = useState('');
    const [operatorSearch, setOperatorSearch] = useState('');

    const resetForm = () => {
        setField('');
        setOperator('');
        setValue('');
        setValues([]);
        setStartValue('');
        setEndValue('');
        setFieldSearch('');
        setOperatorSearch('');
        setShowFieldDropdown(false);
        setShowOperatorDropdown(false);
    };

    // Initialize form with existing filter data if editing
    useEffect(() => {
        if (isEditing && existingFilter) {
            const parsedData = parseFilterDataForEdit(existingFilter);
            if (parsedData) {
                setField(parsedData.field);
                setFieldSearch(parsedData.fieldSearch);
                setOperator(parsedData.operator);
                setOperatorSearch(parsedData.operatorSearch);
                setValue(parsedData.value);
                setValues(parsedData.values);
                setStartValue(parsedData.startValue);
                setEndValue(parsedData.endValue);
            }
        } else {
            resetForm();
        }
    }, [isEditing, existingFilter]);

    const handleValueChange = (e) => {
        setValue(e.target.value);
    };

    const handleAddValue = () => {
        if (value.trim() && !values.includes(value.trim())) {
            setValues([...values, value.trim()]);
            setValue('');
        }
    };

    const handleRemoveValue = (index) => {
        setValues(values.filter((_, i) => i !== index));
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddValue();
        }
    };

    const renderValueInput = () => {
        if (!field || !operator || ['exists', 'does not exists'].includes(operator)) {
            return null;
        }

        const fieldType = getFieldType(field);
        const isBetweenOperator = ['is between', 'is not between'].includes(operator);
        const isMultipleValuesOperator = ['is one of', 'is not one of'].includes(operator);

        if (isBetweenOperator) {
            return (
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-sm font-medium theme-text-secondary mb-2">Start</label>
                        {fieldType === 'date' ? (
                            <input
                                value={startValue}
                                onChange={(e) => setStartValue(e.target.value)}
                                className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        ) : (
                            <input
                                type={fieldType === 'long' || fieldType === 'integer' ? 'number' : 'text'}
                                step={fieldType === 'float' || fieldType === 'double' ? 'any' : undefined}
                                min={['long', 'integer', 'float', 'double'].includes(fieldType) ? 0 : undefined}
                                value={startValue}
                                onChange={(e) => setStartValue(e.target.value)}
                                className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        )}
                    </div>
                    <div>
                        <label className="block text-sm font-medium theme-text-secondary mb-2">End</label>
                        {fieldType === 'date' ? (
                            <input
                                type="datetime-local"
                                value={endValue}
                                onChange={(e) => setEndValue(e.target.value)}
                                className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        ) : (
                            <input
                                type={fieldType === 'long' || fieldType === 'integer' ? 'number' : 'text'}
                                step={fieldType === 'float' || fieldType === 'double' ? 'any' : undefined}
                                min={['long', 'integer', 'float', 'double'].includes(fieldType) ? 0 : undefined}
                                value={endValue}
                                onChange={(e) => setEndValue(e.target.value)}
                                className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        )}
                    </div>
                </div>
            );
        }

        if (isMultipleValuesOperator) {
            return (
                <div>
                    <div className="flex gap-2 mb-2">
                        <input
                            type="text"
                            value={value}
                            onChange={handleValueChange}
                            onKeyPress={handleKeyPress}
                            placeholder="Type and press Enter to add values..."
                            className="flex-1 px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        <button
                            onClick={handleAddValue}
                            disabled={!value.trim()}
                            className="px-3 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    {values.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {values.map((val, index) => (
                                <span
                                    key={index}
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-md text-sm"
                                >
                                    {val}
                                    <button
                                        onClick={() => handleRemoveValue(index)}
                                        className="hover:text-blue-900 dark:hover:text-blue-100"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            );
        }

        switch (fieldType) {
            case 'date':
                return (
                    <input
                        type="datetime-local"
                        value={value}
                        onChange={handleValueChange}
                        className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                );
            case 'long':
            case 'integer':
                return (
                    <input
                        type="number"
                        min={0}
                        value={value}
                        onChange={handleValueChange}
                        className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                );
            case 'double':
            case 'float':
                return (
                    <input
                        type="number"
                        step="any"
                        min={0}
                        value={value}
                        onChange={handleValueChange}
                        className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                );
            case 'boolean':
                return (
                    <select
                        value={value}
                        onChange={handleValueChange}
                        className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                        <option value="">Select value</option>
                        <option value="true">True</option>
                        <option value="false">False</option>
                    </select>
                );
            default:
                return (
                    <input
                        type="text"
                        value={value}
                        onChange={handleValueChange}
                        placeholder="Enter value"
                        className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                );
        }
    };

    const handleSave = () => {
        if (!validateFilterData(field, operator, value, values, startValue, endValue)) {
            return;
        }

        const filterData = createFilterData(field, operator, value, values, startValue, endValue);
        onSave && onSave(filterData);
        resetForm();
    };

    return (
        <div className="w-full">
            {/* Edit Mode Header */}
            {isEditing && existingFilter && (
                <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-md">
                    <p className="text-sm text-blue-700 dark:text-blue-300">
                        <strong>Editing filter:</strong> {existingFilter.query}
                    </p>
                </div>
            )}

            <div className="space-y-3">
                {/* Field Selection */}
                <div>
                    <label className="block text-sm font-medium theme-text-secondary mb-2">
                        Field
                    </label>
                    <div className="relative">
                        <input
                            type="text"
                            value={fieldSearch}
                            onChange={(e) => {
                                setFieldSearch(e.target.value);
                                setShowFieldDropdown(true);
                            }}
                            onFocus={() => setShowFieldDropdown(true)}
                            onBlur={() => setTimeout(() => setShowFieldDropdown(false), 150)}
                            placeholder="Search and select field..."
                            className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                        {showFieldDropdown && (
                            <div className="absolute z-20 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg max-h-60 overflow-y-auto scrollbar-hide">
                                {allColumns
                                    .filter(column =>
                                        column.header.toLowerCase().includes(fieldSearch.toLowerCase()) ||
                                        column.key.toLowerCase().includes(fieldSearch.toLowerCase())
                                    )
                                    .map((column) => (
                                        <div
                                            key={column.key}
                                            onClick={() => {
                                                setField(column.key);
                                                setFieldSearch(column.header);
                                                setOperator('');
                                                setOperatorSearch('');
                                                setValue('');
                                                setValues([]);
                                                setStartValue('');
                                                setEndValue('');
                                                setShowFieldDropdown(false);
                                            }}
                                            onMouseDown={(e) => e.preventDefault()}
                                            className="w-full px-3 py-2 text-left hover:theme-bg-tertiary theme-text-primary cursor-pointer"
                                        >
                                            <div className="text-xs theme-text-secondary">{column.key}</div>
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Operator Selection */}
                <div>
                    <label className="block text-sm font-medium theme-text-secondary mb-2">
                        Operator
                    </label>
                    <div className="relative">
                        <input
                            type="text"
                            value={operatorSearch}
                            onChange={(e) => {
                                setOperatorSearch(e.target.value);
                                setShowOperatorDropdown(true);
                            }}
                            onFocus={() => setShowOperatorDropdown(true)}
                            onBlur={() => setTimeout(() => setShowOperatorDropdown(false), 150)}
                            placeholder="Search and select operator..."
                            disabled={!field}
                            className="w-full px-3 py-2 theme-border-primary border rounded-md theme-bg-primary theme-text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                        {showOperatorDropdown && field && (
                            <div className="absolute z-20 w-full mt-1 theme-bg-primary theme-border-primary border rounded-md shadow-lg max-h-60 overflow-y-auto scrollbar-hide">
                                {getOperatorsForField(field)
                                    .filter(op => op.toLowerCase().includes(operatorSearch.toLowerCase()))
                                    .map((op) => (
                                        <div
                                            key={op}
                                            onClick={() => {
                                                setOperator(op);
                                                setOperatorSearch(op);
                                                setValue('');
                                                setValues([]);
                                                setStartValue('');
                                                setEndValue('');
                                                setShowOperatorDropdown(false);
                                            }}
                                            onMouseDown={(e) => e.preventDefault()}
                                            className="w-full px-3 py-2 text-left hover:theme-bg-tertiary theme-text-primary cursor-pointer"
                                        >
                                            {op}
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Value Input */}
                {field && operator && !['exists', 'does not exists'].includes(operator) && (
                    <div>
                        <label className="block text-sm font-medium theme-text-secondary mb-2">
                            Value
                        </label>
                        {renderValueInput()}
                    </div>
                )}
            </div>

            <div className="flex gap-3 mt-3 justify-end">
                <button
                    onClick={onCancel}
                    className="px-4 py-2 theme-border-primary border hover:cursor-pointer rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
                >
                    Cancel
                </button>
                <button
                    onClick={handleSave}
                    disabled={!field || !operator || (['exists', 'does not exists'].includes(operator) ? false : !value && values.length === 0 && !startValue && !endValue)}
                    className="px-4 py-2 bg-blue-600 hover:cursor-pointer text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                    {isEditing ? 'Update Filter' : 'Add Filter'}
                </button>
            </div>
        </div>
    );
}

export default FilterContent;
