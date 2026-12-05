import React from 'react';
import { Skeleton, SkeletonCard } from '@/components/ui/Skeleton';

/**
 * DashboardSkeleton
 * Matches the Phase 8 12-column responsive dashboard layout during initial load.
 */
export function DashboardSkeleton({ isAdmin = true }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard analytics">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonCard key={idx} />
        ))}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 rounded-lg border border-border bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-7 w-16 rounded-md" />
              <Skeleton className="h-7 w-20 rounded-md" />
              {isAdmin && <Skeleton className="h-7 w-16 rounded-md" />}
            </div>
          </div>
          <Skeleton className="h-72 w-full rounded-md" />
        </div>

        <div className="xl:col-span-4 rounded-lg border border-border bg-surface p-5 space-y-4">
          <div className="space-y-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <Skeleton className="h-32 w-full rounded-md" />
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        </div>
      </div>

      {/* Secondary Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-lg border border-border bg-surface p-5 space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-44 w-full rounded-md" />
        </div>
        <div className="lg:col-span-6 rounded-lg border border-border bg-surface p-5 space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-44 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}
