import { useState } from 'react'
import { Trash2 } from 'lucide-react'

const KeyValueListField = ({ 
  label, 
  values = [], 
  onChange, 
  helpText = '' 
}) => {
  const [inputValue, setInputValue] = useState('')

  const handleAdd = () => {
    if (inputValue.trim()) {
      onChange([...values, inputValue.trim()])
      setInputValue('')
    }
  }

  const handleRemove = (index) => {
    onChange(values.filter((_, i) => i !== index))
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAdd()
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700 dark:text-white">
        {label}
      </label>
      
      {/* Existing Values */}
      {values.length > 0 && (
        <div className="space-y-2 mb-3">
          {values.map((value, index) => (
            <div 
              key={index} 
              className="flex items-center gap-2 bg-gray-50 dark:bg-slate-800 px-3 py-2 rounded border border-gray-200 dark:border-slate-800"
            >
              <span className="flex-1 text-sm text-gray-700 dark:text-white">{value}</span>
              <button
                type="button"
                onClick={() => handleRemove(index)}
                className="text-red-500 hover:text-red-700 p-1"
                title="Remove"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add New Value */}
      <div className="flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Add one item per row"
          className="flex-1 px-4 py-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
        >
          Add
        </button>
      </div>

      {helpText && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{helpText}</p>
      )}
    </div>
  )
}

export default KeyValueListField


