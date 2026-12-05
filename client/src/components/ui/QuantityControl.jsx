import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/utils/cn';

export function QuantityControl({
  value = 1,
  min = 1,
  max = Infinity,
  onDecrement,
  onIncrement,
  onChange,
  itemName = 'item',
  disabled = false,
  size = 'sm',
  className,
}) {
  const heightCls = size === 'md' ? 'h-8' : 'h-7';
  const btnCls = size === 'md' ? 'w-7' : 'w-6';

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-[5px] border border-border bg-surface overflow-hidden',
        heightCls,
        className
      )}
    >
      <button
        type="button"
        onClick={onDecrement}
        disabled={disabled || value <= min}
        aria-label={`Decrease quantity of ${itemName}`}
        className={cn(
          'h-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-surface-hover disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors',
          btnCls
        )}
      >
        <Minus className="h-3 w-3" aria-hidden="true" />
      </button>
      {onChange ? (
        <input
          type="number"
          min={min}
          max={Number.isFinite(max) ? max : undefined}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={`Quantity of ${itemName}`}
          className="w-10 h-full text-center text-xs font-semibold tabular-nums bg-transparent text-foreground border-x border-border focus:outline-none"
        />
      ) : (
        <span className="min-w-[28px] px-1.5 text-center text-xs font-semibold tabular-nums text-foreground border-x border-border leading-none">
          {value}
        </span>
      )}
      <button
        type="button"
        onClick={onIncrement}
        disabled={disabled || value >= max}
        aria-label={`Increase quantity of ${itemName}`}
        className={cn(
          'h-full inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-surface-hover disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors',
          btnCls
        )}
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}
