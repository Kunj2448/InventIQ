import React from 'react';
import { cn } from '@/utils/cn';

/**
 * PageContainer Component
 * Provides smooth fade-in entry transitions, padding, and max-width layout bounds for admin views.
 */
export function PageContainer({ children, className }) {
  return (
    <div
      className={cn(
        'w-full max-w-7xl mx-auto space-y-6 animate-fadeIn transition-all duration-300',
        className
      )}
    >
      {children}
    </div>
  );
}
