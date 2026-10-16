import React from 'react';
import { Loader2 } from 'lucide-react';

export function Loader({ text = 'Loading data...' }) {
  return (
    <div className="flex h-64 w-full flex-col items-center justify-center space-y-3">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      <p className="text-sm font-medium text-slate-500">{text}</p>
    </div>
  );
}
