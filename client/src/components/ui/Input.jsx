import React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Input({ className, label, error, helperText, required, icon: Icon, rightElement, ...props }) {
  const renderLabel = () => {
    if (!label) return null;
    const isRequiredInString = typeof label === 'string' && label.endsWith('*');
    const labelText = isRequiredInString ? label.slice(0, -1).trim() : label;
    const isRequired = required || isRequiredInString;

    return (
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {labelText}
        {isRequired && <span className="text-red-500 ml-1 font-medium">*</span>}
      </label>
    );
  };

  return (
    <div className="w-full">
      {renderLabel()}
      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
            <Icon className="h-4 w-4 shrink-0" />
          </div>
        )}
        <input
          className={cn(
            'flex h-[44px] w-full rounded-[10px] border border-gray-300 bg-white px-[12px] py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500',
            Icon && 'pl-10',
            rightElement && 'pr-10',
            error && 'border-red-500 focus:border-red-500 focus:ring-red-500/20',
            className
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error && (
        <div className="flex items-center gap-1.5 mt-1.5 text-xs text-red-600 font-medium">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {helperText && !error && <p className="mt-1.5 text-xs text-gray-500">{helperText}</p>}
    </div>
  );
}
