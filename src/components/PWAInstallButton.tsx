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
  const {
    canInstallNatively,
    isIosInstallGuideAvailable,
    isMobileGuideAvailable,
    isInstalled,
    promptInstall,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (
    isInstalled ||
    (!canInstallNatively && !isIosInstallGuideAvailable && !isMobileGuideAvailable)
  ) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => {
          if (canInstallNatively) {
            void promptInstall();
          } else {
            setShowGuideModal(true);
          }
        }}
        className="px-2 sm:px-2.5 py-1 sm:py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-medium rounded-lg inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        title={t.pwa.installBtn}
      >
        <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span className="hidden sm:inline">{t.pwa.installBtn}</span>
        <span className="sm:hidden">{t.pwa.installShort}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-emerald-700 shrink-0" />
                <h2
                  id="pwa-install-guide-title"
                  className="font-display text-sm font-bold text-slate-900"
                >
                  {isIosInstallGuideAvailable ? t.pwa.iosTitle : t.pwa.mobileTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">{t.pwa.iosSubtitle}</p>
            <ol className="space-y-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <li className="flex items-center gap-2">
                {isIosInstallGuideAvailable && (
                  <Share className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                )}
                <span>
                  {isIosInstallGuideAvailable ? t.pwa.iosStep1 : t.pwa.mobileStep1}
                </span>
              </li>
              <li>{isIosInstallGuideAvailable ? t.pwa.iosStep2 : t.pwa.mobileStep2}</li>
              <li>{isIosInstallGuideAvailable ? t.pwa.iosStep3 : t.pwa.mobileStep3}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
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
