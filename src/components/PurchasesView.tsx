import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Plus, Search, Truck } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface PurchasesViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canReceive = hasPermission(workspace.user.role, 'receive_purchase');
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [supplierId, setSupplierId] = useState(workspace.suppliers[0]?.id ?? '');
  const [productId, setProductId] = useState(workspace.products[0]?.id ?? '');
  const [quantity, setQuantity] = useState('10');
  const [unitCost, setUnitCost] = useState(String(workspace.products[0]?.unitCost ?? 1000));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [status, setStatus] = useState<'draft' | 'received'>('received');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDateIso, setExpiryDateIso] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [supplierForm, setSupplierForm] = useState({
    name: '',
    tin: '',
    phone: '',
    email: '',
    address: '',
    leadTimeDays: '3',
    paymentTerms: 'Cash / MoMo',
  });

  useEffect(() => {
    setPage(1);
  }, [search]);

  useEffect(() => {
    if (!supplierId && workspace.suppliers[0]?.id) {
      setSupplierId(workspace.suppliers[0].id);
    }
  }, [workspace.suppliers, supplierId]);

  useEffect(() => {
    if (!productId && workspace.products[0]?.id) {
      setProductId(workspace.products[0].id);
      setUnitCost(String(workspace.products[0].unitCost));
    }
  }, [workspace.products, productId]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspace.purchases;
    return workspace.purchases.filter(
      (pur) =>
        pur.referenceNumber.toLowerCase().includes(q) ||
        pur.supplierName.toLowerCase().includes(q) ||
        pur.status.toLowerCase().includes(q)
    );
  }, [workspace.purchases, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPurchases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPurchases = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPurchases.slice(start, start + PAGE_SIZE);
  }, [filteredPurchases, safePage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!(supplierId || workspace.suppliers[0]?.id)) {
      setError(
        language === 'rw'
          ? 'Banza wandikishe ugemura mbere yo kwakira ibicuruzwa.'
          : 'Please register a supplier before recording a purchase.'
      );
      return;
    }
    if (!(productId || workspace.products[0]?.id)) {
      setError(
        language === 'rw'
          ? 'Banza wandikishe igicuruzwa mbere yo kuranguza.'
          : 'Please add a product in Products before recording a purchase.'
      );
      return;
    }
    setSubmitting(true);
    try {
      await cloudApi.createPurchase(workspace, {
        branchId: selectedBranchId,
        supplierId: supplierId || workspace.suppliers[0].id,
        referenceNumber,
        status,
        items: [
          {
            productId: productId || workspace.products[0].id,
            quantity: Number(quantity),
            unitCost: Number(unitCost),
            batchNumber: status === 'received' && batchNumber.trim() ? batchNumber.trim() : undefined,
            expiryDateIso: status === 'received' && expiryDateIso ? expiryDateIso : null,
          },
        ],
      });
      setModalOpen(false);
      setReferenceNumber('');
      setBatchNumber('');
      setExpiryDateIso('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'rw' ? 'Kwakira ibicuruzwa byanze.' : 'Purchase failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.createSupplier(workspace, {
        ...supplierForm,
        leadTimeDays: Number(supplierForm.leadTimeDays || 3),
      });
      setSupplierModalOpen(false);
      setSupplierForm({
        name: '',
        tin: '',
        phone: '',
        email: '',
        address: '',
        leadTimeDays: '3',
        paymentTerms: 'Cash / MoMo',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'rw' ? 'Ntibyashobotse kwandikisha ugemura.' : 'Unable to register supplier');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      'sms-rwanda-purchases.csv',
      ['Reference', 'Supplier', 'Date', 'Status', 'Total RWF'],
      filteredPurchases.map((pur) => [
        pur.referenceNumber,
        pur.supplierName,
        pur.createdAt,
        pur.status,
        pur.total,
      ])
    );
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
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label={t.common.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {t.common.exportCsv}
          </button>
          {canReceive && (
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSupplierModalOpen(true);
                }}
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 flex items-center gap-1.5"
              >
                <Truck className="w-3.5 h-3.5" />
                {language === 'rw' ? 'Andikisha Ugemura' : 'Add Supplier'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setModalOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {language === 'rw' ? 'Kwakira Ibicuruzwa' : 'New Goods Receipt'}
              </button>
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {actionError}
        </div>
      )}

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
                <th className="py-2.5 px-4">{language === 'rw' ? 'Nimero' : 'Reference'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Ugemura' : 'Supplier'}</th>
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{t.common.status}</th>
                <th className="py-2.5 px-4 text-right">{t.common.total}</th>
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedPurchases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                pagedPurchases.map((pur) => (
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
                            setActionError(null);
                            try {
                              await cloudApi.receiveDraftPurchase(workspace, pur.id);
                              await onRefresh();
                            } catch (err) {
                              setActionError(err instanceof Error ? err.message : 'Unable to post goods receipt');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{language === 'rw' ? 'Emeza ko Byakiriwe' : 'Post Receipt'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredPurchases.length)} {t.pagination.of} {filteredPurchases.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{t.pagination.prev}</span>
              </button>
              <span className="font-mono tabular-nums">
                {t.pagination.page} {safePage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>{t.pagination.next}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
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
                <th className="py-2.5 px-4">{language === 'rw' ? 'Telefone' : 'Phone'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Aho abarizwa' : 'Address'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.suppliers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    {language === 'rw'
                      ? 'Nta mugemura urandikwa. Kanda "Andikisha Ugemura" kugira ngo umwongeremo.'
                      : 'No suppliers registered yet. Click "Add Supplier" to register one.'}
                  </td>
                </tr>
              ) : (
                workspace.suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{s.name}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">{s.tin || '—'}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{s.phone || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{s.address || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* New Purchase Modal */}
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
                {language === 'rw' ? 'Ugemura' : 'Supplier'}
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
                {language === 'rw' ? 'Igicuruzwa' : 'Product'}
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
                    {language === 'rw' ? p.nameRw : p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pur-qty" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Ingano' : 'Quantity'}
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
                  {language === 'rw' ? 'Ikiguzi ku kimwe (RWF)' : 'Unit Cost (RWF)'}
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
                  {language === 'rw' ? 'Nimero ya PO / Fagitire' : 'PO / Invoice Ref'}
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
                  <option value="received">
                    {language === 'rw' ? 'received (Yinjira mu bubiko)' : 'received (Post Stock)'}
                  </option>
                  <option value="draft">
                    {language === 'rw' ? 'draft (Inyandiko y’agateganyo)' : 'draft (No Stock Change)'}
                  </option>
                </select>
              </div>
            </div>
            {status === 'received' && (
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label htmlFor="pur-batch" className="block font-medium text-slate-700 mb-1">
                    {language === 'rw' ? 'Nimero ya Batch (Si itegeko)' : 'Batch / Lot # (Optional)'}
                  </label>
                  <input
                    id="pur-batch"
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="LOT-2026-A"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="pur-expiry" className="block font-medium text-slate-700 mb-1">
                    {language === 'rw' ? 'Itariki yo Kurangira' : 'Expiry Date'}
                  </label>
                  <input
                    id="pur-expiry"
                    type="date"
                    value={expiryDateIso}
                    onChange={(e) => setExpiryDateIso(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}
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
                disabled={submitting || workspace.suppliers.length === 0 || workspace.products.length === 0}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Register Supplier Modal */}
      {supplierModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateSupplier}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Andikisha Ugemura Mushya' : 'Register New Supplier'}
            </h2>
            {error && (
              <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>
            )}
            <div>
              <label htmlFor="sup-name" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Izina ry’Ugemura' : 'Supplier Name'}
              </label>
              <input
                id="sup-name"
                required
                minLength={2}
                value={supplierForm.name}
                onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                placeholder="Bralirwa / Kigali Wholesale"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sup-tin" className="block font-medium text-slate-700 mb-1">
                  TIN (RRA)
                </label>
                <input
                  id="sup-tin"
                  value={supplierForm.tin}
                  onChange={(e) => setSupplierForm({ ...supplierForm, tin: e.target.value })}
                  placeholder="100123456"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="sup-phone" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Telefone' : 'Phone'}
                </label>
                <input
                  id="sup-phone"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                  placeholder="+250788000000"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="sup-email" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Imeyili (Ntibitegetswe)' : 'Email (Optional)'}
              </label>
              <input
                id="sup-email"
                type="email"
                value={supplierForm.email}
                onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="sup-addr" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Aho abarizwa' : 'Address'}
              </label>
              <input
                id="sup-addr"
                value={supplierForm.address}
                onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                placeholder="Nyabugogo, Kigali"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sup-lead" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Iminsi yo Kugeza (Lead Time)' : 'Lead Time (Days)'}
                </label>
                <input
                  id="sup-lead"
                  type="number"
                  min={0}
                  max={365}
                  value={supplierForm.leadTimeDays}
                  onChange={(e) => setSupplierForm({ ...supplierForm, leadTimeDays: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="sup-terms" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Uko Yishyurwa' : 'Payment Terms'}
                </label>
                <input
                  id="sup-terms"
                  type="text"
                  value={supplierForm.paymentTerms}
                  onChange={(e) => setSupplierForm({ ...supplierForm, paymentTerms: e.target.value })}
                  placeholder="Net 14 / MoMo"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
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
