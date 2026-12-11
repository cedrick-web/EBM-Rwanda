import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import type { Language } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  language: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language }) => {
  const t = getTranslations(language);
  const { canInstallNatively, isIosInstallGuideAvailable, isInstalled, promptInstall } =
    usePWAInstall();
  const [showIosModal, setShowIosModal] = useState(false);

  if (isInstalled || (!canInstallNatively && !isIosInstallGuideAvailable)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstallNatively) {
            void promptInstall();
          } else {
            setShowIosModal(true);
          }
        }}
        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        title={t.pwa.installBtn}
      >
        <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span className="hidden sm:inline">{t.pwa.installBtn}</span>
        <span className="sm:hidden">{t.pwa.installShort}</span>
      </button>

      {showIosModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-ios-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-700 shrink-0" />
                <h2 id="pwa-ios-title" className="font-display text-sm font-bold text-slate-900">
                  {t.pwa.iosTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={() => setShowIosModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{t.pwa.iosSubtitle}</p>
            <ol className="space-y-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <li className="flex items-center gap-2">
                <Share className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{t.pwa.iosStep1}</span>
              </li>
              <li>{t.pwa.iosStep2}</li>
              <li>{t.pwa.iosStep3}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg"
            >
              {t.pwa.gotIt}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
