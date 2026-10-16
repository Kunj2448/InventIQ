import React from 'react';
import { Truck, Eye, Edit3, Trash2, Phone, Mail, Package, ShoppingCart } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

/**
 * SupplierTable Component
 * Responsive tabular layout displaying Supplier Name, Contact Person, Phone, Email, Metrics, Status, and Actions.
 */
export function SupplierTable({ suppliers = [], onViewDetails, onEdit, onDelete }) {
  if (!suppliers || suppliers.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Supplier Name</th>
            <th className="py-3 px-4">Contact Person</th>
            <th className="py-3 px-4">Phone</th>
            <th className="py-3 px-4">Email</th>
            <th className="py-3 px-4 text-center">Products</th>
            <th className="py-3 px-4 text-center">Purchases</th>
            <th className="py-3 px-4 text-center">Status</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {suppliers.map((supplier) => {
            const prodCount = supplier.productsSuppliedCount || 0;
            const purchaseCount = supplier.totalPurchasesCount || 0;

            return (
              <tr key={supplier._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Supplier Name & GST */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600 font-bold border border-purple-100 shrink-0">
                      <Truck className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {supplier.supplierName}
                      </div>
                      {supplier.gstNumber && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          GST: {supplier.gstNumber}
                        </div>
                      )}
                    </div>
                  </div>
                </td>

                {/* Contact Person */}
                <td className="py-2.5 px-4 text-slate-700 font-medium text-xs">
                  {supplier.contactPerson || 'N/A'}
                </td>

                {/* Phone */}
                <td className="py-2.5 px-4 text-slate-700 font-mono text-xs">
                  <div className="flex items-center space-x-1">
                    <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                    <span>{supplier.phone}</span>
                  </div>
                </td>

                {/* Email */}
                <td className="py-2.5 px-4 text-slate-600 text-xs">
                  <div className="flex items-center space-x-1">
                    <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                    <span className="truncate max-w-[150px]">{supplier.email}</span>
                  </div>
                </td>

                {/* Total Products Supplied */}
                <td className="py-2.5 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-800 border border-blue-100">
                    <Package className="h-3 w-3 text-blue-500 mr-1" />
                    <span>{prodCount}</span>
                  </span>
                </td>

                {/* Total Purchases */}
                <td className="py-2.5 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-purple-50 text-purple-800 border border-purple-100">
                    <ShoppingCart className="h-3 w-3 text-purple-500 mr-1" />
                    <span>{purchaseCount}</span>
                  </span>
                </td>

                {/* Status */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={supplier.isActive ? 'success' : 'secondary'}>
                    {supplier.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>

                {/* Action Buttons */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onViewDetails(supplier)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      title="View Profile"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onEdit(supplier)}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                      title="Edit Supplier"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(supplier)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      title="Delete Supplier"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
