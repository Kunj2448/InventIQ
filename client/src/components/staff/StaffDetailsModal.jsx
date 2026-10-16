import React from 'react';
import { X, User, Shield, Mail, Phone, Calendar, Clock, CreditCard } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * StaffDetailsModal Component
 * Staff user profile popup displaying role permissions, account creation, and completed sales history with Indian Rupee (₹) metrics.
 */
export function StaffDetailsModal({ isOpen, onClose, user, onEdit, onResetPassword }) {
  if (!isOpen || !user) return null;

  const isAdmin = user.role === 'admin';
  const recentSales = user.recentSales || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-[24px] font-bold text-gray-900 leading-tight">{user.fullName}</h3>
              <Badge variant={user.isActive ? 'success' : 'secondary'}>
                {user.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 mt-1">
              Employee ID: {user.employeeId || 'EMP-SYSTEM'} • Role: {user.role}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto space-y-6 text-sm text-gray-600 pr-1">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-blue-50/60 rounded-[10px] border border-blue-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-blue-600 block">Total Sales Processed</span>
                <p className="text-2xl font-extrabold text-blue-950 mt-0.5">{user.totalSalesCount || 0}</p>
              </div>
              <CreditCard className="h-7 w-7 text-blue-400 opacity-80" />
            </div>

            <div className="p-4 bg-emerald-50/60 rounded-[10px] border border-emerald-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-600 block">Revenue Billed (₹)</span>
                <p className="text-2xl font-extrabold text-emerald-950 mt-0.5">{formatCurrency(user.totalRevenueGenerated)}</p>
              </div>
              <CreditCard className="h-7 w-7 text-emerald-400 opacity-80" />
            </div>
          </div>

          {/* Contact Details */}
          <div className="p-4 bg-gray-50 rounded-[10px] border border-gray-200 space-y-3">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Account & Contact Specs</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
              <div className="flex items-center space-x-2.5">
                <Mail className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Email Address</span>
                  <span className="font-semibold text-gray-900">{user.email}</span>
                </div>
              </div>

              <div className="flex items-center space-x-2.5">
                <Phone className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Phone Number</span>
                  <span className="font-semibold text-gray-900">{user.phone}</span>
                </div>
              </div>

              <div className="flex items-center space-x-2.5">
                <Calendar className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Account Created</span>
                  <span className="font-semibold text-gray-900">{formatDate(user.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center space-x-2.5">
                <Clock className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Last Active</span>
                  <span className="font-semibold text-gray-900">
                    {user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'Never'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Sales Completed */}
          <div className="space-y-3">
            <h4 className="text-base font-semibold text-gray-900 mb-3">
              Recent Sales Completed ({recentSales.length})
            </h4>
            {recentSales.length === 0 ? (
              <div className="p-4 bg-gray-50 rounded-[10px] text-center text-gray-400 text-xs">
                No sales recorded for this staff account yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 rounded-[10px] border border-gray-200 overflow-hidden bg-white text-sm">
                {recentSales.map((s) => (
                  <div key={s._id} className="p-3 hover:bg-gray-50 flex items-center justify-between">
                    <div>
                      <div className="font-mono font-semibold text-gray-900">{s.invoiceNumber}</div>
                      <div className="text-xs text-gray-400">
                        {formatDate(s.saleDate)} • {s.paymentMethod?.toUpperCase()}
                      </div>
                    </div>
                    <div className="font-bold text-emerald-600">
                      {formatCurrency(s.totalAmount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-between">
          <Button variant="secondary" onClick={() => { onClose(); onResetPassword(user); }}>
            Reset Password
          </Button>

          <div className="flex items-center space-x-3">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onEdit(user);
              }}
            >
              Edit Account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
