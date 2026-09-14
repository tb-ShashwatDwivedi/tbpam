import React, { useState } from 'react';
import { Filter, Plus, Pencil, X, Lock } from 'lucide-react';
import FilterContent from './FilterContent';

function FilterParameters({ filters = [], onFiltersChange }) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);

  const handleSave = (filterData) => {
    if (editingIndex !== null) {
      const next = [...filters];
      next[editingIndex] = filterData;
      onFiltersChange(next);
    } else {
      onFiltersChange([...filters, filterData]);
    }
    setIsFormOpen(false);
    setEditingIndex(null);
  };

  const handleRemove = (index) => {
    onFiltersChange(filters.filter((_, i) => i !== index));
    if (editingIndex === index) {
      setIsFormOpen(false);
      setEditingIndex(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-cyan-400/90">
        <Filter className="w-3.5 h-3.5" />
        Conditions are combined with AND logic
      </div>

      {filters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {filters.map((filter, index) => (
            <span
              key={`${filter.field}-${index}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 text-xs text-cyan-300"
            >
              <span className="font-mono">{filter.query}</span>
              {filter.locked ? (
                <Lock className="w-3 h-3 opacity-70" title="Default filter for this report" />
              ) : (
                <>
                  <button type="button" onClick={() => { setEditingIndex(index); setIsFormOpen(true); }} title="Edit filter">
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => handleRemove(index)} title="Remove filter">
                    <X className="w-3 h-3" />
                  </button>
                </>
              )}
            </span>
          ))}
        </div>
      )}

      {isFormOpen ? (
        <div className="border theme-border-primary rounded-lg p-3 theme-bg-primary">
          <FilterContent
            isEditing={editingIndex !== null}
            existingFilter={editingIndex !== null ? filters[editingIndex] : null}
            onSave={handleSave}
            onCancel={() => {
              setIsFormOpen(false);
              setEditingIndex(null);
            }}
          />
        </div>
      ) : (
        <div className="border border-dashed theme-border-primary rounded-lg py-6 flex flex-col items-center gap-3">
          {filters.length === 0 && (
            <p className="text-xs theme-text-secondary">No filter conditions applied</p>
          )}
          <button
            type="button"
            onClick={() => setIsFormOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-cyan-500/40 text-sm text-cyan-300 hover:bg-cyan-500/10 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Filter
          </button>
        </div>
      )}
    </div>
  );
}

export default FilterParameters;
