import React, { useState } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { SPEC_MODULES } from '../domain/specAnalysis';
import type { Language } from '../domain/types';

interface SpecAnalysisViewProps {
  language: Language;
  onNavigate: (tab: string) => void;
}

export const SpecAnalysisView: React.FC<SpecAnalysisViewProps> = ({ language, onNavigate }) => {
  const [domainFilter, setDomainFilter] = useState<string>('ALL');
  const domains = ['ALL', 'Commerce', 'Architecture', 'Security', 'Compliance', 'Operations'];

  const filtered =
    domainFilter === 'ALL'
      ? SPEC_MODULES
      : SPEC_MODULES.filter((m) => m.domain === domainFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {language === 'rw'
              ? 'Isesengura ry’Inyandiko za SMS Rwanda & Uko Zahujwe'
              : 'SMS Rwanda Specification Analysis & Unified Architecture'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            {language === 'rw'
              ? 'Buri nyandiko yose muri dosiye ya SMS Rwanda yasesenguwe ukwazo, hanyuma ihuzwa muri iyi sisitemu imwe y’ubucuruzi, POS, EBM n’umutekano w’igihugu.'
              : 'Each SMS Rwanda specification document was analyzed individually and combined into this unified POS, EBM v2.1, encryption, RBAC, and audit reporting platform.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {domains.map((dom) => (
          <button
            key={dom}
            type="button"
            onClick={() => setDomainFilter(dom)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              domainFilter === dom
                ? 'bg-emerald-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {dom}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((mod) => (
          <article
            key={mod.code}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="text-xs font-mono text-slate-500">
                {mod.code} · {mod.domain} · {mod.sourceFile}
              </div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {language === 'rw' ? mod.titleRw : mod.titleEn}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {language === 'rw' ? mod.summaryRw : mod.summaryEn}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-start gap-2 text-xs text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{language === 'rw' ? mod.implementedInAppRw : mod.implementedInAppEn}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                {mod.keyControls.join(' · ')}
              </div>
            </div>
          </article>
        ))}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Layers className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              {language === 'rw'
                ? 'Uburyo Ibi Bice Byose Bikoreshwa Muri Iyi Sisitemu'
                : 'Verify Live National Commerce Controls'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {language === 'rw'
                ? 'Gerageza kugurisha kuri POS, urebe inyemezabuguzi ya EBM v2.1, hanyuma ugenzure SHA-256 Hash Chain mu gice cy’Ubugenzuzi.'
                : 'Process a POS checkout, inspect the EBM v2.1 signature, and run the SHA-256 ledger integrity check in Audit & Security.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
          >
            POS
          </button>
          <button
            type="button"
            onClick={() => onNavigate('auditSecurity')}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg"
          >
            Audit & Security
          </button>
        </div>
      </section>
    </div>
  );
};
