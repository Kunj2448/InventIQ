import React from 'react';
import { Clock } from 'lucide-react';
import { formatDateTime } from '@/utils/formatters';

export function ActivityFeedCard({ activities = [], timeZone = 'Asia/Kolkata' }) {
  return (
    <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
      <div className="flex items-center space-x-2 border-b border-gray-100 pb-2.5">
        <Clock className="h-4 w-4 text-[#6B7280]" />
        <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider">Recent Activity</h4>
      </div>

      <div className="divide-y divide-gray-100 text-xs">
        {activities.length === 0 ? (
          <div className="p-4 text-center text-[#6B7280]">No recent activities recorded.</div>
        ) : (
          activities.map((log) => (
            <div key={log._id} className="py-2.5 space-y-0.5">
              <p className="text-[#111827] font-medium">{log.description}</p>
              <p className="text-[10px] text-[#6B7280]">
                {log.user?.fullName || 'System'} • {formatDateTime(log.createdAt, timeZone)}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
