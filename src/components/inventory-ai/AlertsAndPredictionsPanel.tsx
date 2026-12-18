import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, ShieldAlert } from 'lucide-react';
import type {
  DeadStockItem,
  InventoryIntelligenceReport,
  OverstockItem,
  SmartStockAlert,
  StockAnomaly,
  StockoutPrediction,
} from '../../domain/inventoryIntelligence';
import { formatKigaliDateTime, formatRwf } from '../../domain/money';
import type {
  InventoryAlertPriority,
  InventoryAlertStatus,
  Language,
} from '../../domain/types';

interface AlertsAndPredictionsPanelProps {
  report: InventoryIntelligenceReport;
  language: Language;
  canManageAlerts: boolean;
  onUpdateAlertStatus: (
    alert: SmartStockAlert,
    nextStatus: InventoryAlertStatus,
    notes: string
  ) => Promise<void>;
}

const PRIORITY_TEXT_CLASS: Record<InventoryAlertPriority, string> = {
  critical: 'text-red-700 font-semibold',
  high: 'text-amber-700 font-semibold',
  medium: 'text-slate-800 font-medium',
  low: 'text-slate-500 font-medium',
};

const PRIORITY_LABELS: Record<InventoryAlertPriority, { rw: string; en: string }> = {
  critical: { rw: 'Byihutirwa Cyane', en: 'Critical' },
  high: { rw: 'Bikomeye', en: 'High' },
  medium: { rw: 'Biringaniye', en: 'Medium' },
  low: { rw: 'Bike', en: 'Low' },
};

const STATUS_LABELS: Record<InventoryAlertStatus, { rw: string; en: string }> = {
  open: { rw: 'Bifunguye', en: 'Open' },
  acknowledged: { rw: 'Byabonywe', en: 'Acknowledged' },
  resolved: { rw: 'Byakemuwe', en: 'Resolved' },
};

export const AlertsAndPredictionsPanel: React.FC<AlertsAndPredictionsPanelProps> = ({
  report,
  language,
  canManageAlerts,
  onUpdateAlertStatus,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<'all' | InventoryAlertPriority>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | InventoryAlertStatus>('open');
  const [editingAlertKey, setEditingAlertKey] = useState<string | null>(null);
  const [actionNotes, setActionNotes] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const filteredAlerts = useMemo(() => {
    return report.smartAlerts.filter((a) => {
      if (priorityFilter !== 'all' && a.priority !== priorityFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return true;
    });
  }, [report.smartAlerts, priorityFilter, statusFilter]);

  const handleAlertAction = async (
    alert: SmartStockAlert,
    nextStatus: InventoryAlertStatus
  ) => {
    setBusyKey(alert.alertKey);
    try {
      const notes =
        editingAlertKey === alert.alertKey && actionNotes.trim()
          ? actionNotes.trim()
          : alert.actionNotes;
      await onUpdateAlertStatus(alert, nextStatus, notes);
      setEditingAlertKey(null);
      setActionNotes('');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature 5: Smart Stock Alerts */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {language === 'rw'
                ? 'Ibimenyetso n’Impuguro z’Ububiko (Smart Alerts)'
                : 'Smart Stock Alerts (Prioritized Triage)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {language === 'rw'
                ? 'Ibikenewe gukurikiranwa byihuse: gushira mu bubiko, umurengera, ibitaragurishwa, impinduka zidasanzwe n’itariki yo kurangira.'
                : 'Actionable alerts across stockouts, overstock, dead stock, anomalies, and expiry risks. Acknowledge or resolve with audit traceability.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['open', 'acknowledged', 'resolved', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all'
                    ? language === 'rw'
                      ? 'Byose'
                      : 'All'
                    : STATUS_LABELS[st][language]}
                </button>
              ))}
            </div>
            <label htmlFor="alert-priority-filter" className="sr-only">
              {language === 'rw' ? 'Ibanze' : 'Priority'}
            </label>
            <select
              id="alert-priority-filter"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | InventoryAlertPriority)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="all">
                {language === 'rw' ? 'Ibyihutirwa byose' : 'All Priorities'}
              </option>
              {(['critical', 'high', 'medium', 'low'] as const).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p][language]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {language === 'rw'
              ? 'Nta mburo ihuye n’ibyo washunguye muri iki gihe.'
              : 'No alerts match the selected priority and status filters.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredAlerts.map((alert) => {
              const isBusy = busyKey === alert.alertKey;
              const isEditing = editingAlertKey === alert.alertKey;
              return (
                <li key={alert.alertKey} className="px-5 py-4 space-y-2 hover:bg-slate-50/70">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={PRIORITY_TEXT_CLASS[alert.priority]}>
                          {PRIORITY_LABELS[alert.priority][language]}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">{STATUS_LABELS[alert.status][language]}</span>
                        {alert.metricValueRwf > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-700">
                              {formatRwf(alert.metricValueRwf)}
                            </span>
                          </>
                        )}
                        {alert.updatedAt && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {formatKigaliDateTime(alert.updatedAt)}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {language === 'rw' ? alert.titleRw : alert.titleEn}
                      </h3>
                      <p className="text-xs text-slate-700">
                        {language === 'rw' ? alert.summaryRw : alert.summaryEn}
                      </p>
                      <p className="text-xs text-slate-500">
                        {language === 'rw' ? alert.explanationRw : alert.explanationEn}
                      </p>
                      {alert.actionNotes && (
                        <p className="text-xs text-emerald-800 pt-0.5">
                          {language === 'rw' ? 'Icyakozwe:' : 'Note:'} {alert.actionNotes}
                          {alert.actorName ? ` — ${alert.actorName}` : ''}
                        </p>
                      )}
                    </div>

                    {canManageAlerts && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {alert.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAlertKey(isEditing ? null : alert.alertKey);
                              setActionNotes(alert.actionNotes || '');
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-700 whitespace-nowrap"
                          >
                            {language === 'rw' ? 'Andika Impamvu' : 'Add Note'}
                          </button>
                        )}
                        {alert.status === 'open' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Acknowledge alert: ${alert.titleEn}`}
                            onClick={() => void handleAlertAction(alert, 'acknowledged')}
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-800 inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{language === 'rw' ? 'Yabonywe' : 'Acknowledge'}</span>
                          </button>
                        )}
                        {alert.status !== 'resolved' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Resolve alert: ${alert.titleEn}`}
                            onClick={() => void handleAlertAction(alert, 'resolved')}
                            className="px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>{language === 'rw' ? 'Kemura' : 'Resolve'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Reopen alert: ${alert.titleEn}`}
                            onClick={() => void handleAlertAction(alert, 'open')}
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-700 whitespace-nowrap disabled:opacity-50"
                          >
                            {language === 'rw' ? 'Fungura Nanone' : 'Reopen'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing && (
                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={actionNotes}
                        onChange={(e) => setActionNotes(e.target.value)}
                        placeholder={
                          language === 'rw'
                            ? 'Sobanura icyemezo cyafashwe cyangwa igikorwa gikurikiraho...'
                            : 'Record verification notes or planned corrective action...'
                        }
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAlertAction(alert, 'acknowledged')}
                        className="px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg whitespace-nowrap"
                      >
                        {language === 'rw' ? 'Bika & Wemeze' : 'Save & Acknowledge'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Feature 1: Stockout Prediction */}
      <StockoutPredictionSection
        items={report.stockoutPredictions}
        language={language}
      />

      {/* Features 2 & 3: Overstock & Dead Stock */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <OverstockSection items={report.overstockItems} language={language} />
        <DeadStockSection items={report.deadStockItems} language={language} />
      </div>

      {/* Feature 4: Stock Movement Anomaly Detection */}
      <AnomalySection items={report.anomalies} language={language} />
    </div>
  );
};

const StockoutPredictionSection: React.FC<{
  items: StockoutPrediction[];
  language: Language;
}> = ({ items, language }) => {
  const [riskOnly, setRiskOnly] = useState(false);

  const visible = useMemo(
    () => (riskOnly ? items.filter((i) => i.riskLevel !== 'healthy') : items),
    [items, riskOnly]
  );

  const riskLabel = (level: StockoutPrediction['riskLevel']) => {
    switch (level) {
      case 'out_of_stock':
        return { text: language === 'rw' ? 'Byashize (0)' : 'Out of Stock', cls: 'text-red-700 font-semibold' };
      case 'critical':
        return { text: language === 'rw' ? 'Birashira vuba cyane' : 'Critical Risk', cls: 'text-red-700 font-semibold' };
      case 'warning':
        return { text: language === 'rw' ? 'Bigeze hafi yo gushira' : 'Early Warning', cls: 'text-amber-700 font-semibold' };
      case 'insufficient_data':
        return { text: language === 'rw' ? 'Amakuru make' : 'Low Data', cls: 'text-slate-500' };
      default:
        return { text: language === 'rw' ? 'Bihagije' : 'Healthy', cls: 'text-emerald-700 font-medium' };
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw'
              ? '1. Iteganyabubiko ryo Gushira (Stockout Prediction)'
              : 'Stockout Prediction & Days of Cover'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'rw'
              ? 'Igaragaza itariki igicuruzwa gishobora gushirira hashingiwe ku muvuduko w’igurisha n’iminsi yo kugezwaho ibishya.'
              : 'Combines current stock, weighted sales velocity, and supplier lead time. Marks items with thin sales history honestly.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRiskOnly((v) => !v)}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            riskOnly
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {riskOnly
            ? language === 'rw'
              ? 'Erekana byose'
              : 'Show All SKUs'
            : language === 'rw'
              ? 'Ibifite ibyago gusa'
              : 'At-Risk Only'}
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          {language === 'rw'
            ? 'Nta bicuruzwa birimo byagaragaye mu byiciro byatoranyijwe.'
            : 'No products found in the selected scope.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Bihari' : 'Stock'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ku munsi' : 'Vel / Day'}</th>
                <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Iminsi bisigaje' : 'Cover'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Itariki yo Gushira' : 'Est. Stockout'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Imiterere' : 'Risk & Data'}</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Impamvu' : 'Reasoning'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visible.map((p) => {
                const risk = riskLabel(p.riskLevel);
                return (
                  <tr key={p.productId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {language === 'rw' ? p.productName : p.productNameEn}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.sku} · LT {p.leadTimeDays}d
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {p.currentStock} {p.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p.dailyVelocity.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {p.daysOfCover !== null ? `${p.daysOfCover}d` : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {p.predictedStockoutDateIso ? p.predictedStockoutDateIso.slice(0, 10) : '—'}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className={risk.cls}>{risk.text}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.confidence === 'high'
                          ? language === 'rw'
                            ? 'Icyizere: Hejuru'
                            : 'Confidence: High'
                          : p.confidence === 'medium'
                            ? language === 'rw'
                              ? 'Icyizere: Gito'
                              : 'Confidence: Medium'
                            : language === 'rw'
                              ? 'Amakuru make'
                              : 'Insufficient history'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                      {language === 'rw' ? p.explanationRw : p.explanationEn}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const OverstockSection: React.FC<{
  items: OverstockItem[];
  language: Language;
}> = ({ items, language }) => (
  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
    <div className="px-5 py-4 border-b border-slate-200">
      <h2 className="font-display text-sm font-semibold text-slate-900">
        {language === 'rw' ? 'Ububiko Bwuzuye Umurengera (Overstock)' : 'Overstock Detection'}
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        {language === 'rw'
          ? 'Ibicuruzwa birengeje umubare ugenewe gukoreshwa mu minsi iri imbere.'
          : 'Products exceeding target cover days with capital efficiency recommendations.'}
      </p>
    </div>
    {items.length === 0 ? (
      <div className="p-8 text-center text-xs text-slate-500">
        {language === 'rw'
          ? 'Nta bubiko bufite umurengera urenze urugero rwemewe.'
          : 'No overstocked SKUs detected in the current filter.'}
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
              <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Umurengera' : 'Excess'}</th>
              <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Agaciro' : 'Excess Value'}</th>
              <th className="py-2.5 px-4">{language === 'rw' ? 'Inama' : 'Recommendation'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {items.map((item) => (
              <tr key={item.productId} className="hover:bg-slate-50">
                <td className="py-2.5 px-4">
                  <div className="font-semibold text-slate-900">
                    {language === 'rw' ? item.productName : item.productNameEn}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {item.currentStock} / max {item.recommendedMaxUnits} {item.unit}
                  </div>
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                  +{item.excessUnits}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {formatRwf(item.excessValueRwf)}
                </td>
                <td className="py-2.5 px-4 text-slate-600">
                  {language === 'rw' ? item.recommendationRw : item.recommendationEn}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const DeadStockSection: React.FC<{
  items: DeadStockItem[];
  language: Language;
}> = ({ items, language }) => (
  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
    <div className="px-5 py-4 border-b border-slate-200">
      <h2 className="font-display text-sm font-semibold text-slate-900">
        {language === 'rw' ? 'Ibicuruzwa Bidacuruzwa (Dead Stock)' : 'Dead Stock & Tied-Up Capital'}
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        {language === 'rw'
          ? 'Ibitagurishwa cyangwa bigenda buhoro cyane hamwe n’amafaranga byahejeje mu bubiko.'
          : 'Unsold or stagnant inventory tying up working capital.'}
      </p>
    </div>
    {items.length === 0 ? (
      <div className="p-8 text-center text-xs text-slate-500">
        {language === 'rw'
          ? 'Ibicuruzwa byose biri mu bubiko birimo kugenda neza.'
          : 'No stagnant dead stock flagged for the current threshold.'}
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
              <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Iminsi' : 'Idle'}</th>
              <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Igishoro Giheze' : 'Tied Capital'}</th>
              <th className="py-2.5 px-4">{language === 'rw' ? 'Inama' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {items.map((item) => (
              <tr key={item.productId} className="hover:bg-slate-50">
                <td className="py-2.5 px-4">
                  <div className="font-semibold text-slate-900">
                    {language === 'rw' ? item.productName : item.productNameEn}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {item.currentStock} {item.unit}
                  </div>
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 font-semibold">
                  {item.daysSinceLastSale}d
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {formatRwf(item.tiedUpCapitalRwf)}
                </td>
                <td className="py-2.5 px-4 text-slate-600">
                  {language === 'rw' ? item.recommendationRw : item.recommendationEn}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const AnomalySection: React.FC<{
  items: StockAnomaly[];
  language: Language;
}> = ({ items, language }) => (
  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
      <div>
        <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700" />
          <span>
            {language === 'rw'
              ? 'Impinduka Zidasanzwe mu Bubiko (Anomaly Detection)'
              : 'Stock Movement Anomaly Detection'}
          </span>
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          {language === 'rw'
            ? 'Itahura igihombo kidateganyijwe, ikosorwa ry’ububiko rikemangwa, ibigarurwa bikabije n’izamuka ridasanzwe.'
            : 'Flags unexpected damage losses, negative adjustments, abnormal voids/returns, and statistical demand spikes.'}
        </p>
      </div>
    </div>
    {items.length === 0 ? (
      <div className="p-8 text-center text-xs text-slate-500">
        {language === 'rw'
          ? 'Nta mpinduka zidasanzwe zagaragaye mu gitabo cy’ububiko.'
          : 'No unusual stock movements, losses, or void anomalies detected.'}
      </div>
    ) : (
      <ul className="divide-y divide-slate-100 text-xs">
        {items.map((a) => (
          <li key={a.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span className={PRIORITY_TEXT_CLASS[a.severity]}>
                  {PRIORITY_LABELS[a.severity][language]}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono text-slate-500">{a.branchName}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {formatKigaliDateTime(a.detectedAtIso)}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-slate-600">{a.actorName}</span>
              </div>
              <div className="font-semibold text-slate-900">
                {language === 'rw' ? a.titleRw : a.titleEn}
              </div>
              <div className="text-slate-600">
                {language === 'rw' ? a.explanationRw : a.explanationEn}
              </div>
              <div className="text-amber-800">
                {language === 'rw' ? a.investigationReasonRw : a.investigationReasonEn}
              </div>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="font-semibold text-slate-900">
                {a.quantityDelta > 0 ? `+${a.quantityDelta}` : a.quantityDelta} units
              </div>
              <div className="text-slate-500">{formatRwf(a.impactRwf)}</div>
            </div>
          </li>
        ))}
      </ul>
    )}
  </section>
);
