import React, { useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, Printer, Share2, ShieldCheck, X } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { formatShareableReceiptText, getSalePaymentAllocations } from '../domain/posAdvanced';
import type { Business, Language, Sale, SaleReturnRecord } from '../domain/types';

interface EbmReceiptModalProps {
  sale: Sale;
  business: Business;
  language: Language;
  saleReturns?: SaleReturnRecord[];
  onClose: () => void;
}

type PrintFormat = 'standard' | '80mm' | '58mm';

/** Deterministic SVG QR-like matrix derived from receipt signature for crisp fiscal display */
function FiscalQrGraphic({ value, compact = false }: { value: string; compact?: boolean }) {
  const size = 15;
  const cells: boolean[] = [];
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const isCornerFinder =
        (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
      if (isCornerFinder) {
        const inner =
          (r >= 1 && r <= 2 && c >= 1 && c <= 2) ||
          (r >= 1 && r <= 2 && c >= size - 3 && c <= size - 2) ||
          (r >= size - 3 && r <= size - 2 && c >= 1 && c <= 2);
        const border =
          r === 0 || r === 3 || c === 0 || c === 3 ||
          r === size - 1 || r === size - 4 || c === size - 1 || c === size - 4;
        cells.push(border || inner);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        cells.push((hash & 1) === 1);
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={`${compact ? 'w-16 h-16' : 'w-24 h-24'} mx-auto border border-slate-200 p-1 bg-white`}
      aria-label="EBM Fiscal Verification QR Matrix"
    >
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const x = idx % size;
        const y = Math.floor(idx / size);
        return <rect key={idx} x={x} y={y} width={1} height={1} fill="#0f172a" />;
      })}
    </svg>
  );
}

export const EbmReceiptModal: React.FC<EbmReceiptModalProps> = ({
  sale,
  business,
  language,
  saleReturns = [],
  onClose,
}) => {
  const t = getTranslations(language);
  const [printFormat, setPrintFormat] = useState<PrintFormat>('80mm');
  const [copied, setCopied] = useState(false);

  const paymentAllocations = useMemo(() => getSalePaymentAllocations(sale), [sale]);
  const linkedReturns = useMemo(
    () => saleReturns.filter((r) => r.saleId === sale.id),
    [saleReturns, sale.id]
  );
  const totalRefunded = useMemo(
    () => linkedReturns.reduce((sum, r) => sum + r.refundTotal, 0),
    [linkedReturns]
  );

  const shareText = useMemo(
    () => formatShareableReceiptText(sale, business, language, linkedReturns),
    [sale, business, language, linkedReturns]
  );

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText]
  );

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator.share !== 'function') {
      await handleCopyText();
      return;
    }
    try {
      await navigator.share({
        title: `${business.name} - ${sale.receiptNumber}`,
        text: shareText,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const isCompact = printFormat === '58mm';

  return (
    <div
      data-print-backdrop="true"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ebm-receipt-title"
    >
      <div
        data-print-card="true"
        className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden my-auto"
      >
        <div className="no-print px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900" id="ebm-receipt-title">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>{t.pos.receiptTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-200/70 rounded-lg p-0.5 text-[11px] font-medium">
              {(
                [
                  { id: 'standard', label: t.posAdvanced.thermalStandard },
                  { id: '80mm', label: t.posAdvanced.thermal80mm },
                  { id: '58mm', label: t.posAdvanced.thermal58mm },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPrintFormat(opt.id)}
                  className={`px-2 py-1 rounded-md transition-colors ${
                    printFormat === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-slate-50/40 max-h-[70vh] overflow-y-auto">
          <div
            id="ebm-receipt-printable"
            data-print-sheet="receipt"
            data-thermal-width={printFormat}
            className={`mx-auto bg-white text-slate-800 font-mono space-y-3.5 transition-all ${
              printFormat === '58mm'
                ? 'max-w-[235px] border border-dashed border-slate-300 p-3 text-[10px]'
                : printFormat === '80mm'
                  ? 'max-w-[320px] border border-dashed border-slate-300 p-4 text-[11px]'
                  : 'w-full p-2 text-xs'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-300 pb-3.5 space-y-1">
              <div className={`font-display font-bold text-slate-900 ${isCompact ? 'text-sm' : 'text-base'}`}>
                {business.name}
              </div>
              <div>TIN: {business.tin}</div>
              <div>
                {sale.branchName} · {business.address}
              </div>
              <div>Tel: {business.phone}</div>
              <div
                className={`pt-1 font-sans font-semibold ${isCompact ? 'text-[10px]' : 'text-[11px]'} ${
                  sale.ebm.syncStatus === 'verified_production' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {sale.ebm.ebmVersion} ·{' '}
                {sale.ebm.syncStatus === 'queued_offline'
                  ? language === 'rw'
                    ? 'BIKIRI KU MURONGO WO KUGENDA (OFFLINE)'
                    : 'OFFLINE QUEUED — PENDING EBM SEAL'
                  : sale.ebm.syncStatus === 'verified_production'
                    ? language === 'rw'
                      ? 'RRA PRODUCTION YEMEJWE'
                      : 'RRA EBM PRODUCTION VERIFIED'
                    : 'SANDBOX SIMULATION'}
              </div>
            </div>

            {sale.ebm.syncStatus === 'queued_offline' && (
              <div className="font-sans text-[11px] leading-relaxed rounded-lg border border-amber-200 bg-amber-50 text-amber-900 p-2.5">
                {language === 'rw'
                  ? 'Iyi nyemezabuguzi yabitswe neza mu bubiko bw’ikoranabuhanga (Offline). Irashyirwaho umukono wa RRA EBM mu gicu mu buryo bwikora interineti igarutse.'
                  : 'Saved locally while offline. It will receive its official RRA EBM cryptographic signature automatically once internet returns.'}
              </div>
            )}

            <div className="space-y-1 border-b border-dashed border-slate-300 pb-3">
              <div className="flex justify-between gap-2">
                <span>Receipt #:</span>
                <span className="font-semibold">{sale.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>{t.pos.cisDate}:</span>
                <span className="text-right">{sale.ebm.cisDateTime}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Cashier:</span>
                <span>{sale.cashierName}</span>
              </div>
              {sale.customerName && (
                <div className="flex justify-between gap-2">
                  <span>Client:</span>
                  <span className="text-right">
                    {sale.customerName}
                    {sale.customerTin ? ` (TIN: ${sale.customerTin})` : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="border-b border-dashed border-slate-300 pb-3 space-y-2">
              {sale.items.map((item) => (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex justify-between gap-2 font-semibold text-slate-900">
                    <span className="truncate">{item.productName}</span>
                    <span className="shrink-0">{formatRwf(item.lineTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>
                      {item.quantity} x {formatRwf(item.unitPrice)}
                    </span>
                    <span>
                      {item.taxCategory === 'B_VAT_18'
                        ? 'B-18%'
                        : item.taxCategory === 'A_EXEMPT'
                          ? 'A-EX'
                          : 'C-0%'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1 border-b border-dashed border-slate-300 pb-3 tabular-nums">
              <div className="flex justify-between">
                <span>Total A-Exempt:</span>
                <span>{formatRwf(sale.ebm.taxBreakdown.exemptA)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total B-Taxable (Net):</span>
                <span>{formatRwf(sale.ebm.taxBreakdown.taxableB)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total B-VAT (18%):</span>
                <span>{formatRwf(sale.ebm.taxBreakdown.vatB18)}</span>
              </div>
              {sale.ebm.taxBreakdown.zeroRatedC > 0 && (
                <div className="flex justify-between">
                  <span>Total C-Zero (0%):</span>
                  <span>{formatRwf(sale.ebm.taxBreakdown.zeroRatedC)}</span>
                </div>
              )}
              {(sale.ebm.taxBreakdown.localLevy ?? sale.localLevyAmount ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>Local Levy ({((sale.localLevyRate ?? 0) * 100).toFixed(0)}%):</span>
                  <span>{formatRwf(sale.ebm.taxBreakdown.localLevy ?? sale.localLevyAmount ?? 0)}</span>
                </div>
              )}
              {sale.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>{t.common.discount}:</span>
                  <span>-{formatRwf(sale.discountTotal)}</span>
                </div>
              )}
              <div className={`flex justify-between font-bold text-slate-900 pt-1 ${isCompact ? 'text-xs' : 'text-sm'}`}>
                <span>{t.common.total}:</span>
                <span>{formatRwf(sale.total)}</span>
              </div>

              {paymentAllocations.length > 1 ? (
                <div className="pt-1.5 space-y-0.5 text-[10px] text-slate-600">
                  <div className="font-semibold text-slate-700">{t.posAdvanced.splitBreakdownLabel}:</div>
                  {paymentAllocations.map((alloc, i) => (
                    <div key={`${alloc.method}-${i}`} className="flex justify-between">
                      <span>
                        {t.paymentMethods[alloc.method]}
                        {alloc.reference ? ` (${alloc.reference})` : ''}
                      </span>
                      <span>{formatRwf(alloc.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex justify-between text-[11px] text-slate-600 pt-1">
                  <span>{t.paymentMethods[sale.paymentMethod]}:</span>
                  <span>{formatRwf(sale.amountPaid)}</span>
                </div>
              )}
            </div>

            {linkedReturns.length > 0 && (
              <div className="border-b border-dashed border-slate-300 pb-3 space-y-1.5 text-[10px] text-rose-800">
                <div className="font-semibold uppercase tracking-wide">
                  {t.posAdvanced.creditNotesSection}
                </div>
                {linkedReturns.map((ret) => (
                  <div key={ret.id} className="bg-rose-50/70 rounded p-2 space-y-0.5 border border-rose-200">
                    <div className="flex justify-between font-semibold">
                      <span>{ret.creditNoteNumber}</span>
                      <span>-{formatRwf(ret.refundTotal)}</span>
                    </div>
                    <div className="text-slate-600">{formatKigaliDateTime(ret.createdAt)} · {ret.reason}</div>
                    <div className="text-slate-600">
                      {ret.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                    </div>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-slate-900 pt-1">
                  <span>Net Retained:</span>
                  <span>{formatRwf(Math.max(0, sale.total - totalRefunded))}</span>
                </div>
              </div>
            )}

            <div className="text-center space-y-2">
              <div className="font-sans text-[11px] font-semibold text-slate-700">
                {t.pos.ebmFiscalInfo}
              </div>
              <div className="text-[10px] space-y-0.5 text-slate-600 break-all">
                <div>
                  SDC ID: {sale.ebm.sdcId} · MRC: {sale.ebm.mrc}
                </div>
                <div>
                  RC/TC: {sale.ebm.receiptCounter}/{sale.ebm.totalCounter}
                </div>
                <div>SIG: {sale.ebm.receiptSignature}</div>
                <div className="truncate">INT: {sale.ebm.internalData}</div>
              </div>
              <FiscalQrGraphic value={sale.ebm.qrPayload} compact={isCompact} />
              <div className="font-sans text-[11px] text-slate-500 pt-1">{business.receiptFooter}</div>
            </div>
          </div>
        </div>

        <div className="no-print px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.posAdvanced.copiedReceiptText : t.posAdvanced.copyReceiptText}</span>
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 text-xs font-medium border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg inline-flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{t.posAdvanced.whatsappShare}</span>
            </a>
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{t.posAdvanced.shareReceipt}</span>
            </button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-lg inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.common.print}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
            >
              {t.pos.newSale}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
