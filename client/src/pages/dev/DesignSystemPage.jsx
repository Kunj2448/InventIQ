import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Monitor,
  Plus,
  Trash2,
  MoreHorizontal,
  IndianRupee,
  Package,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea, Select, Checkbox, Switch } from '@/components/ui/FormControls';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/Table';
import { Dialog, DropdownMenu, Tooltip } from '@/components/ui/Dialog';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';
import { SectionHeader, KeyValueList, Avatar, Divider } from '@/components/ui/DataDisplay';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorCard } from '@/components/common/ErrorCard';
import { MetricCard } from '@/components/dashboard/MetricCard';
import {
  CHART_COLORS,
  CHART_AXIS_PROPS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from '@/lib/chartTheme';

// Static demonstration data strictly for dev showcase
const DEMO_CHART = [
  { day: 'Mon', sales: 18400, purchases: 9200 },
  { day: 'Tue', sales: 24100, purchases: 12000 },
  { day: 'Wed', sales: 19800, purchases: 8500 },
  { day: 'Thu', sales: 31200, purchases: 14000 },
  { day: 'Fri', sales: 28900, purchases: 11200 },
];

const DEMO_ROWS = [
  { sku: 'SKU-101', name: 'Anker 65W GaN Charger', stock: 24, price: '₹2,499.00', status: 'in_stock' },
  { sku: 'SKU-102', name: 'USB-C Braided Cable 2m', stock: 3, price: '₹499.00', status: 'low_stock' },
  { sku: 'SKU-103', name: 'MagSafe Power Bank 10K', stock: 0, price: '₹3,199.00', status: 'out_of_stock' },
];

const TOKEN_SWATCHES = [
  { name: 'Background', varName: '--iq-background', hex: 'bg-background' },
  { name: 'Surface', varName: '--iq-surface', hex: 'bg-surface' },
  { name: 'Primary', varName: '--iq-primary', hex: 'bg-primary' },
  { name: 'Muted', varName: '--iq-muted', hex: 'bg-muted' },
  { name: 'Success', varName: '--iq-success', hex: 'bg-[var(--iq-success)]' },
  { name: 'Warning', varName: '--iq-warning', hex: 'bg-[var(--iq-warning)]' },
  { name: 'Destructive', varName: '--iq-destructive', hex: 'bg-destructive' },
  { name: 'Info', varName: '--iq-info', hex: 'bg-[var(--iq-info)]' },
];

export function DesignSystemPage() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [switchVal, setSwitchVal] = useState(true);
  const [checkboxVal, setCheckboxVal] = useState(true);
  const [skuInput, setSkuInput] = useState('');

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Header & Theme Switcher */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border pb-6">
          <div>
            <Badge variant="primary" showDot>
              Dev Showcase • Static Demonstration Data Only
            </Badge>
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight mt-2">
              InventIQ Design System
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Semantic tokens, Inter typography, accessible primitives, and light/dark theme foundation.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-surface border border-border rounded-lg p-1 self-start">
            {[
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'system', label: 'System', icon: Monitor },
            ].map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={theme === item.id ? 'primary' : 'ghost'}
                onClick={() => setTheme(item.id)}
              >
                <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </Button>
            ))}
          </div>
        </div>

        {/* Color Tokens & Typography */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Semantic Color Tokens ({resolvedTheme} mode)</CardTitle>
              <CardDescription>CSS variables mapped in Tailwind v4 @theme</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TOKEN_SWATCHES.map((sw) => (
                <div key={sw.name} className="space-y-1.5">
                  <div className={`h-12 rounded-md border border-border ${sw.hex}`} />
                  <p className="text-xs font-medium text-foreground">{sw.name}</p>
                  <p className="text-[11px] text-muted-foreground font-mono">{sw.varName}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Typography & Radius Scale</CardTitle>
              <CardDescription>Inter Variable with tabular-nums for financial clarity</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <p className="text-[28px] font-bold tracking-tight">Page Title (28–32px)</p>
                <p className="text-xl font-semibold">Section Title (20–24px)</p>
                <p className="text-base font-semibold">Card Title (15–16px)</p>
                <p className="text-sm">Standard body text (14px) for daily workflows.</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Financial Figure: ₹1,25,450.50 • Caption (12px)
                </p>
              </div>
              <Divider />
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="px-3 py-1.5 bg-muted border border-border rounded-[var(--iq-radius-sm)]">sm (6px)</span>
                <span className="px-3 py-1.5 bg-muted border border-border rounded-[var(--iq-radius-md)]">md (8px)</span>
                <span className="px-3 py-1.5 bg-muted border border-border rounded-[var(--iq-radius-lg)]">lg (12px)</span>
                <span className="px-3 py-1.5 bg-muted border border-border rounded-[var(--iq-radius-xl)]">xl (16px)</span>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Buttons & Status Badges */}
        <section className="space-y-4">
          <SectionHeader title="Buttons & Status Badges" description="Consistent hierarchy, loading states, and accessible indicators" />
          <Card>
            <CardContent className="pt-5 space-y-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="primary">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Primary</span>
                </Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Destructive</span>
                </Button>
                <Button variant="link">Link Action</Button>
                <Button variant="primary" isLoading>
                  Saving
                </Button>
                <Button variant="secondary" disabled>
                  Disabled
                </Button>
                <Button variant="outline" size="icon" aria-label="More options">
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <Divider />

              <div className="flex flex-wrap items-center gap-2">
                {[
                  'active',
                  'inactive',
                  'archived',
                  'completed',
                  'cancelled',
                  'paid',
                  'pending',
                  'partial',
                  'unpaid',
                  'in_stock',
                  'low_stock',
                  'out_of_stock',
                ].map((s) => (
                  <StatusBadge key={s} status={s} />
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Forms */}
        <section className="space-y-4">
          <SectionHeader title="Form Controls" description="Auto-linked labels, aria-invalid, and validation feedback" />
          <Card>
            <CardContent className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              <Input
                label="Product Name"
                required
                placeholder="e.g., USB-C Fast Charger"
                helperText="Displayed on customer invoices and POS."
              />
              <Input
                label="SKU Code"
                required
                value={skuInput}
                onChange={(e) => setSkuInput(e.target.value)}
                placeholder="SKU-101"
                error={skuInput.length === 1 ? 'SKU must be at least 2 characters.' : ''}
              />
              <Select
                label="Unit of Measure"
                options={[
                  { value: 'pcs', label: 'Pieces (pcs)' },
                  { value: 'box', label: 'Box (box)' },
                  { value: 'kg', label: 'Kilogram (kg)' },
                ]}
              />
              <Textarea label="Internal Notes" placeholder="Optional supplier notes..." rows={2} />
              <div className="flex flex-wrap items-center gap-6 md:col-span-2 pt-1">
                <Checkbox
                  label="Track inventory ledger movements"
                  description="Automatically records stock-in and stock-out entries."
                  checked={checkboxVal}
                  onChange={(e) => setCheckboxVal(e.target.checked)}
                />
                <Switch
                  label="Active for POS sales"
                  checked={switchVal}
                  onCheckedChange={setSwitchVal}
                />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Metric Cards */}
        <section className="space-y-4">
          <SectionHeader title="Metric & Data Display Cards" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Demo Revenue (Static)"
              value="₹1,25,450.00"
              subtitle="18 completed orders"
              growthPct={12.4}
              icon={IndianRupee}
            />
            <MetricCard
              title="Historical Gross Profit"
              value={null}
              subtitle="Legacy cost unavailable"
              icon={TrendingUp}
            />
            <MetricCard
              title="Active Catalog"
              value={142}
              subtitle="8 low-stock items"
              icon={Package}
            />
            <MetricCard title="Loading Metric" loading />
          </div>
        </section>

        {/* Overlays & Feedback */}
        <section className="space-y-4">
          <SectionHeader title="Dialogs, Dropdowns, Tooltips & Feedback" />
          <Card>
            <CardContent className="pt-5 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => setDialogOpen(true)}>Open Dialog</Button>
                <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                  Open Destructive Confirm
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    toast({
                      variant: 'success',
                      title: 'Inventory Updated',
                      message: 'Stock levels synchronized successfully.',
                    })
                  }
                >
                  Trigger Success Toast
                </Button>
                <DropdownMenu
                  trigger={
                    <Button variant="outline">
                      <span>Actions Menu</span>
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  }
                  items={[
                    { label: 'View Details', onClick: () => toast({ variant: 'info', message: 'Viewing details' }) },
                    { label: 'Archive Product', destructive: true, onClick: () => setConfirmOpen(true) },
                  ]}
                />
                <Tooltip content="Uses Asia/Kolkata business timezone">
                  <Button variant="ghost" size="sm">
                    Hover or Focus Me
                  </Button>
                </Tooltip>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <InlineAlert variant="success" title="Transaction Committed">
                  Stock and InventoryLog updated atomically.
                </InlineAlert>
                <InlineAlert variant="warning" title="Historical Cost Notice">
                  Legacy transactions without cost snapshots show Unavailable.
                </InlineAlert>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <EmptyState
                  title="No matching items"
                  description="Adjust your filters or add a new catalog item."
                  actionLabel="Reset Filters"
                  onAction={() => toast({ variant: 'info', message: 'Filters reset' })}
                />
                <ErrorCard
                  title="Sample Connection Error"
                  message="Unable to reach inventory service."
                  onRetry={() => toast({ variant: 'info', message: 'Retrying request...' })}
                />
              </div>

              <SkeletonTable rows={3} columns={4} />
            </CardContent>
          </Card>
        </section>

        {/* Table & Chart */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <SectionHeader title="Table Foundation" />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead align="right">Stock</TableHead>
                  <TableHead align="right">Selling Price</TableHead>
                  <TableHead align="center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {DEMO_ROWS.map((r) => (
                  <TableRow key={r.sku}>
                    <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell numeric>{r.stock}</TableCell>
                    <TableCell numeric>{r.price}</TableCell>
                    <TableCell align="center">
                      <StatusBadge status={r.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <Card>
              <CardHeader>
                <CardTitle>Summary Key-Value & Avatars</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar name="Kunj Vaghani" />
                  <Avatar name="Sam Rivera" size="sm" />
                </div>
                <KeyValueList
                  items={[
                    { label: 'Gross Sales', value: '₹42,500.00' },
                    { label: 'Discounts', value: '₹1,500.00' },
                    { label: 'Net Sales (Excl. Tax)', value: '₹41,000.00' },
                  ]}
                />
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <SectionHeader title="Chart Foundation (Static Demo)" />
            <Card>
              <CardHeader>
                <CardTitle>Weekly Sales vs Purchases</CardTitle>
                <CardDescription>Theme-aware Recharts semantic palette</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={DEMO_CHART}>
                    <CartesianGrid {...CHART_GRID_PROPS} />
                    <XAxis dataKey="day" {...CHART_AXIS_PROPS} />
                    <YAxis {...CHART_AXIS_PROPS} />
                    <RechartsTooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Bar dataKey="sales" name="Sales" fill={CHART_COLORS.sales} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="purchases" name="Purchases" fill={CHART_COLORS.purchases} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </section>
      </div>

      <Dialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Accessible Dialog Example"
        description="Supports Escape key, backdrop click, focus trapping, and focus restoration."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setDialogOpen(false)}>Save Changes</Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          All interactive elements inside this dialog are keyboard-reachable via Tab and Shift+Tab.
        </p>
      </Dialog>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast({ variant: 'warning', title: 'Archived', message: 'Product archived safely.' });
        }}
        title="Archive Product?"
        message="Archiving removes this product from active POS selection while preserving historical sales and inventory valuation."
        confirmText="Archive Product"
      />
    </div>
  );
}

