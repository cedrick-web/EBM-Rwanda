import React from 'react';
import { Printer, ShieldCheck, X } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatRwf } from '../domain/money';
import type { Business, Language, Sale } from '../domain/types';

interface EbmReceiptModalProps {
  sale: Sale;
  business: Business;
  language: Language;
  onClose: () => void;
}

/** Deterministic SVG QR-like matrix derived from receipt signature for crisp fiscal display */
function FiscalQrGraphic({ value }: { value: string }) {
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
      className="w-24 h-24 mx-auto border border-slate-200 p-1 bg-white"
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
  onClose,
}) => {
  const t = getTranslations(language);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ebm-receipt-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
        <div className="no-print px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900" id="ebm-receipt-title">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>{t.pos.receiptTitle}</span>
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

        <div className="p-6 text-xs text-slate-800 font-mono space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-4 space-y-1">
            <div className="font-display text-base font-bold text-slate-900">{business.name}</div>
            <div>TIN: {business.tin}</div>
            <div>{sale.branchName} · {business.address}</div>
            <div>Tel: {business.phone}</div>
            <div
              className={`pt-1 text-[11px] font-sans font-semibold ${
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
            <div className="flex justify-between">
              <span>Receipt #:</span>
              <span className="font-semibold">{sale.receiptNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>{t.pos.cisDate}:</span>
              <span>{sale.ebm.cisDateTime}</span>
            </div>
            <div className="flex justify-between">
              <span>Cashier:</span>
              <span>{sale.cashierName}</span>
            </div>
            {sale.customerName && (
              <div className="flex justify-between">
                <span>Client:</span>
                <span>
                  {sale.customerName}
                  {sale.customerTin ? ` (TIN: ${sale.customerTin})` : ''}
                </span>
              </div>
            )}
          </div>

          <div className="border-b border-dashed border-slate-300 pb-3 space-y-2">
            {sale.items.map((item) => (
              <div key={item.id} className="space-y-0.5">
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>{item.productName}</span>
                  <span>{formatRwf(item.lineTotal)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>
                    {item.quantity} x {formatRwf(item.unitPrice)}
                  </span>
                  <span>{item.taxCategory === 'B_VAT_18' ? 'B-18%' : item.taxCategory === 'A_EXEMPT' ? 'A-EX' : 'C-0%'}</span>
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
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
              <span>{t.common.total}:</span>
              <span>{formatRwf(sale.total)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-600 pt-1">
              <span>{t.paymentMethods[sale.paymentMethod]}:</span>
              <span>{formatRwf(sale.amountPaid)}</span>
            </div>
          </div>

          <div className="text-center space-y-2">
            <div className="font-sans text-[11px] font-semibold text-slate-700">
              {t.pos.ebmFiscalInfo}
            </div>
            <div className="text-[11px] space-y-0.5 text-slate-600">
              <div>SDC ID: {sale.ebm.sdcId} · MRC: {sale.ebm.mrc}</div>
              <div>RC/TC: {sale.ebm.receiptCounter}/{sale.ebm.totalCounter}</div>
              <div>SIG: {sale.ebm.receiptSignature}</div>
              <div className="truncate">INT: {sale.ebm.internalData}</div>
            </div>
            <FiscalQrGraphic value={sale.ebm.qrPayload} />
            <div className="font-sans text-[11px] text-slate-500 pt-1">{business.receiptFooter}</div>
          </div>
        </div>

        <div className="no-print px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-lg flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            {t.common.print}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
          >
            {t.pos.newSale}
          </button>
        </div>
      </div>
    </div>
  );
};
