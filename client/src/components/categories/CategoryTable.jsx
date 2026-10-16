import React from 'react';
import { Layers, Edit3, Trash2, Package } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

/**
 * CategoryTable Component
 * Tabular view displaying Category Name, Description, Assigned Product Count, Status, and Actions.
 */
export function CategoryTable({ categories = [], onEdit, onDelete }) {
  if (!categories || categories.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Category Name</th>
            <th className="py-3 px-4">Description</th>
            <th className="py-3 px-4 text-center">Assigned Products</th>
            <th className="py-3 px-4 text-center">Status</th>
            <th className="py-3 px-4">Created Date</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {categories.map((category) => {
            const count = category.productCount || 0;

            return (
              <tr key={category._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Category Name */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 font-bold border border-blue-100 shrink-0">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {category.categoryName}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Description */}
                <td className="py-2.5 px-4 text-slate-500 max-w-xs truncate text-xs">
                  {category.description || 'No description provided.'}
                </td>

                {/* Assigned Product Count */}
                <td className="py-2.5 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    <Package className="h-3 w-3 text-slate-500 mr-1" />
                    <span>{count} {count === 1 ? 'Product' : 'Products'}</span>
                  </span>
                </td>

                {/* Status */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={category.isActive ? 'success' : 'secondary'}>
                    {category.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>

                {/* Created Date */}
                <td className="py-2.5 px-4 text-slate-500 text-xs">
                  {new Date(category.createdAt).toLocaleDateString()}
                </td>

                {/* Actions */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onEdit(category)}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                      title="Edit Category"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(category)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      title="Delete Category"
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
