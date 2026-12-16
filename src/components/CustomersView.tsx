import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Search } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, PaymentMethod } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface CustomersViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const CustomersView: React.FC<CustomersViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canManage = hasPermission(workspace.user.role, 'manage_customers');
  const [customerModal, setCustomerModal] = useState(false);
  const [repayCustomerId, setRepayCustomerId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', tin: '', phone: '', email: '', address: '' });
  const [repayAmount, setRepayAmount] = useState('10000');
  const [repayMethod, setRepayMethod] = useState<PaymentMethod>('mtn_momo');
  const [repayRef, setRepayRef] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [ledgerSearch, setLedgerSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [ledgerSearch]);

  const balanceByCustomer = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of workspace.customerLedger) {
      const prev = map.get(entry.customerId) ?? 0;
      map.set(
        entry.customerId,
        entry.entryType === 'credit_charge' ? prev + entry.amount : prev - entry.amount
      );
    }
    return map;
  }, [workspace.customerLedger]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return workspace.customerLedger;
    return workspace.customerLedger.filter((entry) => {
      const cust = workspace.customers.find((c) => c.id === entry.customerId);
      return (
        (cust?.name.toLowerCase().includes(q) ?? false) ||
        entry.reference.toLowerCase().includes(q) ||
        entry.entryType.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q)
      );
    });
  }, [workspace.customerLedger, workspace.customers, ledgerSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredLedger.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedLedger = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLedger.slice(start, start + PAGE_SIZE);
  }, [filteredLedger, safePage]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.createCustomer(workspace, form);
      setCustomerModal(false);
      setForm({ name: '', tin: '', phone: '', email: '', address: '' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'rw' ? 'Ntibyashobotse kwandikisha umukiriya.' : 'Unable to add customer');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayCustomerId) return;
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.recordRepayment(workspace, repayCustomerId, {
        branchId: selectedBranchId,
        amount: Number(repayAmount),
        paymentMethod: repayMethod,
        reference: repayRef,
      });
      setRepayCustomerId(null);
      setRepayRef('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : language === 'rw' ? 'Ntibyashobotse kwandika ubwishyu.' : 'Unable to record repayment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportLedger = () => {
    downloadCsv(
      'sms-rwanda-customer-ledger.csv',
      ['Date', 'Customer', 'Entry Type', 'Reference', 'Amount RWF', 'Actor'],
      filteredLedger.map((entry) => {
        const cust = workspace.customers.find((c) => c.id === entry.customerId);
        return [
          entry.createdAt,
          cust?.name ?? entry.customerId,
          entry.entryType,
          entry.reference,
          entry.amount,
          entry.actorName,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.customers}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Imyenda y’abakiriya ibarwa mu gitabo cy’inyandiko zidahinduka (Credit Ledger), hamwe na TIN kuri EBM.'
              : 'Customer balances are calculated directly from immutable credit charges and repayments.'}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCustomerModal(true);
            }}
            className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'rw' ? 'Umukiriya Mushya' : 'Add Customer'}
          </button>
        )}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{language === 'rw' ? 'Izina' : 'Customer'}</th>
                <th className="py-2.5 px-4">TIN (EBM)</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Telefone' : 'Phone'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ideni Risigaye' : 'Credit Balance'}</th>
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.customers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                workspace.customers.map((c) => {
                  const bal = Math.max(0, balanceByCustomer.get(c.id) ?? 0);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{c.tin || '—'}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{c.phone || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        <span className={bal > 0 ? 'text-amber-700' : 'text-slate-700'}>
                          {formatRwf(bal)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {canManage && bal > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setRepayCustomerId(c.id);
                              setRepayAmount(String(bal));
                            }}
                            className="text-emerald-700 hover:text-emerald-800 font-medium"
                          >
                            {language === 'rw' ? 'Kwishyura Ideni' : 'Record Repayment'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igitabo cy’Imyenda n’Ubwishyu' : 'Customer Credit & Repayment Ledger'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label={t.common.search}
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder={t.common.search}
                className="pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={handleExportLedger}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.common.exportCsv}</span>
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{t.pos.selectCustomer}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Ubwoko' : 'Type'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Nimero' : 'Reference'}</th>
                <th className="py-2.5 px-4 text-right">{t.common.amount}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedLedger.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                pagedLedger.map((entry) => {
                  const cust = workspace.customers.find((c) => c.id === entry.customerId);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                        {formatKigaliDateTime(entry.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{cust?.name ?? entry.customerId}</td>
                      <td className="py-2.5 px-4 font-mono">
                        <span className={entry.entryType === 'repayment' ? 'text-emerald-700' : 'text-amber-700'}>
                          {entry.entryType}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{entry.reference}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {formatRwf(entry.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{entry.actorName}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredLedger.length)} {t.pagination.of} {filteredLedger.length}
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

      {customerModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Ongeramo Umukiriya' : 'Add Customer'}
            </h2>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="cus-name" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Izina ry’Umukiriya' : 'Customer Name'}
              </label>
              <input
                id="cus-name"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cus-tin" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'RRA TIN (Ntibitegetswe)' : 'RRA TIN (Optional)'}
                </label>
                <input
                  id="cus-tin"
                  value={form.tin}
                  onChange={(e) => setForm({ ...form, tin: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="cus-phone" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Telefone' : 'Phone'}
                </label>
                <input
                  id="cus-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="cus-address" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Aho abarizwa' : 'Address'}
              </label>
              <input
                id="cus-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomerModal(false)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg"
              >
                {t.common.cancel}
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg disabled:opacity-50">
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {repayCustomerId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRepay}
            className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-3 text-xs"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Kwandika Ubwishyu bw’Ideni' : 'Record Credit Repayment'}
            </h2>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="rep-amt" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Umubare w’Amafaranga (RWF)' : 'Amount (RWF)'}
              </label>
              <input
                id="rep-amt"
                type="number"
                min={1}
                required
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="rep-method" className="block font-medium text-slate-700 mb-1">
                {t.pos.paymentMethod}
              </label>
              <select
                id="rep-method"
                value={repayMethod}
                onChange={(e) => setRepayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="mtn_momo">{t.paymentMethods.mtn_momo}</option>
                <option value="airtel_money">{t.paymentMethods.airtel_money}</option>
                <option value="cash">{t.paymentMethods.cash}</option>
                <option value="bank_transfer">{t.paymentMethods.bank_transfer}</option>
              </select>
            </div>
            <div>
              <label htmlFor="rep-ref" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Nimero y’Ubwishyu (Ref)' : 'Reference'}
              </label>
              <input
                id="rep-ref"
                value={repayRef}
                onChange={(e) => setRepayRef(e.target.value)}
                placeholder="MOMO-REP-..."
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRepayCustomerId(null)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg"
              >
                {t.common.cancel}
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg disabled:opacity-50">
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
