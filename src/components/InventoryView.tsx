import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface InventoryViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canAdjust = hasPermission(workspace.user.role, 'adjust_stock');
  const [modalOpen, setModalOpen] = useState(false);
  const [productId, setProductId] = useState(workspace.products[0]?.id ?? '');
  const [movementType, setMovementType] = useState<'adjustment' | 'damage' | 'sale_return'>('adjustment');
  const [quantityDelta, setQuantityDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.adjustStock(workspace, {
        branchId: selectedBranchId,
        productId: productId || workspace.products[0]?.id,
        quantityDelta: Number(quantityDelta),
        movementType,
        reason,
      });
      setModalOpen(false);
      setReason('');
      setQuantityDelta('1');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Adjustment failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.inventory}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Buri mpinduka mu bubiko ikora inyandiko idahinduka (append-only ledger) hamwe n’impamvu yayo.'
              : 'Every stock change creates an immutable movement entry with actor, branch, and reason.'}
          </p>
        </div>
        {canAdjust && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'rw' ? 'Hindura Ububiko' : 'Adjust Stock'}
          </button>
        )}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Imibare y’Ububiko mu Ishami' : 'Branch On-Hand Balances'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">SKU</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Bihari' : 'On Hand'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Icyo kugereranyaho' : 'Reorder Level'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Agaciro (Ikiguzi)' : 'Cost Value'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.products
                .filter((p) => p.isActive)
                .map((p) => {
                  const qty = workspace.inventoryBalances
                    .filter((b) => b.productId === p.id && b.branchId === selectedBranchId)
                    .reduce((acc, b) => acc + b.quantity, 0);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-600">{p.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {language === 'rw' ? p.nameRw : p.name}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        <span className={qty <= p.reorderLevel ? 'text-amber-700' : 'text-slate-900'}>
                          {qty} {p.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500 tabular-nums">
                        {p.reorderLevel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {formatRwf(qty * p.unitCost)}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igitabo cy’Impinduka z’Ububiko' : 'Immutable Stock Movement Ledger'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Ubwoko' : 'Type'}</th>
                <th className="py-2.5 px-4 text-right">Delta</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Byasigaye' : 'Balance'}</th>
                <th className="py-2.5 px-4">{t.common.reason}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.stockMovements.slice(0, 30).map((mov) => (
                <tr key={mov.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                    {formatKigaliDateTime(mov.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{mov.productName}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{mov.movementType}</td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                      mov.quantityDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {mov.quantityDelta > 0 ? `+${mov.quantityDelta}` : mov.quantityDelta}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-800 tabular-nums">
                    {mov.balanceAfter}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{mov.reason}</td>
                  <td className="py-2.5 px-4 text-slate-700">{mov.actorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAdjust}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Hindura Ububiko (Stock Adjustment)' : 'Stock Adjustment'}
            </h2>
            {error && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>
            )}
            <div>
              <label htmlFor="adj-prod" className="block font-medium text-slate-700 mb-1">
                Product
              </label>
              <select
                id="adj-prod"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {workspace.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameRw} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adj-type" className="block font-medium text-slate-700 mb-1">
                  Movement Type
                </label>
                <select
                  id="adj-type"
                  value={movementType}
                  onChange={(e) =>
                    setMovementType(e.target.value as 'adjustment' | 'damage' | 'sale_return')
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="adjustment">adjustment</option>
                  <option value="damage">damage</option>
                  <option value="sale_return">sale_return</option>
                </select>
              </div>
              <div>
                <label htmlFor="adj-delta" className="block font-medium text-slate-700 mb-1">
                  Quantity Delta (+/-)
                </label>
                <input
                  id="adj-delta"
                  type="number"
                  required
                  value={quantityDelta}
                  onChange={(e) => setQuantityDelta(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="adj-reason" className="block font-medium text-slate-700 mb-1">
                {t.common.reason}
              </label>
              <input
                id="adj-reason"
                type="text"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Physical stock count reconciliation"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
