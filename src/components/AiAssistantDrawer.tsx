import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Loader2, Send, Sparkles, X } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { evaluateWorkspaceRisks } from '../domain/riskEngine';
import type { Language } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceBundle;
  language: Language;
  activeView: string;
  activeError: string | null;
  initialPrompt?: string | null;
  onNavigate: (tab: string) => void;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  workspace,
  language,
  activeView,
  activeError,
  initialPrompt,
  onNavigate,
}) => {
  const t = getTranslations(language);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<{
    answer: string;
    diagnosis: string;
    recommendedSteps: string[];
    suggestedView: string;
    model: string;
  } | null>(null);

  const topRisks = useMemo(() => {
    const res = evaluateWorkspaceRisks({
      business: workspace.business,
      products: workspace.products,
      inventoryBalances: workspace.inventoryBalances,
      sales: workspace.sales,
      cashSessions: workspace.cashSessions,
      customers: workspace.customers,
      customerLedger: workspace.customerLedger,
    });
    return res.risks.slice(0, 5).map((r) => ({
      title: language === 'rw' ? r.titleRw : r.titleEn,
      severity: r.severity,
      category: r.category,
      description: language === 'rw' ? r.descriptionRw : r.descriptionEn,
    }));
  }, [workspace, language]);

  const ask = async (text: string) => {
    const clean = text.trim();
    if (clean.length < 2) return;
    setError(null);
    setLoading(true);
    try {
      const result = await cloudApi.askAiAssistant(workspace, {
        lang: language,
        question: clean,
        activeView,
        activeError,
        topRisks,
      });
      setReply(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Cloud AI solver.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPrompt) {
      setQuestion(initialPrompt);
      void ask(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  if (!open) return null;

  const quickChips =
    language === 'rw'
      ? [
          'Sobanura TVA 18% na Local Levy kuri iyi konti',
          'Ni ibihe bibazo byihutirwa byabonetse uyu munsi?',
          'Nkemura nte ikosa rya EBM cyangwa ububiko?',
        ]
      : [
          'Explain Rwanda VAT 18% and Local Levy for this store',
          'Summarize urgent risks detected across stock and cash',
          'How do I resolve EBM or checkout validation errors?',
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-drawer-title"
    >
      <div className="bg-white w-full max-w-md h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-700" />
            <h2 id="ai-drawer-title" className="font-display text-sm font-bold text-slate-900">
              {t.riskAi.aiHelperTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <p className="text-slate-600">{t.riskAi.aiHelperSubtitle}</p>

          {activeError && (
            <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 space-y-2">
              <div className="font-semibold text-amber-900">
                {language === 'rw' ? 'Ikosa rihari:' : 'Active System Message:'}
              </div>
              <div className="font-mono text-[11px] text-amber-800 break-words">{activeError}</div>
              <button
                type="button"
                onClick={() => {
                  const p =
                    language === 'rw'
                      ? `Sobanura kandi ukemure iki kibazo: ${activeError}`
                      : `Diagnose and solve this issue: ${activeError}`;
                  setQuestion(p);
                  void ask(p);
                }}
                className="px-2.5 py-1 bg-white border border-amber-300 rounded text-amber-900 font-semibold hover:bg-amber-100"
              >
                {language === 'rw' ? 'Sesengura iki kibazo' : 'Diagnose This Issue'}
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            {quickChips.map((chip, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setQuestion(chip);
                  void ask(chip);
                }}
                className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 text-slate-700"
              >
                {chip}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700">
              {error}
            </div>
          )}

          {reply && (
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>Cloud AI</span>
                <span>{reply.model}</span>
              </div>
              <p className="text-slate-900 font-medium leading-relaxed">{reply.answer}</p>
              {reply.diagnosis && (
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">
                    {language === 'rw' ? 'Isesengura:' : 'Diagnosis:'}
                  </strong>{' '}
                  {reply.diagnosis}
                </p>
              )}
              {reply.recommendedSteps.length > 0 && (
                <ol className="list-decimal list-inside space-y-1 text-slate-700">
                  {reply.recommendedSteps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              )}
              {reply.suggestedView && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(reply.suggestedView);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  <span>{language === 'rw' ? 'Jya kuri iki gice' : 'Go to Module'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
          className="p-4 border-t border-slate-200 space-y-2"
        >
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.riskAi.askPlaceholder}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{loading ? t.riskAi.analyzing : t.riskAi.send}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
