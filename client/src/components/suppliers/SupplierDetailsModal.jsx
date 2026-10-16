import React, { useState } from 'react';
import { X, Truck, Phone, Mail, MapPin, Package, ShoppingCart, Calendar, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * SupplierDetailsModal Component
 * Comprehensive supplier profile modal rendering contact info, products supplied with INR prices, and purchase history.
 */
export function SupplierDetailsModal({ isOpen, onClose, supplier, onEdit }) {
  const [activeTab, setActiveTab] = useState('info');

  if (!isOpen || !supplier) return null;

  const products = supplier.productsSupplied || [];
  const fullAddress = [supplier.address, supplier.city, supplier.state, supplier.pincode]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Modal Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-[24px] font-bold text-gray-900 leading-tight">{supplier.supplierName}</h3>
              <Badge variant={supplier.isActive ? 'success' : 'secondary'}>
                {supplier.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 mt-1">Supplier & vendor audit profile.</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-200 bg-white text-sm font-medium text-gray-600 space-x-6 mb-4">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-2.5 border-b-2 transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent hover:text-gray-900'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Supplier Details</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`py-2.5 border-b-2 transition-all flex items-center space-x-2 cursor-pointer ${
              activeTab === 'products'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent hover:text-gray-900'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Products Supplied ({products.length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto space-y-6 text-sm text-gray-600 pr-1">
          {activeTab === 'info' ? (
            <>
              {/* Metric Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-blue-50/60 rounded-[10px] border border-blue-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-blue-600 block">Products Supplied</span>
                    <p className="text-2xl font-extrabold text-blue-950 mt-0.5">{supplier.productsSuppliedCount || 0}</p>
                  </div>
                  <Package className="h-7 w-7 text-blue-400 opacity-80" />
                </div>

                <div className="p-4 bg-purple-50/60 rounded-[10px] border border-purple-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-purple-600 block">Purchase Orders</span>
                    <p className="text-2xl font-extrabold text-purple-950 mt-0.5">{supplier.totalPurchasesCount || 0}</p>
                  </div>
                  <ShoppingCart className="h-7 w-7 text-purple-400 opacity-80" />
                </div>
              </div>

              {/* Contact Information */}
              <div className="space-y-4 p-4 bg-gray-50 rounded-[10px] border border-gray-200">
                <h4 className="text-base font-semibold text-gray-900 mb-3">Contact & Billing Information</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-0.5">
                  <div className="flex items-center space-x-2.5">
                    <Phone className="h-4 w-4 text-gray-400 shrink-0" />
                    <div>
                      <span className="text-xs text-gray-500 block">Phone</span>
                      <span className="font-semibold text-gray-900">{supplier.phone}</span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2.5">
                    <Mail className="h-4 w-4 text-gray-400 shrink-0" />
                    <div>
                      <span className="text-xs text-gray-500 block">Email</span>
                      <span className="font-semibold text-gray-900">{supplier.email}</span>
                    </div>
                  </div>

                  {supplier.contactPerson && (
                    <div className="flex items-center space-x-2.5">
                      <Truck className="h-4 w-4 text-gray-400 shrink-0" />
                      <div>
                        <span className="text-xs text-gray-500 block">Contact Person</span>
                        <span className="font-semibold text-gray-900">{supplier.contactPerson}</span>
                      </div>
                    </div>
                  )}

                  {supplier.gstNumber && (
                    <div className="flex items-center space-x-2.5">
                      <CheckCircle2 className="h-4 w-4 text-gray-400 shrink-0" />
                      <div>
                        <span className="text-xs text-gray-500 block">GSTIN Registration</span>
                        <span className="font-mono font-bold text-gray-900">{supplier.gstNumber}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-gray-200 flex items-start space-x-2.5">
                  <MapPin className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-gray-500 block">Address</span>
                    <span className="font-medium text-gray-900">{fullAddress || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {supplier.notes && (
                <div className="p-4 bg-amber-50/60 rounded-[10px] border border-amber-200">
                  <h4 className="text-base font-semibold text-amber-950 mb-1">Supplier Notes</h4>
                  <p className="text-gray-600 text-sm leading-relaxed">{supplier.notes}</p>
                </div>
              )}
            </>
          ) : (
            /* Products Supplied Tab */
            <div className="space-y-3">
              {products.length === 0 ? (
                <div className="p-8 text-center text-gray-400">
                  <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No products currently assigned to this supplier.</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100 rounded-[10px] border border-gray-200 overflow-hidden">
                  {products.map((item) => (
                    <div key={item._id} className="p-3 bg-white hover:bg-gray-50 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-gray-900 text-sm">{item.productName}</div>
                        <div className="text-xs text-gray-400 font-mono">
                          SKU: {item.sku} • {item.category?.categoryName || 'Uncategorized'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-gray-900 text-sm">
                          {formatCurrency(item.purchasePrice)} cost
                        </div>
                        <div className="text-xs text-gray-500 font-medium">
                          Stock: {item.stockQuantity} {item.unit || 'pcs'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Timestamps */}
          <div className="pt-3 border-t border-gray-100 text-xs text-gray-400 flex items-center justify-between">
            <div className="flex items-center space-x-1">
              <Calendar className="h-3.5 w-3.5" />
              <span>Added: {formatDate(supplier.createdAt)}</span>
            </div>
            <span>Updated: {formatDate(supplier.updatedAt)}</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {onEdit && (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onEdit(supplier);
              }}
            >
              Edit Supplier
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
