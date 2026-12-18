import React, { useMemo, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import type {
  ExpiryRiskItem,
  InventoryIntelligenceReport,
  PerformanceClass,
} from '../../domain/inventoryIntelligence';
import { formatRwf } from '../../domain/money';
import type { Language, Product, Supplier } from '../../domain/types';

interface PerformanceAndExpiryPanelProps {
  report: InventoryIntelligenceReport;
  language: Language;
  products: Product[];
  suppliers: Supplier[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  canAdjustStock: boolean;
  onCreateBatch: (payload: {
    branchId: string;
    productId: string;
    batchNumber: string;
    quantity: number;
    unitCost: number;
    expiryDateIso: string | null;
    supplierId: string | null;
    notes: string;
  }) => Promise<void>;
  onDisposeBatch: (batchId: string, reason: string) => Promise<void>;
}

const CLASS_LABEL: Record<PerformanceClass, { rw: string; en: string; cls: string }> = {
  high_performing: { rw: 'Byunguka Cyane', en: 'High Performing', cls: 'text-emerald-700 font-semibold' },
  fast_moving: { rw: 'Bigurishwa Vuba', en: 'Fast Moving', cls: 'text-emerald-700 font-medium' },
  seasonal: { rw: 'Bishingiye ku Gihe', en: 'Seasonal / Spike', cls: 'text-slate-800 font-medium' },
  slow_moving: { rw: 'Bigenda Buhoro', en: 'Slow Moving', cls: 'text-amber-700 font-medium' },
  declining: { rw: 'Bigabanuka', en: 'Declining', cls: 'text-red-700 font-semibold' },
  insufficient_data: { rw: 'Amakuru Make', en: 'Low Data', cls: 'text-slate-500' },
};

const EXPIRY_RISK_TEXT: Record<ExpiryRiskItem['riskLevel'], { rw: string; en: string; cls: string }> = {
  expired: { rw: 'Byarangiye', en: 'Expired', cls: 'text-red-700 font-semibold' },
  critical: { rw: 'Birangira vuba cyane', en: 'Critical Risk', cls: 'text-red-700 font-semibold' },
  high: { rw: 'Ibyago byinshi', en: 'High Risk', cls: 'text-amber-700 font-semibold' },
  medium: { rw: 'Bigenzurwa', en: 'Monitor', cls: 'text-slate-700 font-medium' },
  healthy: { rw: 'Bisanzwe', en: 'Healthy', cls: 'text-emerald-700 font-medium' },
};

export const PerformanceAndExpiryPanel: React.FC<PerformanceAndExpiryPanelProps> = ({
  report,
  language,
  products,
  suppliers,
  branches,
  defaultBranchId,
  canAdjustStock,
  onCreateBatch,
  onDisposeBatch,
}) => {
  const [classFilter, setClassFilter] = useState<'all' | PerformanceClass>('all');
  const [rotationSort, setRotationSort] = useState<'fefo' | 'fifo'>('fefo');
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [disposeTarget, setDisposeTarget] = useState<ExpiryRiskItem | null>(null);
  const [disposeReason, setDisposeReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [batchForm, setBatchForm] = useState({
    branchId: defaultBranchId || branches[0]?.id || '',
    productId: products[0]?.id || '',
    batchNumber: '',
    quantity: '10',
    unitCost: String(products[0]?.unitCost ?? 0),
    expiryDateIso: '',
    supplierId: suppliers[0]?.id ?? '',
    notes: '',
  });

  const filteredPerformance = useMemo(() => {
    if (classFilter === 'all') return report.productPerformance;
    return report.productPerformance.filter((p) => p.classification === classFilter);
  }, [report.productPerformance, classFilter]);

  const sortedBatches = useMemo(() => {
    const list = [...report.expiryRisks];
    list.sort((a, b) => (rotationSort === 'fefo' ? a.fefoRank - b.fefoRank : a.fifoRank - b.fifoRank));
    return list;
  }, [report.expiryRisks, rotationSort]);

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      await onCreateBatch({
        branchId: batchForm.branchId || defaultBranchId || branches[0]?.id || '',
        productId: batchForm.productId,
        batchNumber: batchForm.batchNumber,
        quantity: Number(batchForm.quantity),
        unitCost: Number(batchForm.unitCost),
        expiryDateIso: batchForm.expiryDateIso ? batchForm.expiryDateIso : null,
        supplierId: batchForm.supplierId || null,
        notes: batchForm.notes,
      });
      setBatchModalOpen(false);
      setBatchForm((prev) => ({ ...prev, batchNumber: '', notes: '' }));
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save inventory batch');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDispose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeTarget) return;
    setModalError(null);
    setSubmitting(true);
    try {
      await onDisposeBatch(
        disposeTarget.batchId,
        disposeReason.trim() || `Batch ${disposeTarget.batchNumber} expired write-off`
      );
      setDisposeTarget(null);
      setDisposeReason('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to dispose batch');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature 6: Product Performance Intelligence */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {language === 'rw'
                ? 'Isesengura ry’Imikorere y’Ibicuruzwa (Performance Intelligence)'
                : 'Product Performance Intelligence'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {language === 'rw'
                ? 'Icyiciro cy’igicuruzwa gishingiye ku mubare byagurishijwe, amafaranga yinjiye, inyungu n’icyerekezo.'
                : 'Classifies active SKUs using actual unit velocity, revenue, gross margin, and half-window growth trends.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              ['all', 'high_performing', 'fast_moving', 'seasonal', 'slow_moving', 'declining'] as const
            ).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  classFilter === cls
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cls === 'all'
                  ? language === 'rw'
                    ? 'Byose'
                    : 'All'
                  : CLASS_LABEL[cls][language]}
              </button>
            ))}
          </div>
        </div>

        {filteredPerformance.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {language === 'rw'
              ? 'Nta gicuruzwa kiri muri iki cyiciro.'
              : 'No products match the selected performance tier.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Icyiciro' : 'Tier'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Byagurishijwe' : 'Units'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Iyinjira' : 'Revenue'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Inyungu' : 'Gross Profit'}</th>
                  <th className="py-2.5 px-4 text-right">Margin</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Impamvu' : 'Performance Driver'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPerformance.map((p) => {
                  const badge = CLASS_LABEL[p.classification];
                  return (
                    <tr key={p.productId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {language === 'rw' ? p.productName : p.productNameEn}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{p.sku}</div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className={badge.cls}>{badge[language]}</span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {p.unitsSold}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatRwf(p.revenueRwf)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        {formatRwf(p.grossProfitRwf)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {p.marginPct}%
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                        {language === 'rw' ? p.reasonRw : p.reasonEn}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Feature 7: Expiry Risk Prediction & FIFO/FEFO */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-emerald-700" />
              <span>
                {language === 'rw'
                  ? 'Iteganya ry’Icyita k’Itariki yo Kurangira (FIFO / FEFO)'
                  : 'Batch Expiry Risk & FIFO / FEFO Queue'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {language === 'rw'
                ? 'Bigaragaza ibiribwa cyangwa imiti ishobora kurangiriraho mbere yo kugurishwa.'
                : 'Projects which batch units will remain unsold past expiry using actual branch velocity.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setRotationSort('fefo')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rotationSort === 'fefo'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                FEFO Order
              </button>
              <button
                type="button"
                onClick={() => setRotationSort('fifo')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rotationSort === 'fifo'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                FIFO Order
              </button>
            </div>
            {canAdjustStock && (
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setBatchModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'rw' ? 'Andika Batch' : 'Add Batch'}</span>
              </button>
            )}
          </div>
        </div>

        {sortedBatches.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-2">
            <p>
              {language === 'rw'
                ? 'Nta batch zifite itariki yo kurangira zirandikwa muri iki gihe.'
                : 'No active inventory batches with expiry dates are registered yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{rotationSort === 'fefo' ? 'FEFO #' : 'FIFO #'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa & Batch' : 'Product & Batch'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Ishami' : 'Branch'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Bisigaye' : 'Qty'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Itariki yo Kurangira' : 'Expiry'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Igishobora Guhoma' : 'At-Risk Value'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Inama' : 'Recommendation'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Igikorwa' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sortedBatches.map((b) => {
                  const risk = EXPIRY_RISK_TEXT[b.riskLevel];
                  return (
                    <tr key={b.batchId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-700 tabular-nums">
                        #{rotationSort === 'fefo' ? b.fefoRank : b.fifoRank}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {language === 'rw' ? b.productName : b.productNameEn}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {b.batchNumber} · {b.policy.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{b.branchName}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {b.quantityRemaining}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-800">
                          {b.expiryDateIso ? b.expiryDateIso.slice(0, 10) : '—'}
                        </div>
                        <div className={risk.cls}>
                          {risk[language]}
                          {b.daysToExpiry !== null ? ` (${b.daysToExpiry}d)` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {b.atRiskExpiringUnits > 0 ? (
                          <div>
                            <div className="font-semibold text-red-700">
                              {formatRwf(b.atRiskValueRwf)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {b.atRiskExpiringUnits} units at risk
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                        {language === 'rw' ? b.recommendationRw : b.recommendationEn}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canAdjustStock && (
                          <button
                            type="button"
                            aria-label={`Dispose batch ${b.batchNumber}`}
                            onClick={() => {
                              setModalError(null);
                              setDisposeTarget(b);
                              setDisposeReason('');
                            }}
                            className="inline-flex items-center gap-1 text-red-700 hover:text-red-900 font-medium whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{language === 'rw' ? 'Kuraho' : 'Dispose'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Register Inventory Batch Modal */}
      {batchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveBatch}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3.5 text-xs"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              {language === 'rw'
                ? 'Andika Batch n’Itariki yo Kurangira'
                : 'Register Inventory Batch / Lot'}
            </h3>
            {modalError && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">
                {modalError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bat-branch" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Ishami' : 'Branch'}
                </label>
                <select
                  id="bat-branch"
                  value={batchForm.branchId}
                  onChange={(e) => setBatchForm({ ...batchForm, branchId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bat-prod" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Igicuruzwa' : 'Product'}
                </label>
                <select
                  id="bat-prod"
                  value={batchForm.productId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const found = products.find((p) => p.id === nextId);
                    setBatchForm({
                      ...batchForm,
                      productId: nextId,
                      unitCost: String(found?.unitCost ?? 0),
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {products
                    .filter((p) => p.isActive)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {language === 'rw' ? p.nameRw : p.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bat-num" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Nimero ya Batch' : 'Batch / Lot Number'}
                </label>
                <input
                  id="bat-num"
                  required
                  value={batchForm.batchNumber}
                  onChange={(e) => setBatchForm({ ...batchForm, batchNumber: e.target.value })}
                  placeholder="INY-2026-09"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="bat-exp" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Itariki yo Kurangira' : 'Expiry Date'}
                </label>
                <input
                  id="bat-exp"
                  type="date"
                  value={batchForm.expiryDateIso}
                  onChange={(e) => setBatchForm({ ...batchForm, expiryDateIso: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bat-qty" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Ingano' : 'Quantity'}
                </label>
                <input
                  id="bat-qty"
                  type="number"
                  min={1}
                  required
                  value={batchForm.quantity}
                  onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="bat-cost" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Ikiguzi (RWF)' : 'Unit Cost (RWF)'}
                </label>
                <input
                  id="bat-cost"
                  type="number"
                  min={0}
                  required
                  value={batchForm.unitCost}
                  onChange={(e) => setBatchForm({ ...batchForm, unitCost: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bat-notes" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Ibisobanuro' : 'Notes'}
              </label>
              <input
                id="bat-notes"
                value={batchForm.notes}
                onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
                placeholder="Shelf rotation / cold chain"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {language === 'rw' ? 'Hagarika' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
              >
                {language === 'rw' ? 'Bika Batch' : 'Save Batch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispose Batch Confirmation Modal */}
      {disposeTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmDispose}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              {language === 'rw'
                ? 'Emeza Gukura mu Bubiko (Batch Disposal)'
                : 'Confirm Authorized Batch Write-Off'}
            </h3>
            <p className="text-slate-600">
              {language === 'rw'
                ? `Ugiye gukura mu bubiko batch ${disposeTarget.batchNumber} (${disposeTarget.quantityRemaining} units) kandi byandikwe mu gitabo cy’ibyoyangiritse.`
                : `This will write off ${disposeTarget.quantityRemaining} remaining units from batch ${disposeTarget.batchNumber} and post an immutable damage movement.`}
            </p>
            {modalError && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">
                {modalError}
              </div>
            )}
            <div>
              <label htmlFor="disp-reason" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Impamvu' : 'Disposal Reason'}
              </label>
              <input
                id="disp-reason"
                required
                minLength={3}
                value={disposeReason}
                onChange={(e) => setDisposeReason(e.target.value)}
                placeholder={
                  language === 'rw'
                    ? 'Igihe cyo gucuruza cyarangiye / byononekaye'
                    : 'Expired stock write-off after physical inspection'
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisposeTarget(null)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {language === 'rw' ? 'Hagarika' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-medium bg-red-700 hover:bg-red-800 text-white rounded-lg disabled:opacity-50"
              >
                {language === 'rw' ? 'Emeza Gukuraho' : 'Confirm Disposal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
