import React, { useMemo, useState } from 'react';
import { Send, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  answerInventoryQuestionLocally,
  buildInventoryAiDigest,
  runInventoryWhatIfSimulation,
  type InventoryIntelligenceReport,
  type WhatIfScenarioInput,
} from '../../domain/inventoryIntelligence';
import { formatRwf } from '../../domain/money';
import type { Branch, InventoryBalance, Language, Product } from '../../domain/types';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: string[];
  recommendedActions?: string[];
  dataCaveat?: string;
}

interface AssistantAndSimulatorPanelProps {
  report: InventoryIntelligenceReport;
  language: Language;
  products: Product[];
  branches: Branch[];
  allBranchBalances: InventoryBalance[];
  canUseAssistant: boolean;
  onAskAi: (payload: {
    question: string;
    inventoryDigest: Record<string, unknown>;
    history: Array<{ role: 'user' | 'assistant'; text: string }>;
  }) => Promise<{
    answer: string;
    highlights: string[];
    recommendedActions: string[];
    suggestedSection: string;
    dataCaveat: string;
  }>;
}

const PRESET_QUESTIONS_EN = [
  'Which products might run out soon?',
  'Which products are overstocked?',
  'What should I purchase today?',
  'Which products are not selling?',
  'Which products are tying up my money?',
  'Which supplier performs best?',
  'Which warehouse has excess stock?',
  'What inventory problems need attention?',
];

const PRESET_QUESTIONS_RW = [
  'Ni ibihe bicuruzwa bishobora gushira vuba?',
  'Ni ibihe bicuruzwa biri mu bubiko ku murengera?',
  'Nakenera kurangura iki uyu munsi?',
  'Ni ibihe bicuruzwa bitagurishwa?',
  'Ni ibihe bicuruzwa byahejeje amafaranga yanjye?',
  'Ni uwuhe mugemura ukora neza kurusha abandi?',
  'Ni irihe shami rifite ububiko bwinshi bwimurwa?',
  'Ni ibihe bibazo by’ububiko bikeneye kwitabwaho ubu?',
];

export const AssistantAndSimulatorPanel: React.FC<AssistantAndSimulatorPanelProps> = ({
  report,
  language,
  products,
  branches,
  allBranchBalances,
  canUseAssistant,
  onAskAi,
}) => {
  // Feature 11: Conversational AI Inventory Assistant
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Feature 12: Non-mutating What-If Scenario Simulator
  const [scenario, setScenario] = useState<WhatIfScenarioInput>({
    salesChangePercent: 20,
    supplierDelayDays: 0,
    budgetCapRwf: null,
    priceChangePercent: 0,
    simulatedTransfer: null,
  });
  const [transferEnabled, setTransferEnabled] = useState(false);
  const [simProdId, setSimProdId] = useState(products[0]?.id ?? '');
  const [simFromBranch, setSimFromBranch] = useState(branches[0]?.id ?? '');
  const [simToBranch, setSimToBranch] = useState(branches[1]?.id ?? branches[0]?.id ?? '');
  const [simQty, setSimQty] = useState('10');

  const effectiveScenario: WhatIfScenarioInput = useMemo(() => {
    if (!transferEnabled || !simProdId || !simFromBranch || !simToBranch) {
      return { ...scenario, simulatedTransfer: null };
    }
    return {
      ...scenario,
      simulatedTransfer: {
        productId: simProdId,
        fromBranchId: simFromBranch,
        toBranchId: simToBranch,
        quantity: Math.max(1, Number(simQty || 1)),
      },
    };
  }, [scenario, transferEnabled, simProdId, simFromBranch, simToBranch, simQty]);

  const simResult = useMemo(
    () =>
      runInventoryWhatIfSimulation(
        report,
        products,
        branches,
        allBranchBalances,
        effectiveScenario
      ),
    [report, products, branches, allBranchBalances, effectiveScenario]
  );

  const inventoryDigest = useMemo(() => buildInventoryAiDigest(report), [report]);

  const sendQuestion = async (qText: string) => {
    const clean = qText.trim();
    if (!clean || !canUseAssistant) return;
    setAiError(null);
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: clean };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setQuestion('');
    setSending(true);
    try {
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      const reply = isOnline
        ? await onAskAi({
            question: clean,
            inventoryDigest,
            history: nextTurns.map((item) => ({ role: item.role, text: item.text })),
          })
        : answerInventoryQuestionLocally(report, clean, language);

      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: reply.answer,
          highlights: reply.highlights,
          recommendedActions: reply.recommendedActions,
          dataCaveat: reply.dataCaveat,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('FORBIDDEN')) {
        setAiError(msg);
      } else {
        // Fallback to strict deterministic real-data digest analyzer when AI gateway/key or internet is unavailable
        const localReply = answerInventoryQuestionLocally(report, clean, language);
        setTurns((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: localReply.answer,
            highlights: localReply.highlights,
            recommendedActions: localReply.recommendedActions,
            dataCaveat: localReply.dataCaveat,
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  };

  const presets = language === 'rw' ? PRESET_QUESTIONS_RW : PRESET_QUESTIONS_EN;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Feature 11: Grounded AI Inventory Assistant */}
      <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Umufasha w’Ububiko wa AI (Grounded Assistant)'
                : 'AI Inventory Assistant'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'rw'
              ? 'Asubiza ibibazo ashingiye ku mibare nyakuri y’ubucuruzi bwawe gusa.'
              : 'Answers inventory, supplier, and working-capital questions exclusively from your live business records.'}
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending || !canUseAssistant}
                onClick={() => void sendQuestion(q)}
                className="px-2.5 py-1.5 text-xs text-left border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-700 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {aiError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {aiError}
            </div>
          )}

          <div className="space-y-3 max-h-[420px] overflow-y-auto border-t border-b border-slate-100 py-3">
            {turns.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                {language === 'rw'
                  ? 'Hitamo kimwe mu bibazo biri hejuru cyangwa wandike ikibazo cyawe.'
                  : 'Select one of the quick questions above or ask any question about your stock.'}
              </p>
            ) : (
              turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`p-3 rounded-lg text-xs space-y-2 ${
                    turn.role === 'user'
                      ? 'bg-emerald-50 text-emerald-950 ml-6'
                      : 'bg-slate-50 text-slate-800 mr-4 border border-slate-200'
                  }`}
                >
                  <div className="font-semibold text-slate-600">
                    {turn.role === 'user'
                      ? language === 'rw'
                        ? 'Wowe'
                        : 'You'
                      : language === 'rw'
                        ? 'Umufasha wa AI'
                        : 'Inventory AI'}
                  </div>
                  <p className="leading-relaxed whitespace-pre-wrap">{turn.text}</p>
                  {turn.highlights && turn.highlights.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {turn.highlights.map((h, idx) => (
                        <li key={idx}>{h}</li>
                      ))}
                    </ul>
                  )}
                  {turn.recommendedActions && turn.recommendedActions.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/70 space-y-0.5">
                      <div className="font-semibold text-slate-800">
                        {language === 'rw' ? 'Icyo wakora:' : 'Recommended Next Steps:'}
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                        {turn.recommendedActions.map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {turn.dataCaveat && (
                    <div className="text-[11px] text-slate-500">{turn.dataCaveat}</div>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div className="text-xs text-slate-500 py-2">
                {language === 'rw' ? 'AI irimo gusesengura amakuru yawe...' : 'Analyzing your inventory data...'}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(question);
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="inv-ai-question" className="sr-only">
              {language === 'rw' ? 'Baza Umufasha wa AI' : 'Ask Inventory AI Assistant'}
            </label>
            <input
              id="inv-ai-question"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={!canUseAssistant || sending}
              placeholder={
                language === 'rw'
                  ? 'Baza ikibazo ku bubiko, abagemura cyangwa amashami...'
                  : 'Ask about stockouts, capital tied up, suppliers, or transfers...'
              }
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={!canUseAssistant || sending || !question.trim()}
              className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{language === 'rw' ? 'Ohereza' : 'Ask AI'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Feature 12: Predictive What-If Simulator */}
      <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
              <span>
                {language === 'rw'
                  ? 'Isuzuma ry’Ibishobora Kubaho (What-If Simulation)'
                  : 'Predictive What-If Scenario Simulator'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {language === 'rw'
                ? 'Gerageza impinduka zitagira icyo zihindura ku bubiko bwawe nyakuri.'
                : 'Test demand shifts, supplier delays, budget cuts, pricing changes, or transfers safely without altering live stock.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setScenario({
                salesChangePercent: 0,
                supplierDelayDays: 0,
                budgetCapRwf: null,
                priceChangePercent: 0,
                simulatedTransfer: null,
              });
              setTransferEnabled(false);
            }}
            className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-700 whitespace-nowrap"
          >
            {language === 'rw' ? 'Subizaho' : 'Reset'}
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <label htmlFor="sim-sales">
                  {language === 'rw' ? 'Impinduka ku Igurisha (%)' : 'Sales Demand Change (%)'}
                </label>
                <span className="font-mono tabular-nums text-emerald-700">
                  {scenario.salesChangePercent >= 0
                    ? `+${scenario.salesChangePercent}%`
                    : `${scenario.salesChangePercent}%`}
                </span>
              </div>
              <input
                id="sim-sales"
                type="range"
                min={-50}
                max={100}
                step={5}
                value={scenario.salesChangePercent}
                onChange={(e) =>
                  setScenario((s) => ({ ...s, salesChangePercent: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <label htmlFor="sim-delay">
                  {language === 'rw' ? 'Gukererwa k’Ugemura (Iminsi)' : 'Supplier Lead Delay (Days)'}
                </label>
                <span className="font-mono tabular-nums text-amber-700">
                  +{scenario.supplierDelayDays}d
                </span>
              </div>
              <input
                id="sim-delay"
                type="range"
                min={0}
                max={30}
                step={1}
                value={scenario.supplierDelayDays}
                onChange={(e) =>
                  setScenario((s) => ({ ...s, supplierDelayDays: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="sim-budget" className="block font-medium text-slate-700 mb-1">
                {language === 'rw' ? 'Ingengo yo Kurangura (RWF)' : 'Purchasing Budget Cap (RWF)'}
              </label>
              <input
                id="sim-budget"
                type="number"
                min={0}
                step={10000}
                value={scenario.budgetCapRwf ?? ''}
                onChange={(e) =>
                  setScenario((s) => ({
                    ...s,
                    budgetCapRwf: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  }))
                }
                placeholder={language === 'rw' ? 'Nta mupaka' : 'Unlimited'}
                className="w-full px-3 py-1.5 font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <label htmlFor="sim-price">
                  {language === 'rw' ? 'Impinduka ku Giciro (%)' : 'Selling Price Adjustment (%)'}
                </label>
                <span className="font-mono tabular-nums text-slate-900">
                  {scenario.priceChangePercent >= 0
                    ? `+${scenario.priceChangePercent}%`
                    : `${scenario.priceChangePercent}%`}
                </span>
              </div>
              <input
                id="sim-price"
                type="range"
                min={-30}
                max={50}
                step={5}
                value={scenario.priceChangePercent}
                onChange={(e) =>
                  setScenario((s) => ({ ...s, priceChangePercent: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700"
              />
            </div>
          </div>

          {branches.length >= 2 && products.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transferEnabled}
                  onChange={(e) => setTransferEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  {language === 'rw'
                    ? 'Gerageza kwimura ububiko hagati y’amashami'
                    : 'Simulate inter-branch stock transfer'}
                </span>
              </label>
              {transferEnabled && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    aria-label="Simulated product"
                    value={simProdId}
                    onChange={(e) => setSimProdId(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {products
                      .filter((p) => p.isActive)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {language === 'rw' ? p.nameRw : p.name}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label="Source branch"
                    value={simFromBranch}
                    onChange={(e) => setSimFromBranch(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        From: {b.code}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Destination branch"
                    value={simToBranch}
                    onChange={(e) => setSimToBranch(e.target.value)}
                    className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        To: {b.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    aria-label="Simulated transfer quantity"
                    min={1}
                    value={simQty}
                    onChange={(e) => setSimQty(e.target.value)}
                    className="px-2 py-1.5 font-mono border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              )}
            </div>
          )}

          {/* Baseline vs Projected Comparison Grid */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div className="p-3 rounded-lg bg-slate-50">
              <div className="text-slate-500">
                {language === 'rw' ? 'Ibicuruzwa Bifite Ibyago' : 'At-Risk SKUs'}
              </div>
              <div className="mt-1 font-mono tabular-nums text-base font-bold text-slate-900">
                {simResult.baselineStockoutRiskCount} →{' '}
                <span
                  className={
                    simResult.simulatedStockoutRiskCount > simResult.baselineStockoutRiskCount
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }
                >
                  {simResult.simulatedStockoutRiskCount}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {language === 'rw' ? 'Iminsi impuzandengo:' : 'Avg cover:'}{' '}
                {simResult.baselineAvgCoverDays ?? '—'}d → {simResult.simulatedAvgCoverDays ?? '—'}d
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50">
              <div className="text-slate-500">
                {language === 'rw' ? 'Ikiguzi cyo Kurangura' : 'Reorder Need'}
              </div>
              <div className="mt-1 font-mono tabular-nums text-base font-bold text-slate-900">
                {formatRwf(simResult.simulatedReorderCostRwf)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {language === 'rw' ? 'Mbere:' : 'Baseline:'}{' '}
                {formatRwf(simResult.baselineReorderCostRwf)}
                {simResult.budgetShortfallRwf > 0
                  ? ` · Shortfall ${formatRwf(simResult.budgetShortfallRwf)}`
                  : ''}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50">
              <div className="text-slate-500">
                {language === 'rw' ? 'Iyinjira mu minsi 30' : '30d Revenue Projection'}
              </div>
              <div className="mt-1 font-mono tabular-nums text-sm font-bold text-slate-900">
                {formatRwf(simResult.projectedMonthlyRevenueSimulatedRwf)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {language === 'rw' ? 'Mbere:' : 'Baseline:'}{' '}
                {formatRwf(simResult.projectedMonthlyRevenueBaselineRwf)}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50">
              <div className="text-slate-500">
                {language === 'rw' ? 'Inyungu mu minsi 30' : '30d Gross Profit Projection'}
              </div>
              <div className="mt-1 font-mono tabular-nums text-sm font-bold text-emerald-700">
                {formatRwf(simResult.projectedMonthlyProfitSimulatedRwf)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {language === 'rw' ? 'Mbere:' : 'Baseline:'}{' '}
                {formatRwf(simResult.projectedMonthlyProfitBaselineRwf)}
              </div>
            </div>
          </div>

          {simResult.transferNote && (
            <div className="p-2.5 rounded-lg bg-emerald-50 text-xs text-emerald-900">
              {simResult.transferNote}
            </div>
          )}

          {/* Top Impacted Products */}
          <div className="overflow-x-auto border-t border-slate-100 pt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500">
                  <th className="py-2 pr-3">{language === 'rw' ? 'Igicuruzwa' : 'SKU'}</th>
                  <th className="py-2 px-2 text-right">{language === 'rw' ? 'Iminsi (Mbere→Nyuma)' : 'Cover (Base→Sim)'}</th>
                  <th className="py-2 pl-2 text-right">{language === 'rw' ? 'Kurangura' : 'Sim Order'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {simResult.impacts.slice(0, 6).map((imp) => (
                  <tr key={imp.productId}>
                    <td className="py-2 pr-3 font-medium text-slate-900">
                      {language === 'rw' ? imp.productName : imp.productNameEn}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {imp.baselineDaysOfCover ?? '—'}d →{' '}
                      <span
                        className={
                          imp.simulatedRisk === 'critical' || imp.simulatedRisk === 'out_of_stock'
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-900 font-semibold'
                        }
                      >
                        {imp.simulatedDaysOfCover ?? '—'}d
                      </span>
                    </td>
                    <td className="py-2 pl-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {imp.recommendedOrderQty > 0
                        ? `${imp.recommendedOrderQty} (${formatRwf(imp.estimatedOrderCostRwf)})`
                        : '—'}
                      {!imp.fundedWithinBudget && (
                        <span className="ml-1 text-[11px] font-sans text-amber-700">
                          (Unfunded)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
