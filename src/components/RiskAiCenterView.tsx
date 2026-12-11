import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatRwf } from '../domain/money';
import { evaluateWorkspaceRisks } from '../domain/riskEngine';
import { hasPermission } from '../domain/security';
import type {
  AiMitigationPlan,
  DetectedRisk,
  Language,
  RiskCategory,
  RiskSeverity,
} from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface RiskAiCenterViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  onNavigate: (tab: string) => void;
  onRefresh: () => Promise<void>;
}

const SEVERITY_TEXT_CLASS: Record<RiskSeverity, string> = {
  critical: 'text-red-700',
  high: 'text-amber-700',
  medium: 'text-slate-800',
  low: 'text-slate-500',
};

const CATEGORY_LABELS: Record<RiskCategory, { rw: string; en: string }> = {
  inventory: { rw: 'Ububiko', en: 'Inventory' },
  pricing: { rw: 'Ibiciro & Inyungu', en: 'Pricing & Margin' },
  cash: { rw: 'Isanduku', en: 'Cash Drawer' },
  credit: { rw: 'Imyenda', en: 'Customer Credit' },
  fiscal: { rw: 'EBM & Imisoro', en: 'Fiscal & EBM' },
  security: { rw: 'Umutekano', en: 'Security' },
};

export const RiskAiCenterView: React.FC<RiskAiCenterViewProps> = ({
  workspace,
  language,
  onNavigate,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canManageRisks = hasPermission(workspace.user.role, 'manage_risks');

  const [categoryFilter, setCategoryFilter] = useState<'all' | RiskCategory>('all');
  const [showResolved, setShowResolved] = useState(false);
  const [aiPlans, setAiPlans] = useState<Record<string, AiMitigationPlan>>({});
  const [loadingRiskId, setLoadingRiskId] = useState<string | null>(null);
  const [savingRiskId, setSavingRiskId] = useState<string | null>(null);
  const [riskError, setRiskError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [askingAi, setAskingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReply, setAiReply] = useState<{
    answer: string;
    diagnosis: string;
    recommendedSteps: string[];
    suggestedView: string;
    model: string;
  } | null>(null);

  const evaluated = useMemo(
    () =>
      evaluateWorkspaceRisks({
        business: workspace.business,
        products: workspace.products,
        inventoryBalances: workspace.inventoryBalances,
        sales: workspace.sales,
        cashSessions: workspace.cashSessions,
        customers: workspace.customers,
        customerLedger: workspace.customerLedger,
      }),
    [
      workspace.business,
      workspace.products,
      workspace.inventoryBalances,
      workspace.sales,
      workspace.cashSessions,
      workspace.customers,
      workspace.customerLedger,
    ]
  );

  const caseByRiskKey = useMemo(() => {
    const map = new Map(workspace.riskCases.map((c) => [c.riskId, c]));
    return map;
  }, [workspace.riskCases]);

  const resolvedCount = useMemo(
    () => workspace.riskCases.filter((c) => c.status === 'resolved').length,
    [workspace.riskCases]
  );

  const filteredRisks = useMemo(() => {
    return evaluated.risks.filter((risk) => {
      if (categoryFilter !== 'all' && risk.category !== categoryFilter) return false;
      const existingCase = caseByRiskKey.get(risk.id);
      if (!showResolved && existingCase?.status === 'resolved') return false;
      return true;
    });
  }, [evaluated.risks, categoryFilter, showResolved, caseByRiskKey]);

  const handleAnalyzeRisk = async (risk: DetectedRisk) => {
    setRiskError(null);
    setLoadingRiskId(risk.id);
    try {
      const plan = await cloudApi.solveRiskWithAi(workspace, {
        lang: language,
        risk: {
          key: risk.id,
          category: risk.category,
          severity: risk.severity,
          title: language === 'rw' ? risk.titleRw : risk.titleEn,
          description: language === 'rw' ? risk.descriptionRw : risk.descriptionEn,
          exposureRwf: risk.impactRwf,
          recommendedModule: risk.recommendedActionTab,
        },
      });
      setAiPlans((prev) => ({ ...prev, [risk.id]: plan }));
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : 'Unable to run AI risk analysis.');
    } finally {
      setLoadingRiskId(null);
    }
  };

  const handleUpdateRiskStatus = async (
    risk: DetectedRisk,
    status: 'open' | 'mitigating' | 'resolved'
  ) => {
    setRiskError(null);
    setSavingRiskId(risk.id);
    try {
      const plan = aiPlans[risk.id];
      const aiSummary = plan
        ? `${plan.rootCause} | Steps: ${plan.immediateSteps.join(' ; ')}`
        : caseByRiskKey.get(risk.id)?.aiPlanSummary;

      await cloudApi.upsertRiskCase(workspace, {
        riskKey: risk.id,
        title: language === 'rw' ? risk.titleRw : risk.titleEn,
        category: risk.category,
        severity: risk.severity,
        status,
        mitigationNotes:
          status === 'resolved'
            ? language === 'rw'
              ? 'Byakemuriwe mu gicu na Risk Handler.'
              : 'Mitigated and verified in Cloud Risk Handler.'
            : '',
        aiPlanSummary: aiSummary,
      });
      await onRefresh();
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : 'Unable to save risk case.');
    } finally {
      setSavingRiskId(null);
    }
  };

  const runAssistant = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAiError(null);
    setAskingAi(true);
    try {
      const reply = await cloudApi.askAiAssistant(workspace, {
        lang: language,
        question: clean,
        activeView: 'riskAi',
        topRisks: evaluated.risks.slice(0, 5).map((r) => ({
          title: language === 'rw' ? r.titleRw : r.titleEn,
          severity: r.severity,
          category: r.category,
          description: language === 'rw' ? r.descriptionRw : r.descriptionEn,
        })),
      });
      setAiReply(reply);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Cloud AI request failed.');
    } finally {
      setAskingAi(false);
    }
  };

  const starterPrompts =
    language === 'rw'
      ? [
          'Sobanura uko TVA ya 18% n’amahoro y’akarere bibarwa kuri POS.',
          'Ni ibihe bicuruzwa bishira mu bubiko tugomba gutumiza vuba?',
          'Nagenzura nte ikinyuranyo cy’amafaranga mu isanduku (Cash variance)?',
        ]
      : [
          'Explain Rwanda VAT 18% and Local Levy calculation at POS checkout.',
          'Which low-stock or out-of-stock SKUs need urgent purchase orders?',
          'How do we resolve negative pricing margins and cash variances?',
        ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">{t.riskAi.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.riskAi.subtitle}</p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.riskAi.criticalRisks}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {evaluated.metrics.criticalCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.riskAi.highRisks}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {evaluated.metrics.highCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.riskAi.totalExposure}</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatRwf(evaluated.metrics.totalExposureRwf)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            {language === 'rw' ? 'Ibyakemutse (Cloud)' : 'Resolved Cases (Cloud)'}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {resolvedCount}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Risk Queue */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {language === 'rw' ? 'Urutonde rw’Impanuka Ziboneka' : 'Live Detected Risks'}
              </h2>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showResolved}
                onChange={(e) => setShowResolved(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>{language === 'rw' ? 'Erekana n’ibyakemutse' : 'Show resolved'}</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['all', 'inventory', 'pricing', 'cash', 'credit', 'fiscal', 'security'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat === 'all' ? t.pos.allCategories : CATEGORY_LABELS[cat][language]}
                </button>
              )
            )}
          </div>

          {riskError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700"
            >
              {riskError}
            </div>
          )}

          {filteredRisks.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">{t.riskAi.noRisksTitle}</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">{t.riskAi.noRisksDesc}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredRisks.map((risk) => {
                const cloudCase = caseByRiskKey.get(risk.id);
                const plan = aiPlans[risk.id];
                const isResolved = cloudCase?.status === 'resolved';
                const busyAi = loadingRiskId === risk.id;
                const busySave = savingRiskId === risk.id;

                return (
                  <article key={risk.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
                          <span className={SEVERITY_TEXT_CLASS[risk.severity]}>{risk.severity}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">
                            {CATEGORY_LABELS[risk.category][language]}
                          </span>
                          {cloudCase && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-emerald-700">{cloudCase.status}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {language === 'rw' ? risk.titleRw : risk.titleEn}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {language === 'rw' ? risk.descriptionRw : risk.descriptionEn}
                        </p>
                      </div>

                      {risk.impactRwf > 0 && (
                        <div className="text-left sm:text-right shrink-0">
                          <div className="text-[11px] text-slate-500">{t.riskAi.totalExposure}</div>
                          <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatRwf(risk.impactRwf)}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(risk.recommendedActionTab)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>{language === 'rw' ? risk.actionLabelRw : risk.actionLabelEn}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={busyAi}
                        onClick={() => void handleAnalyzeRisk(risk)}
                        className="px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {busyAi ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{busyAi ? t.riskAi.analyzing : t.riskAi.analyzeWithAi}</span>
                      </button>

                      {canManageRisks && (
                        <button
                          type="button"
                          disabled={busySave}
                          onClick={() =>
                            void handleUpdateRiskStatus(risk, isResolved ? 'open' : 'resolved')
                          }
                          className="px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-60 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          {isResolved ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{t.riskAi.reopen}</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                              <span>{t.riskAi.markResolved}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {plan && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                        <div className="flex items-center justify-between text-slate-900 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                            {language === 'rw' ? 'Inama y’Igisubizo ya AI' : 'AI Mitigation Plan'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">{plan.model}</span>
                        </div>
                        <p className="text-slate-700">
                          <strong className="text-slate-900">
                            {language === 'rw' ? 'Impamvu:' : 'Root Cause:'}
                          </strong>{' '}
                          {plan.rootCause}
                        </p>
                        {plan.immediateSteps.length > 0 && (
                          <ol className="list-decimal list-inside space-y-1 text-slate-700">
                            {plan.immediateSteps.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        )}
                        <p className="text-slate-600">
                          <strong className="text-slate-800">
                            {language === 'rw' ? 'Kwirinda:' : 'Prevention:'}
                          </strong>{' '}
                          {plan.preventiveControl}
                          {plan.impactEstimate ? ` — ${plan.impactEstimate}` : ''}
                        </p>
                      </div>
                    )}

                    {!plan && cloudCase?.aiPlanSummary && (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                        {cloudCase.aiPlanSummary}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Cloud AI Problem Solver */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {t.riskAi.aiHelperTitle}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">{t.riskAi.aiHelperSubtitle}</p>
          </div>

          <div className="space-y-1.5">
            {starterPrompts.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setQuestion(prompt);
                  void runAssistant(prompt);
                }}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200 rounded-lg transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAssistant(question);
            }}
            className="space-y-2.5"
          >
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t.riskAi.askPlaceholder}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={askingAi || question.trim().length < 2}
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
            >
              {askingAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{askingAi ? t.riskAi.analyzing : t.riskAi.send}</span>
            </button>
          </form>

          {aiError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          {aiReply && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="flex items-center justify-between text-slate-500 font-mono text-[11px]">
                <span>Cloud AI</span>
                <span>{aiReply.model}</span>
              </div>
              <p className="text-slate-900 font-medium leading-relaxed">{aiReply.answer}</p>
              {aiReply.diagnosis && (
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">
                    {language === 'rw' ? 'Isesengura:' : 'Diagnosis:'}
                  </strong>{' '}
                  {aiReply.diagnosis}
                </p>
              )}
              {aiReply.recommendedSteps.length > 0 && (
                <ol className="list-decimal list-inside space-y-1 text-slate-700">
                  {aiReply.recommendedSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              )}
              {aiReply.suggestedView && (
                <button
                  type="button"
                  onClick={() => onNavigate(aiReply.suggestedView)}
                  className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold"
                >
                  <span>
                    {language === 'rw' ? 'Fungura Igice Gikwiye' : 'Open Suggested Module'}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
