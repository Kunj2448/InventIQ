import React, { useState, useEffect, useRef, useId } from 'react';
import { Search, ChevronDown, X, Loader2 } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';

/**
 * Reusable server-side SearchableSelect with debounced fetch, AbortController,
 * keyboard navigation, and preservation of the currently selected option.
 */
export function SearchableSelect({
  label,
  value = '',
  selectedOption = null,
  onChange,
  fetchOptions,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Type to search...',
  allowAll = false,
  allLabel = 'All',
  disabled = false,
  error = '',
  required = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 280);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listboxId = useId();
  const labelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const cacheRef = useRef({ key: null, ts: 0, items: null });

  useEffect(() => {
    if (!open || !fetchOptions) return undefined;
    const now = Date.now();
    if (
      !debouncedQuery &&
      cacheRef.current.key === fetchOptions &&
      cacheRef.current.items &&
      now - cacheRef.current.ts < 30000
    ) {
      setOptions(cacheRef.current.items);
      setActiveIndex(-1);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);

    fetchOptions(debouncedQuery, controller.signal)
      .then((items) => {
        if (active) {
          const normalized = Array.isArray(items) ? items : [];
          if (!debouncedQuery) {
            cacheRef.current = { key: fetchOptions, ts: Date.now(), items: normalized };
          }
          setOptions(normalized);
          setActiveIndex(-1);
        }
      })
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError' && active) {
          setOptions([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [open, debouncedQuery, fetchOptions]);

  const resolvedOptions = React.useMemo(() => {
    const list = [...options];
    if (selectedOption && selectedOption._id && !list.some((o) => o._id === selectedOption._id)) {
      list.unshift(selectedOption);
    }
    if (allowAll) {
      return [{ _id: 'all', label: allLabel }, ...list];
    }
    return list;
  }, [options, selectedOption, allowAll, allLabel]);

  const currentLabel = React.useMemo(() => {
    if (allowAll && (value === 'all' || !value)) return allLabel;
    if (!value) return '';
    const match =
      resolvedOptions.find((o) => o._id === value) ||
      (selectedOption && selectedOption._id === value ? selectedOption : null);
    return match?.label || '';
  }, [value, allowAll, allLabel, resolvedOptions, selectedOption]);

  const handleSelect = (opt) => {
    onChange?.(opt._id, opt);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, resolvedOptions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && activeIndex >= 0 && resolvedOptions[activeIndex]) {
      e.preventDefault();
      handleSelect(resolvedOptions[activeIndex]);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && (
        <label id={labelId} className="block text-[13px] font-medium text-foreground">
          {label} {required && <span className="text-destructive">*</span>}
        </label>
      )}

      <div className="relative">
        <button
          type="button"
          role="combobox"
          aria-labelledby={label ? labelId : undefined}
          aria-label={!label ? (currentLabel || placeholder || 'Select option') : undefined}
          aria-expanded={open}
          aria-controls={listboxId}
          disabled={disabled}
          onClick={() => {
            setOpen((prev) => !prev);
            setTimeout(() => inputRef.current?.focus(), 20);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full h-9 px-3 rounded-[5px] border bg-surface text-left text-[13px] flex items-center justify-between gap-2 transition-colors focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 cursor-pointer ${
            value && value !== 'all' && !required && !disabled ? 'pr-12' : 'pr-8'
          } ${error ? 'border-destructive' : 'border-input hover:border-ring/60'}`}
        >
          <span className={`truncate ${currentLabel ? 'text-foreground' : 'text-muted-foreground'}`}>
            {currentLabel || placeholder}
          </span>
        </button>

        <div className="absolute inset-y-0 right-2 flex items-center gap-1 pointer-events-none">
          {value && value !== 'all' && !required && !disabled && (
            <button
              type="button"
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                onChange?.(allowAll ? 'all' : '', null);
              }}
              className="pointer-events-auto p-0.5 rounded-[4px] hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </div>
      </div>

      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-lg border border-border bg-surface-elevated shadow-[var(--iq-shadow-md)] overflow-hidden">
          <div className="p-2 border-b border-border flex items-center gap-2 bg-surface">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-56 overflow-y-auto p-1 text-xs"
          >
            {resolvedOptions.length === 0 ? (
              <li className="px-3 py-4 text-center text-muted-foreground">
                {loading ? 'Searching...' : 'No matching options'}
              </li>
            ) : (
              resolvedOptions.map((opt, idx) => {
                const isSelected = opt._id === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={opt._id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt)}
                    className={`px-2.5 py-2 rounded-md cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-accent text-accent-foreground font-medium'
                        : isActive
                        ? 'bg-surface-hover text-foreground'
                        : 'text-foreground hover:bg-surface-hover'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
