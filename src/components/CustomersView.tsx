import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, PaymentMethod } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface CustomersViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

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

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    await cloudApi.createCustomer(workspace, form);
    setCustomerModal(false);
    setForm({ name: '', tin: '', phone: '', email: '', address: '' });
    await onRefresh();
  };

  const handleRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayCustomerId) return;
    await cloudApi.recordRepayment(workspace, repayCustomerId, {
      branchId: selectedBranchId,
      amount: Number(repayAmount),
      paymentMethod: repayMethod,
      reference: repayRef,
    });
    setRepayCustomerId(null);
    setRepayRef('');
    await onRefresh();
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
            onClick={() => setCustomerModal(true)}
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
                <th className="py-2.5 px-4">Phone</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ideni Risigaye' : 'Credit Balance'}</th>
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.customers.map((c) => {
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
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igitabo cy’Imyenda n’Ubwishyu' : 'Customer Credit & Repayment Ledger'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{t.pos.selectCustomer}</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4 text-right">{t.common.amount}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.customerLedger.map((entry) => {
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
              })}
            </tbody>
          </table>
        </div>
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
            <div>
              <label htmlFor="cus-name" className="block font-medium text-slate-700 mb-1">
                Name
              </label>
              <input
                id="cus-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cus-tin" className="block font-medium text-slate-700 mb-1">
                  RRA TIN (Optional)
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
                  Phone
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
                Address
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
              <button type="submit" className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg">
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
            <div>
              <label htmlFor="rep-amt" className="block font-medium text-slate-700 mb-1">
                Amount (RWF)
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
                <option value="mtn_momo">MTN MoMo</option>
                <option value="airtel_money">Airtel Money</option>
                <option value="cash">Cash (RWF)</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label htmlFor="rep-ref" className="block font-medium text-slate-700 mb-1">
                Reference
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
              <button type="submit" className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg">
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
