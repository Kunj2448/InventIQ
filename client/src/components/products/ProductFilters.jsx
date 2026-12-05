import React, { useState, useCallback } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';

const UNIT_FILTER_OPTIONS = [
  { value: 'all', label: 'All Units' },
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'unit', label: 'Unit (unit)' },
  { value: 'box', label: 'Box (box)' },
  { value: 'pack', label: 'Pack (pack)' },
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'g', label: 'Grams (g)' },
  { value: 'ltr', label: 'Liters (ltr)' },
  { value: 'ml', label: 'Milliliters (ml)' },
  { value: 'meter', label: 'Meters (meter)' },
  { value: 'other', label: 'Other' },
];

export function ProductFilters({
  search,
  onSearchChange,
  category,
  selectedCategoryObj,
  onCategoryChange,
  supplier,
  selectedSupplierObj,
  onSupplierChange,
  unit,
  onUnitChange,
  minPrice,
  maxPrice,
  onPriceRangeChange,
  minStock,
  maxStock,
  onStockRangeChange,
  isAdmin = false,
  onResetAll,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const fetchCategories = useCallback(async (q, signal) => {
    const res = await categoryService.getCategoryOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const fetchSuppliers = useCallback(async (q, signal) => {
    const res = await supplierService.getSupplierOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const activeChips = [];
  if (search.trim()) {
    activeChips.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onClear: () => onSearchChange(''),
    });
  }
  if (category && category !== 'all') {
    activeChips.push({
      key: 'category',
      label: `Category: ${selectedCategoryObj?.label || 'Filtered'}`,
      onClear: () => onCategoryChange('all', null),
    });
  }
  if (isAdmin && supplier && supplier !== 'all') {
    activeChips.push({
      key: 'supplier',
      label: `Supplier: ${selectedSupplierObj?.label || 'Filtered'}`,
      onClear: () => onSupplierChange('all', null),
    });
  }
  if (unit && unit !== 'all') {
    activeChips.push({
      key: 'unit',
      label: `Unit: ${unit}`,
      onClear: () => onUnitChange('all'),
    });
  }
  if (minPrice !== '' || maxPrice !== '') {
    activeChips.push({
      key: 'price',
      label: `Price: ${minPrice || '0'} – ${maxPrice || '∞'}`,
      onClear: () => onPriceRangeChange('', ''),
    });
  }
  if (minStock !== '' || maxStock !== '') {
    activeChips.push({
      key: 'stock',
      label: `Stock: ${minStock || '0'} – ${maxStock || '∞'}`,
      onClear: () => onStockRangeChange('', ''),
    });
  }

  return (
    <div className="rounded-lg border border-border bg-surface p-3.5 space-y-3 shadow-[var(--iq-shadow-xs)]">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5 relative">
          <label htmlFor="product-search-input" className="sr-only">
            Search products by name, SKU, or barcode
          </label>
          <div className="relative">
            <Search
              className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="product-search-input"
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by product name, SKU, or barcode..."
              className="w-full h-9 pl-9 pr-8 rounded-md border border-input bg-surface text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className={isAdmin ? 'md:col-span-3' : 'md:col-span-4'}>
          <SearchableSelect
            value={category}
            selectedOption={selectedCategoryObj}
            onChange={onCategoryChange}
            fetchOptions={fetchCategories}
            allowAll
            allLabel="All Categories"
            placeholder="All Categories"
            searchPlaceholder="Filter categories..."
          />
        </div>

        {isAdmin && (
          <div className="md:col-span-2">
            <SearchableSelect
              value={supplier}
              selectedOption={selectedSupplierObj}
              onChange={onSupplierChange}
              fetchOptions={fetchSuppliers}
              allowAll
              allLabel="All Suppliers"
              placeholder="All Suppliers"
              searchPlaceholder="Filter suppliers..."
            />
          </div>
        )}

        <div className={isAdmin ? 'md:col-span-2 flex justify-end' : 'md:col-span-3 flex justify-end'}>
          <Button
            type="button"
            variant={showAdvanced ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowAdvanced((prev) => !prev)}
            aria-expanded={showAdvanced}
            className="w-full md:w-auto h-9"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            {activeChips.length > 0 && (
              <Badge variant="primary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                {activeChips.length}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      {showAdvanced && (
        <div className="pt-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Select
            label="Unit"
            options={UNIT_FILTER_OPTIONS}
            value={unit}
            onChange={(e) => onUnitChange(e.target.value)}
          />
          <Input
            label="Min Selling Price (₹)"
            type="number"
            min="0"
            placeholder="0"
            value={minPrice}
            onChange={(e) => onPriceRangeChange(e.target.value, maxPrice)}
          />
          <Input
            label="Max Selling Price (₹)"
            type="number"
            min="0"
            placeholder="Any"
            value={maxPrice}
            onChange={(e) => onPriceRangeChange(minPrice, e.target.value)}
          />
          <Input
            label="Min Stock"
            type="number"
            min="0"
            placeholder="0"
            value={minStock}
            onChange={(e) => onStockRangeChange(e.target.value, maxStock)}
          />
          <Input
            label="Max Stock"
            type="number"
            min="0"
            placeholder="Any"
            value={maxStock}
            onChange={(e) => onStockRangeChange(minStock, e.target.value)}
          />
        </div>
      )}

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-muted/40 text-xs text-foreground"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                aria-label={`Remove ${chip.label}`}
                onClick={chip.onClear}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onResetAll}
            className="text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      )}
    </div>
  );
}
