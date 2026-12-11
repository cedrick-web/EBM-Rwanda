import React, { useState } from 'react';
import { Lock, Plus, Unlock } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, PaymentMethod } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface FinanceViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  workspace,
  language,
  selectedBranchId,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canExpense = hasPermission(workspace.user.role, 'manage_expenses');
  const canCash = hasPermission(workspace.user.role, 'manage_cash_sessions');

  const [expenseModal, setExpenseModal] = useState(false);
  const [closeSessionId, setCloseSessionId] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState(false);

  const [expForm, setExpForm] = useState({
    category: 'Amashanyarazi n’Amazi',
    description: '',
    payee: '',
    amount: '15000',
    paymentMethod: 'cash' as PaymentMethod,
    referenceNumber: '',
  });
  const [openingAmt, setOpeningAmt] = useState('50000');
  const [closingAmt, setClosingAmt] = useState('0');
  const [sessionNotes, setSessionNotes] = useState('');

  const openSession = workspace.cashSessions.find(
    (s) => s.branchId === selectedBranchId && s.status === 'open'
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await cloudApi.recordExpense(workspace, {
      branchId: selectedBranchId,
      ...expForm,
      amount: Number(expForm.amount),
      expenseDate: new Date().toISOString().slice(0, 10),
    });
    setExpenseModal(false);
    setExpForm({
      category: 'Amashanyarazi n’Amazi',
      description: '',
      payee: '',
      amount: '15000',
      paymentMethod: 'cash',
      referenceNumber: '',
    });
    await onRefresh();
  };

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    await cloudApi.openCashSession(workspace, {
      branchId: selectedBranchId,
      openingAmount: Number(openingAmt),
      notes: sessionNotes,
    });
    setOpenModal(false);
    setSessionNotes('');
    await onRefresh();
  };

  const handleCloseSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeSessionId) return;
    await cloudApi.closeCashSession(workspace, closeSessionId, Number(closingAmt), sessionNotes);
    setCloseSessionId(null);
    setSessionNotes('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.finance}</h1>
          <p className="mt-1 text-xs text-slate-600">
            {language === 'rw'
              ? 'Ibikoresho n’inyishyu bibarwa ukwabyo (bitandukanye na COGS) kugira ngo inyungu nyakuri iboneke.'
              : 'Operating expenses are tracked separately from Cost of Goods Sold, alongside cashier drawer reconciliation.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canCash && !openSession && (
            <button
              type="button"
              onClick={() => setOpenModal(true)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5"
            >
              <Unlock className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Fungura Isanduku' : 'Open Cash Session'}
            </button>
          )}
          {canExpense && (
            <button
              type="button"
              onClick={() => setExpenseModal(true)}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Andika Igisohoka' : 'Record Expense'}
            </button>
          )}
        </div>
      </div>

      {/* Cash Sessions */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igenzura ry’Isanduku y’Amafaranga (Cash Sessions)' : 'Cash Register Sessions'}
          </h2>
          {canCash && openSession && (
            <button
              type="button"
              onClick={() => {
                setCloseSessionId(openSession.id);
                setClosingAmt(String(openSession.expectedClosingAmount));
              }}
              className="px-3 py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Funga Isanduku' : 'Close Active Session'}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{language === 'rw' ? 'Umukozi' : 'Cashier'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Yafunguwe' : 'Opened'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Itangira' : 'Opening'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Icyagurishijwe Cash' : 'Cash Sales'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ibiteganijwe' : 'Expected'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ibyabonetse' : 'Actual'}</th>
                <th className="py-2.5 px-4">{t.common.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.cashSessions.map((cs) => (
                <tr key={cs.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{cs.cashierName}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                    {formatKigaliDateTime(cs.openedAt)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatRwf(cs.openingAmount)}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                    {formatRwf(cs.cashSalesTotal)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                    {formatRwf(cs.expectedClosingAmount)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {cs.actualClosingAmount !== null ? formatRwf(cs.actualClosingAmount) : '—'}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={`font-medium ${cs.status === 'open' ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {cs.status.toUpperCase()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Operating Expenses */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Ibikoresho n’Inyishyu z’Ubucuruzi' : 'Operating Expenses'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{t.common.date}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Icyiciro' : 'Category'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Uwishyuwe' : 'Payee'}</th>
                <th className="py-2.5 px-4">{t.pos.paymentMethod}</th>
                <th className="py-2.5 px-4 text-right">{t.common.amount}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">{exp.expenseDate}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    {exp.category}
                    {exp.description && (
                      <div className="text-[11px] font-normal text-slate-500">{exp.description}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">{exp.payee}</td>
                  <td className="py-2.5 px-4 text-slate-600">{t.paymentMethods[exp.paymentMethod]}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRwf(exp.amount)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{exp.createdByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {expenseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddExpense} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Andika Igisohoka (Expense)' : 'Record Operating Expense'}
            </h2>
            <div>
              <label htmlFor="exp-cat" className="block font-medium text-slate-700 mb-1">Category</label>
              <input id="exp-cat" required value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="exp-payee" className="block font-medium text-slate-700 mb-1">Payee</label>
              <input id="exp-payee" required value={expForm.payee} onChange={(e) => setExpForm({ ...expForm, payee: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-amt" className="block font-medium text-slate-700 mb-1">Amount (RWF)</label>
                <input id="exp-amt" type="number" min={1} required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label htmlFor="exp-method" className="block font-medium text-slate-700 mb-1">Method</label>
                <select id="exp-method" value={expForm.paymentMethod} onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value as PaymentMethod })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="cash">Cash (RWF)</option>
                  <option value="mtn_momo">MTN MoMo</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="exp-desc" className="block font-medium text-slate-700 mb-1">Description</label>
              <input id="exp-desc" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setExpenseModal(false)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}

      {openModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleOpenSession} className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">Open Cash Session</h2>
            <div>
              <label htmlFor="open-amt" className="block font-medium text-slate-700 mb-1">Opening Cash Float (RWF)</label>
              <input id="open-amt" type="number" min={0} required value={openingAmt} onChange={(e) => setOpeningAmt(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="open-notes" className="block font-medium text-slate-700 mb-1">Notes</label>
              <input id="open-notes" value={sessionNotes} onChange={(e) => setSessionNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg">{t.common.confirm}</button>
            </div>
          </form>
        </div>
      )}

      {closeSessionId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCloseSession} className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">Close Cash Session</h2>
            <div>
              <label htmlFor="close-amt" className="block font-medium text-slate-700 mb-1">Actual Counted Cash (RWF)</label>
              <input id="close-amt" type="number" min={0} required value={closingAmt} onChange={(e) => setClosingAmt(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="close-notes" className="block font-medium text-slate-700 mb-1">Reconciliation Notes</label>
              <input id="close-notes" value={sessionNotes} onChange={(e) => setSessionNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCloseSessionId(null)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 font-medium bg-amber-600 text-white rounded-lg">{t.common.confirm}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
