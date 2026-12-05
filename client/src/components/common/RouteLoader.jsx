import React from 'react';
import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';

/**
 * RouteLoader Component
 * Lightweight page-level skeleton rendered inside the preserved application shell during React.lazy transitions.
 */
export function RouteLoader() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonTable rows={5} columns={4} />
    </div>
  );
}
