import React from 'react';
import { cn } from '@/utils/cn';

/**
 * PageContainer Component
 * Predictable padding, width bounds (or fullWidth for data-intensive tables/POS), and clean overflow.
 */
export function PageContainer({ children, fullWidth = false, className }) {
  return (
    <div
      className={cn(
        'w-full min-w-0 mx-auto space-y-6 animate-fadeIn',
        fullWidth ? 'max-w-none' : 'max-w-7xl',
        className
      )}
    >
      {children}
    </div>
  );
}
