import React, { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface PurchasesViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canReceive = hasPermission(workspace.user.role, 'receive_purchase');
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(workspace.suppliers[0]?.id ?? '');
  const [productId, setProductId] = useState(workspace.products[0]?.id ?? '');
  const [quantity, setQuantity] = useState('10');
  const [unitCost, setUnitCost] = useState('1100');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [status, setStatus] = useState<'draft' | 'received'>('received');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.createPurchase(workspace, {
        branchId: selectedBranchId,
        supplierId: supplierId || workspace.suppliers[0]?.id,
        referenceNumber,
        status,
        items: [
          {
            productId: productId || workspace.products[0]?.id,
            quantity: Number(quantity),
            unitCost: Number(unitCost),
          },
        ],
      });
      setModalOpen(false);
      setReferenceNumber('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.purchases}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Ububiko bwiyongera gusa iyo ibicuruzwa byakiriwe (Received), ntabwo bwiyongera ku nyandiko y’agateganyo (Draft).'
              : 'Draft purchases do not increase inventory; stock increases atomically only when goods are received.'}
          </p>
        </div>
        {canReceive && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'rw' ? 'Kwakira Ibicuruzwa' : 'New Goods Receipt'}
          </button>
        )}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Ibyaguzwe n’Abagemura' : 'Purchase Orders & Goods Receipts'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Ugemura' : 'Supplier'}</th>
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{t.common.status}</th>
                <th className="py-2.5 px-4 text-right">{t.common.total}</th>
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.purchases.map((pur) => (
                <tr key={pur.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                    {pur.referenceNumber}
                  </td>
                  <td className="py-2.5 px-4 text-slate-800">{pur.supplierName}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                    {formatKigaliDateTime(pur.createdAt)}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`font-medium ${
                        pur.status === 'received' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {pur.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                    {formatRwf(pur.total)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    {canReceive && pur.status === 'draft' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await cloudApi.receiveDraftPurchase(workspace, pur.id);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{language === 'rw' ? 'Emeza ko Byakiriwe' : 'Post Receipt'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Abagemura Bemewe (Suppliers)' : 'Registered Suppliers'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{language === 'rw' ? 'Izina' : 'Name'}</th>
                <th className="py-2.5 px-4">TIN (RRA)</th>
                <th className="py-2.5 px-4">Phone</th>
                <th className="py-2.5 px-4">Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{s.name}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-700">{s.tin || '—'}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{s.phone}</td>
                  <td className="py-2.5 px-4 text-slate-600">{s.address}</td>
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
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Kwakira Ibicuruzwa Bishya' : 'Record Purchase / Goods Receipt'}
            </h2>
            {error && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>
            )}
            <div>
              <label htmlFor="pur-sup" className="block font-medium text-slate-700 mb-1">
                Supplier
              </label>
              <select
                id="pur-sup"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {workspace.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pur-prod" className="block font-medium text-slate-700 mb-1">
                Product
              </label>
              <select
                id="pur-prod"
                value={productId}
                onChange={(e) => {
                  const next = e.target.value;
                  setProductId(next);
                  const found = workspace.products.find((p) => p.id === next);
                  if (found) setUnitCost(String(found.unitCost));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {workspace.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameRw}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pur-qty" className="block font-medium text-slate-700 mb-1">
                  Quantity
                </label>
                <input
                  id="pur-qty"
                  type="number"
                  min={1}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-cost" className="block font-medium text-slate-700 mb-1">
                  Unit Cost (RWF)
                </label>
                <input
                  id="pur-cost"
                  type="number"
                  min={0}
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pur-ref" className="block font-medium text-slate-700 mb-1">
                  PO / Invoice Ref
                </label>
                <input
                  id="pur-ref"
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="PO-2026-1120"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="pur-status" className="block font-medium text-slate-700 mb-1">
                  {t.common.status}
                </label>
                <select
                  id="pur-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'received')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="received">received (Post Stock)</option>
                  <option value="draft">draft (No Stock Change)</option>
                </select>
              </div>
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
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
