import React, { useEffect, useState } from 'react';
import { HiPlus, HiMinus } from 'react-icons/hi';
import AutocompleteInput from './AutocompleteInput';
import { toDateInputValue, fromDateInputValue, isUnrepresentable } from '../utils/chequeDate';
import { listProjects } from '../services/projectsApi';

export default function LineItemsTable({ items, onChange, maxItems = 5, companySuggestions = [], descriptionSuggestions = [] }) {
  // Tagging a line with a project puts it on that project's /projects page
  // straight away; untagged lines are only suggested there for review.
  const [projects, setProjects] = useState([]);
  useEffect(() => {
    listProjects().then(setProjects).catch(() => setProjects([]));
  }, []);

  const addItem = () => {
    if (items.length >= maxItems) return;

    onChange([
      ...items,
      {
        srNo: items.length + 1,
        description: '',
        companyName: '',
        chequeNo: '',
        chequeDate: '',
        debit: '',
        credit: ''
      }
    ]);
  };

  const removeItem = (index) => {
    if (items.length <= 1) return;

    const newItems = items.filter((_, i) => i !== index).map((item, i) => ({
      ...item,
      srNo: i + 1
    }));
    onChange(newItems);
  };

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    onChange(newItems);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="input-label">Line Items</label>
        {items.length < maxItems && (
          <button
            type="button"
            onClick={addItem}
            className="flex items-center gap-1 px-2 py-1 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          >
            <HiPlus className="w-4 h-4" />
            Add Row
          </button>
        )}
      </div>

      <div className="space-y-4">
        {items.map((item, index) => (
          <div key={index} className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
            {/* Row header with remove button */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">Item #{index + 1}</span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                >
                  <HiMinus className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Description - full width with autocomplete */}
            <div>
              <label className="text-xs text-slate-500">Description</label>
              <AutocompleteInput
                value={item.description}
                onChange={(value) => updateItem(index, 'description', value)}
                suggestions={descriptionSuggestions}
                placeholder="Cost of project S# 104 - Cheque # 1040..."
                multiline
                className="input-field text-sm"
              />
            </div>

            {/* Company Name - with autocomplete */}
            <div>
              <label className="text-xs text-slate-500">Company Name</label>
              <AutocompleteInput
                value={item.companyName}
                onChange={(value) => updateItem(index, 'companyName', value)}
                suggestions={companySuggestions}
                placeholder="Company name"
                className="input-field text-sm"
              />
            </div>

            {/* Cheque details row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-500">CHQ No</label>
                <input
                  type="text"
                  value={item.chequeNo}
                  onChange={(e) => updateItem(index, 'chequeNo', e.target.value)}
                  placeholder="1040"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">CHQ Date</label>
                {/* A picker rather than free text: typed dates used to be
                    ambiguous between day-first and month-first, and any
                    cheque on the 1st-12th ended up in the wrong month. */}
                <input
                  type="date"
                  value={toDateInputValue(item.chequeDate)}
                  onChange={(e) => updateItem(index, 'chequeDate', fromDateInputValue(e.target.value))}
                  className="input-field text-sm"
                />
                {/* Older rows can hold text no picker can show. Leave the
                    stored value alone, but say what it is. */}
                {isUnrepresentable(item.chequeDate) && (
                  <p className="text-xs text-amber-600 mt-1">
                    Saved as &ldquo;{item.chequeDate}&rdquo;. Pick a date to correct it.
                  </p>
                )}
              </div>
            </div>

            {/* Amount row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-500">Debit (AED)</label>
                <input
                  type="number"
                  step="0.01"
                  value={item.debit}
                  onChange={(e) => updateItem(index, 'debit', e.target.value)}
                  placeholder="0.00"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Credit (AED)</label>
                <input
                  type="number"
                  step="0.01"
                  value={item.credit}
                  onChange={(e) => updateItem(index, 'credit', e.target.value)}
                  placeholder="0.00"
                  className="input-field text-sm"
                />
              </div>
            </div>

            {/* What the cheque was for. Kept through every edit; the Cheque
                Writer fills it in for the cheques it prints. */}
            <div>
              <label className="text-xs text-slate-500">For</label>
              <select
                value={item.purpose || ''}
                onChange={(e) => updateItem(index, 'purpose', e.target.value)}
                className="input-field text-sm"
              >
                <option value="">Not set</option>
                <option value="supplier">Supplier payment</option>
                <option value="salary">Salary</option>
                <option value="loan">Loan / advance</option>
                <option value="cash">Cash / petty cash</option>
              </select>
            </div>

            {projects.length > 0 && (
              <div>
                <label className="text-xs text-slate-500">Project (site)</label>
                <select
                  value={item.projectCode || ''}
                  onChange={(e) => updateItem(index, 'projectCode', e.target.value)}
                  className="input-field text-sm"
                >
                  <option value="">Not a project cost</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.code}>{p.code} – {p.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        ))}
      </div>

      {items.length >= maxItems && (
        <p className="text-xs text-slate-500 text-center">Maximum {maxItems} items per voucher</p>
      )}
    </div>
  );
}
