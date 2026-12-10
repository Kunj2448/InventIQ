import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Package, ArrowRight, Loader2 } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { getAuthorizedNavItems } from '@/config/navigation';
import { useAuth } from '@/context/AuthContext';
import productService from '@/services/productService';
import { formatCurrency } from '@/utils/formatters';

export function CommandPalette({ isOpen, onOpenChange }) {
  const navigate = useNavigate();
  const { user, workspace, permissions, isAdmin } = useAuth();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [products, setProducts] = useState([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const inputRef = useRef(null);

  const navItems = useMemo(
    () =>
      getAuthorizedNavItems({
        role: user?.role,
        companyRole: workspace?.companyRole,
        isAdmin,
        permissions,
        includeStaffAccount: true,
      }),
    [user?.role, workspace?.companyRole, isAdmin, permissions]
  );

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.groupLabel.toLowerCase().includes(q) ||
        item.keywords?.some((k) => k.includes(q))
    );
  }, [navItems, query]);

  // Debounced, cancellable database product search (min 2 chars, bounded to 5 items)
  useEffect(() => {
    if (!isOpen) return undefined;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setProducts([]);
      setSearchingProducts(false);
      setSearchError(null);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      setSearchError(null);
      try {
        const res = await productService.getProducts({ search: trimmed, limit: 5 }, controller.signal);
        if (!controller.signal.aborted && res?.success && res?.data?.products) {
          setProducts(res.data.products);
        }
      } catch (err) {
        if (!controller.signal.aborted && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setSearchError('Unable to search products right now.');
          setProducts([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingProducts(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  // Reset state on open/close
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setProducts([]);
      setSearchError(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        const tag = document.activeElement?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          document.activeElement?.isContentEditable;
        if (isEditable && !isOpen) return;

        e.preventDefault();
        onOpenChange(!isOpen);
      }
    };
    document.addEventListener('keydown', handleGlobalKey);
    return () => document.removeEventListener('keydown', handleGlobalKey);
  }, [isOpen, onOpenChange]);

  const combinedResults = useMemo(() => {
    const navEntries = filteredNav.map((item) => ({
      type: 'nav',
      id: `nav-${item.id}`,
      label: item.label,
      subtitle: item.groupLabel,
      icon: item.icon,
      path: item.path,
    }));

    const prodEntries = products.map((p) => ({
      type: 'product',
      id: `prod-${p._id}`,
      label: p.productName,
      subtitle: `${p.sku} • Stock: ${p.stockQuantity} ${p.unit || 'pcs'} • ${formatCurrency(p.sellingPrice)}`,
      icon: Package,
      path: `/products?search=${encodeURIComponent(p.sku || p.productName || '')}`,
    }));

    return [...navEntries, ...prodEntries];
  }, [filteredNav, products]);

  const handleSelect = (entry) => {
    if (!entry) return;
    onOpenChange(false);
    navigate(entry.path);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (combinedResults.length > 0 ? (prev + 1) % combinedResults.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        combinedResults.length > 0
          ? (prev - 1 + combinedResults.length) % combinedResults.length
          : 0
      );
    } else if (e.key === 'Enter' && combinedResults[activeIndex]) {
      e.preventDefault();
      handleSelect(combinedResults[activeIndex]);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => onOpenChange(false)}
      size="md"
      className="p-0"
    >
      <div className="flex flex-col" onKeyDown={handleKeyDown}>
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search navigation or products"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to page or search products (min 2 chars)..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {searchingProducts && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" aria-hidden="true" />
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded border border-border text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3">
          {combinedResults.length === 0 && !searchingProducts ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No matching pages or products found.
            </p>
          ) : (
            <>
              {filteredNav.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Navigation
                  </p>
                  {filteredNav.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = activeIndex === idx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect({ path: item.path })}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                          isActive ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-surface-hover'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="font-medium">{item.label}</span>
                        </span>
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <span>{item.groupLabel}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {query.trim().length >= 2 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Catalog Products
                  </p>
                  {searchError ? (
                    <p className="px-3 py-2 text-xs text-destructive">{searchError}</p>
                  ) : products.length === 0 && !searchingProducts ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      No matching products found.
                    </p>
                  ) : (
                    products.map((p, idx) => {
                      const combinedIdx = filteredNav.length + idx;
                      const isActive = activeIndex === combinedIdx;
                      return (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => handleSelect({ path: '/products' })}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                            isActive ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-surface-hover'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="font-medium truncate">{p.productName}</span>
                          </span>
                          <span className="text-[11px] text-muted-foreground tabular-nums shrink-0 ml-2">
                            {p.sku} • {p.stockQuantity} {p.unit || 'pcs'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
