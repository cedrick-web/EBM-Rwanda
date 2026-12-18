import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Lock,
  Plus,
  Printer,
  Search,
  Unlock,
  X,
} from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { buildZReportForSession } from '../domain/posAdvanced';
import { hasPermission } from '../domain/security';
import type { CashSession, Language, PaymentMethod } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface FinanceViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  selectedBranchId: string;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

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
  const [zReportSession, setZReportSession] = useState<CashSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [expSearch, setExpSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [expSearch]);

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

  const zReportData = useMemo(() => {
    if (!zReportSession) return null;
    return buildZReportForSession({
      session: zReportSession,
      sales: workspace.allBranchSales ?? workspace.sales,
      saleReturns: workspace.saleReturns ?? [],
      expenses: workspace.expenses,
      branches: workspace.branches,
    });
  }, [
    zReportSession,
    workspace.allBranchSales,
    workspace.sales,
    workspace.saleReturns,
    workspace.expenses,
    workspace.branches,
  ]);

  const filteredExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    if (!q) return workspace.expenses;
    return workspace.expenses.filter(
      (exp) =>
        exp.category.toLowerCase().includes(q) ||
        exp.payee.toLowerCase().includes(q) ||
        exp.description.toLowerCase().includes(q) ||
        exp.createdByName.toLowerCase().includes(q)
    );
  }, [workspace.expenses, expSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedExpenses = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, safePage]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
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
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'rw'
            ? 'Kwandika igisohoka byanze.'
            : 'Unable to record expense'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.openCashSession(workspace, {
        branchId: selectedBranchId,
        openingAmount: Number(openingAmt),
        notes: sessionNotes,
      });
      setOpenModal(false);
      setSessionNotes('');
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'rw'
            ? 'Gufungura isanduku byanze.'
            : 'Unable to open cash session'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeSessionId) return;
    setError(null);
    setSubmitting(true);
    try {
      await cloudApi.closeCashSession(workspace, closeSessionId, Number(closingAmt), sessionNotes);
      setCloseSessionId(null);
      setSessionNotes('');
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'rw'
            ? 'Gufunga isanduku byanze.'
            : 'Unable to close cash session'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportExpenses = () => {
    downloadCsv(
      'sms-rwanda-expenses.csv',
      ['Date', 'Category', 'Description', 'Payee', 'Payment Method', 'Amount RWF', 'Actor'],
      filteredExpenses.map((exp) => [
        exp.expenseDate,
        exp.category,
        exp.description,
        exp.payee,
        exp.paymentMethod,
        exp.amount,
        exp.createdByName,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="zreport-hide-sibling flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              onClick={() => {
                setError(null);
                setOpenModal(true);
              }}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5"
            >
              <Unlock className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Fungura Isanduku' : 'Open Cash Session'}
            </button>
          )}
          {canExpense && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setExpenseModal(true);
              }}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              {language === 'rw' ? 'Andika Igisohoka' : 'Record Expense'}
            </button>
          )}
        </div>
      </div>

      {/* Cash Sessions */}
      <section className="zreport-hide-sibling bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igenzura ry’Isanduku y’Amafaranga (Cash Sessions)' : 'Cash Register Sessions'}
          </h2>
          {canCash && openSession && (
            <button
              type="button"
              onClick={() => {
                setError(null);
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
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.cashSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                workspace.cashSessions.map((cs) => (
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
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setZReportSession(cs)}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{t.posAdvanced.zReportBtn}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Operating Expenses */}
      <section className="zreport-hide-sibling bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Ibikoresho n’Inyishyu z’Ubucuruzi' : 'Operating Expenses'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label={t.common.search}
                value={expSearch}
                onChange={(e) => setExpSearch(e.target.value)}
                placeholder={t.common.search}
                className="pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={handleExportExpenses}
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
                <th className="py-2.5 px-4">{language === 'rw' ? 'Icyiciro' : 'Category'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Uwishyuwe' : 'Payee'}</th>
                <th className="py-2.5 px-4">{t.pos.paymentMethod}</th>
                <th className="py-2.5 px-4 text-right">{t.common.amount}</th>
                <th className="py-2.5 px-4">{t.common.actor}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                pagedExpenses.map((exp) => (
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
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredExpenses.length)} {t.pagination.of}{' '}
              {filteredExpenses.length}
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

      {expenseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddExpense} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Andika Igisohoka (Expense)' : 'Record Operating Expense'}
            </h2>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="exp-cat" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Icyiciro cy’Igisohoka' : 'Category'}
              </label>
              <input id="exp-cat" required value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="exp-payee" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Uwishyuwe' : 'Payee'}
              </label>
              <input id="exp-payee" required value={expForm.payee} onChange={(e) => setExpForm({ ...expForm, payee: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-amt" className="block font-medium text-slate-700 mb-1">
                  {language === 'rw' ? 'Amafaranga (RWF)' : 'Amount (RWF)'}
                </label>
                <input id="exp-amt" type="number" min={1} required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label htmlFor="exp-method" className="block font-medium text-slate-700 mb-1">
                  {t.pos.paymentMethod}
                </label>
                <select id="exp-method" value={expForm.paymentMethod} onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value as PaymentMethod })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="cash">{t.paymentMethods.cash}</option>
                  <option value="mtn_momo">{t.paymentMethods.mtn_momo}</option>
                  <option value="airtel_money">{t.paymentMethods.airtel_money}</option>
                  <option value="bank_transfer">{t.paymentMethods.bank_transfer}</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="exp-desc" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Ibisobanuro' : 'Description'}
              </label>
              <input id="exp-desc" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setExpenseModal(false)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg disabled:opacity-50">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}

      {openModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleOpenSession} className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Fungura Isanduku y’Amafaranga' : 'Open Cash Session'}
            </h2>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="open-amt" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Amafaranga yo gutangiriraho (RWF)' : 'Opening Cash Float (RWF)'}
              </label>
              <input id="open-amt" type="number" min={0} required value={openingAmt} onChange={(e) => setOpeningAmt(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="open-notes" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Icyitonderwa' : 'Notes'}
              </label>
              <input id="open-notes" value={sessionNotes} onChange={(e) => setSessionNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg disabled:opacity-50">{t.common.confirm}</button>
            </div>
          </form>
        </div>
      )}

      {closeSessionId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCloseSession} className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Funga Isanduku y’Amafaranga' : 'Close Cash Session'}
            </h2>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="close-amt" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Amafaranga yabazwe mu isanduku (RWF)' : 'Actual Counted Cash (RWF)'}
              </label>
              <input id="close-amt" type="number" min={0} required value={closingAmt} onChange={(e) => setClosingAmt(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="close-notes" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Icyitonderwa cyo kugenzura isanduku' : 'Reconciliation Notes'}
              </label>
              <input id="close-notes" value={sessionNotes} onChange={(e) => setSessionNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCloseSessionId(null)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 font-medium bg-amber-600 text-white rounded-lg disabled:opacity-50">{t.common.confirm}</button>
            </div>
          </form>
        </div>
      )}

      {/* End-of-Shift Z-Report Modal */}
      {zReportData && (
        <div
          data-print-backdrop="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="z-report-modal-title"
        >
          <div
            data-print-card="true"
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden my-auto"
          >
            <div className="no-print px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900" id="z-report-modal-title">
                <FileText className="w-4 h-4 text-emerald-700" />
                <span>{t.posAdvanced.zReportTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setZReportSession(null)}
                aria-label={t.common.close}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              id="z-report-printable"
              data-print-sheet="zreport"
              className="p-6 font-mono text-xs text-slate-800 space-y-4 max-h-[72vh] overflow-y-auto"
            >
              <div className="text-center border-b border-dashed border-slate-300 pb-3.5 space-y-1">
                <div className="font-display text-base font-bold text-slate-900">
                  {workspace.business.name}
                </div>
                <div>
                  TIN: {workspace.business.tin} · {zReportData.branchName}
                </div>
                <div className="font-semibold text-emerald-800 uppercase">
                  {t.posAdvanced.zReportTitle} ({zReportData.status})
                </div>
              </div>

              <div className="space-y-1 border-b border-dashed border-slate-300 pb-3">
                <div className="flex justify-between">
                  <span>{language === 'rw' ? 'Umukozi:' : 'Cashier:'}</span>
                  <span className="font-semibold">{zReportData.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span>{language === 'rw' ? 'Yafunguwe:' : 'Opened:'}</span>
                  <span>{formatKigaliDateTime(zReportData.openedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{language === 'rw' ? 'Yafunzwe:' : 'Closed:'}</span>
                  <span>
                    {zReportData.closedAt ? formatKigaliDateTime(zReportData.closedAt) : 'Active Shift'}
                  </span>
                </div>
              </div>

              <div className="space-y-1 border-b border-dashed border-slate-300 pb-3 tabular-nums">
                <div className="flex justify-between">
                  <span>{language === 'rw' ? 'Inyemezabuguzi Zemewe:' : 'Completed Sales:'}</span>
                  <span className="font-semibold">{zReportData.salesCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t.posAdvanced.zReportVoidedCount}:</span>
                  <span>{zReportData.voidedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t.posAdvanced.zReportReturnsCount}:</span>
                  <span>{zReportData.returnsCount}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span>{t.overview.grossSales}:</span>
                  <span>{formatRwf(zReportData.grossSalesTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t.common.discount}:</span>
                  <span>-{formatRwf(zReportData.discountsTotal)}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>{t.posAdvanced.creditNotesSection}:</span>
                  <span>-{formatRwf(zReportData.returnsTotal)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>{t.overview.netSales}:</span>
                  <span>{formatRwf(zReportData.netSalesTotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>{t.overview.vatCollected}:</span>
                  <span>{formatRwf(zReportData.vatCollected)}</span>
                </div>
                {zReportData.localLevyCollected > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{t.posTax.localLevy}:</span>
                    <span>{formatRwf(zReportData.localLevyCollected)}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1 border-b border-dashed border-slate-300 pb-3 tabular-nums">
                <div className="font-sans font-semibold text-slate-900 pb-1">
                  {t.posAdvanced.zReportTenderBreakdown}
                </div>
                {(Object.keys(zReportData.paymentTotals) as PaymentMethod[]).map((method) => (
                  <div key={method} className="flex justify-between">
                    <span>{t.paymentMethods[method]}</span>
                    <span>{formatRwf(zReportData.paymentTotals[method])}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 tabular-nums">
                <div className="font-sans font-semibold text-slate-900 pb-1">
                  {t.posAdvanced.zReportCashDrawer}
                </div>
                <div className="flex justify-between">
                  <span>{language === 'rw' ? 'Amafaranga y’Itangira:' : 'Opening Float:'}</span>
                  <span>{formatRwf(zReportData.openingAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>{language === 'rw' ? '+ Ibyagurishijwe Cash:' : '+ Cash Sales:'}</span>
                  <span>{formatRwf(zReportData.paymentTotals.cash)}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>{t.posAdvanced.zReportCashRefunds}:</span>
                  <span>-{formatRwf(zReportData.cashRefundsTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{language === 'rw' ? '- Ibikoresho bya Cash:' : '- Cash Expenses:'}</span>
                  <span>-{formatRwf(zReportData.cashExpensesTotal)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>{language === 'rw' ? 'Ibiteganijwe mu Isanduku:' : 'Expected Drawer:'}</span>
                  <span>{formatRwf(zReportData.expectedCashDrawer)}</span>
                </div>
                {zReportData.actualCashDrawer !== null && (
                  <>
                    <div className="flex justify-between">
                      <span>{language === 'rw' ? 'Ibyabazwe:' : 'Actual Counted:'}</span>
                      <span>{formatRwf(zReportData.actualCashDrawer)}</span>
                    </div>
                    <div
                      className={`flex justify-between font-bold ${
                        (zReportData.variance ?? 0) === 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      <span>{language === 'rw' ? 'Ikinyuranyo (Variance):' : 'Variance:'}</span>
                      <span>{formatRwf(zReportData.variance ?? 0)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="no-print px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-lg inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.posAdvanced.zReportPrint}</span>
              </button>
              <button
                type="button"
                onClick={() => setZReportSession(null)}
                className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
