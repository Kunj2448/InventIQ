import React from 'react';
import { UserCheck, Key, Edit3, Trash2, Shield, User, Phone, Mail, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

/**
 * StaffTable Component
 * Tabular view displaying Employee ID, Name, Role, Status, Sales Count, Last Login, and Security Actions.
 */
export function StaffTable({
  staff = [],
  onViewDetails,
  onEdit,
  onResetPassword,
  onToggleStatus,
  onDelete,
}) {
  if (!staff || staff.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Employee ID & Name</th>
            <th className="py-3 px-4">Contact Info</th>
            <th className="py-3 px-4 text-center">System Role</th>
            <th className="py-3 px-4 text-center">Status</th>
            <th className="py-3 px-4 text-center">Sales Processed</th>
            <th className="py-3 px-4">Last Active</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {staff.map((user) => {
            const isAdmin = user.role === 'admin';
            const salesCount = user.salesCount || 0;

            return (
              <tr key={user._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Employee ID & Name */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-2.5">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg font-bold border shrink-0 ${
                        isAdmin
                          ? 'bg-purple-50 text-purple-600 border-purple-100'
                          : 'bg-blue-50 text-blue-600 border-blue-100'
                      }`}
                    >
                      {isAdmin ? <Shield className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {user.fullName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {user.employeeId || 'EMP-SYSTEM'}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Email & Phone */}
                <td className="py-2.5 px-4 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center space-x-1 text-slate-800">
                      <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                      <span>{user.email}</span>
                    </div>
                    <div className="flex items-center space-x-1 text-slate-400 font-mono text-[10px]">
                      <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                      <span>{user.phone}</span>
                    </div>
                  </div>
                </td>

                {/* Role Badge */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={isAdmin ? 'primary' : 'secondary'} className="capitalize font-bold">
                    {user.role}
                  </Badge>
                </td>

                {/* Status Badge */}
                <td className="py-2.5 px-4 text-center">
                  <button
                    onClick={() => onToggleStatus(user)}
                    className="cursor-pointer"
                    title={`Click to ${user.isActive ? 'Deactivate' : 'Activate'}`}
                  >
                    <Badge variant={user.isActive ? 'success' : 'secondary'}>
                      {user.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </button>
                </td>

                {/* Sales Processed Count */}
                <td className="py-2.5 px-4 text-center font-bold text-slate-900 text-xs">
                  {salesCount} Sales
                </td>

                {/* Last Active */}
                <td className="py-2.5 px-4 text-slate-500 text-xs">
                  <div className="flex items-center space-x-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>
                      {user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Never'}
                    </span>
                  </div>
                </td>

                {/* Security Actions */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onViewDetails(user)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      title="View Details"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onEdit(user)}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                      title="Edit Staff"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onResetPassword(user)}
                      className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                      title="Reset Password"
                    >
                      <Key className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(user)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      title="Delete Staff"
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
