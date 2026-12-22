import React from 'react';
import { HiPencil, HiTrash, HiDocumentDownload, HiPrinter } from 'react-icons/hi';
import { printVoucher } from '../utils/printVoucher';

export default function VoucherCard({ voucher, onEdit, onDelete }) {
  const isPDC = voucher.pdcType === 'PDC';
  const borderColor = isPDC ? 'border-l-blue-500' : 'border-l-orange-500';
  const badgeColor = isPDC
    ? 'bg-blue-100 text-blue-700'
    : 'bg-orange-100 text-orange-700';

  const handlePrint = () => printVoucher(voucher);

  const handleDownload = () => {
    handlePrint();
  };

  return (
    <div className={`card border-l-4 ${borderColor} p-4 hover:scale-[1.02] transition-transform`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-800">
              BPV #{voucher.bpvNo || voucher.id}
            </h3>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badgeColor}`}>
              {voucher.pdcType || 'PDC'}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">{voucher.date}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-slate-800">
            {voucher.totalAmount?.toLocaleString('en-AE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2
            })} <span className="text-sm font-normal text-slate-500">AED</span>
          </p>
        </div>
      </div>

      {/* Line Items Summary */}
      <div className="mb-3">
        {voucher.lineItems?.slice(0, 2).map((item, idx) => (
          <div key={idx} className="text-sm text-slate-600 truncate">
            <span className="font-medium">{item.companyName}</span>
            {item.description && (
              <span className="text-slate-400 ml-1">- {item.description.substring(0, 40)}...</span>
            )}
          </div>
        ))}
        {voucher.lineItems?.length > 2 && (
          <p className="text-xs text-slate-400 mt-1">
            +{voucher.lineItems.length - 2} more items
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
        <button
          onClick={() => onEdit(voucher)}
          className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
        >
          <HiPencil className="w-4 h-4" />
          Edit
        </button>
        <button
          onClick={handlePrint}
          className="p-2 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
          title="Print"
        >
          <HiPrinter className="w-4 h-4" />
        </button>
        <button
          onClick={handleDownload}
          className="p-2 text-slate-500 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"
          title="Download PDF"
        >
          <HiDocumentDownload className="w-4 h-4" />
        </button>
        <button
          onClick={() => onDelete(voucher)}
          className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          title="Delete"
        >
          <HiTrash className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
