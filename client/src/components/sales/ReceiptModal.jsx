import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import settingService from '@/services/settingService';
import { formatCurrency, formatDateTime } from '@/utils/formatters';

export function ReceiptModal({ isOpen, onClose, sale }) {
  const [biz, setBiz] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    settingService
      .getSettings()
      .then((res) => {
        if (res?.success && res.data?.settings) {
          setBiz(res.data.settings);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  if (!sale) return null;

  const paid =
    sale.paidAmount !== undefined && sale.paidAmount !== null
      ? Number(sale.paidAmount)
      : sale.paymentStatus === 'paid'
      ? Number(sale.totalAmount)
      : 0;
  const outstanding = Math.max(0, Number(sale.totalAmount) - paid);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="Receipt Preview"
      description={`Invoice ${sale.invoiceNumber}`}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Receipt</span>
          </Button>
        </>
      }
    >
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #inventiq-printable-receipt, #inventiq-printable-receipt * { visibility: visible !important; }
          #inventiq-printable-receipt {
            position: fixed;
            left: 0;
            top: 0;
            width: 80mm;
            padding: 6mm;
            border: none !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
        }
      `}</style>

      <div
        id="inventiq-printable-receipt"
        className="mx-auto max-w-[340px] rounded-md border border-border bg-white p-4 text-xs text-neutral-900 space-y-3 font-mono"
      >
        <div className="text-center border-b border-dashed border-neutral-300 pb-3 space-y-0.5">
          <p className="text-sm font-bold uppercase tracking-wide text-black">
            {biz?.businessName || 'InventIQ Retail'}
          </p>
          {biz?.address && <p className="text-[11px] text-neutral-600">{biz.address}</p>}
          {(biz?.city || biz?.state) && (
            <p className="text-[11px] text-neutral-600">
              {[biz.city, biz.state, biz.postalCode].filter(Boolean).join(', ')}
            </p>
          )}
          {biz?.phone && <p className="text-[11px] text-neutral-600">Tel: {biz.phone}</p>}
        </div>

        <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-300 pb-2.5">
          <div className="flex justify-between gap-2">
            <span className="text-neutral-600">Invoice:</span>
            <span className="font-semibold text-black">{sale.invoiceNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-neutral-600">Date:</span>
            <span className="tabular-nums">{formatDateTime(sale.saleDate)}</span>
          </div>
          {sale.soldBy?.fullName && (
            <div className="flex justify-between gap-2">
              <span className="text-neutral-600">Cashier:</span>
              <span>{sale.soldBy.fullName}</span>
            </div>
          )}
          {(sale.customerName || sale.customerPhone) && (
            <div className="flex justify-between gap-2">
              <span className="text-neutral-600">Customer:</span>
              <span className="text-right">
                {sale.customerName || 'Walk-in'}
                {sale.customerPhone ? ` (${sale.customerPhone})` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-2 border-b border-dashed border-neutral-300 pb-2.5">
          <div className="flex justify-between text-[10px] uppercase text-neutral-600 font-semibold">
            <span>Item</span>
            <span>Amount</span>
          </div>
          {(sale.items || []).map((item, idx) => (
            <div key={idx} className="space-y-0.5">
              <div className="flex justify-between items-start gap-2">
                <span className="font-medium text-black leading-snug">
                  {item.productNameSnapshot || item.product?.productName || 'Item'}
                </span>
                <span className="tabular-nums shrink-0 font-medium text-black">
                  {formatCurrency(item.subtotal, true)}
                </span>
              </div>
              <p className="text-[10px] text-neutral-600 tabular-nums">
                {item.quantity} {item.unitSnapshot || item.product?.unit || 'pcs'} ×{' '}
                {formatCurrency(item.sellingPrice, true)}
              </p>
            </div>
          ))}
        </div>

        <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-300 pb-2.5 tabular-nums">
          <div className="flex justify-between">
            <span className="text-neutral-600">Gross Subtotal:</span>
            <span>{formatCurrency(sale.grossAmount ?? sale.totalAmount, true)}</span>
          </div>
          {Number(sale.discountAmount || 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-600">Discount:</span>
              <span>-{formatCurrency(sale.discountAmount, true)}</span>
            </div>
          )}
          {Number(sale.taxAmount || 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-600">Tax:</span>
              <span>{formatCurrency(sale.taxAmount, true)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs font-bold pt-1 border-t border-neutral-300 text-black">
            <span>TOTAL PAYABLE:</span>
            <span>{formatCurrency(sale.totalAmount, true)}</span>
          </div>
        </div>

        <div className="space-y-1 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-neutral-600">Payment:</span>
            <span className="uppercase">
              {String(sale.paymentMethod || 'cash').replace(/_/g, ' ')} · {sale.paymentStatus}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">Paid Amount:</span>
            <span>{formatCurrency(paid, true)}</span>
          </div>
          {outstanding > 0 && (
            <div className="flex justify-between font-semibold text-black">
              <span>Balance Due:</span>
              <span>{formatCurrency(outstanding, true)}</span>
            </div>
          )}
          {Number(sale.changeDue || 0) > 0 && (
            <div className="flex justify-between">
              <span>Change Due:</span>
              <span>{formatCurrency(sale.changeDue, true)}</span>
            </div>
          )}
        </div>

        <p className="text-center text-[10px] text-neutral-600 pt-2 border-t border-dashed border-neutral-300">
          {biz?.invoiceFooter || 'Thank you for your business!'}
        </p>
      </div>
    </Dialog>
  );
}
