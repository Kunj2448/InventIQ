import React from 'react';
import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="min-h-screen w-full flex bg-background text-foreground">
      {/* Left Quiet Industrial Branding Column */}
      <aside aria-label="InventIQ Overview" className="hidden lg:flex lg:w-[44%] bg-[var(--iq-sidebar)] border-r border-border p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-primary text-primary-foreground font-bold text-sm tracking-tight">
            IQ
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground leading-none">
              InventIQ
            </h1>
            <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider mt-1">
              Retail Operations &amp; Inventory
            </p>
          </div>
        </div>

        <div className="space-y-4 max-w-md">
          <h2 className="text-3xl font-semibold text-foreground tracking-tight leading-snug">
            Precision billing, stock control, and store financials.
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Built for electronics stores, mobile accessory shops, and independent retailers to
            manage point-of-sale billing, procurement, and real-time inventory ledgers.
          </p>

          <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-border text-xs">
            <div>
              <dt className="text-muted-foreground">Counter Billing</dt>
              <dd className="font-semibold text-foreground mt-1">Barcode &amp; Cart</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Stock Control</dt>
              <dd className="font-semibold text-foreground mt-1">Live Stock Levels</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Store Financials</dt>
              <dd className="font-semibold text-foreground mt-1">Profit &amp; Reports</dd>
            </div>
          </dl>
        </div>

        <p className="text-xs text-muted-foreground">
          © 2026 InventIQ. Multi-company inventory &amp; operations platform.
        </p>
      </aside>

      {/* Right Sign-In Container */}
      <main className="w-full lg:w-[56%] flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
