import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime } from '../domain/money';
import type { NetworkSyncState } from '../domain/offlineQueue';
import type { Language } from '../domain/types';

interface NetworkSyncIndicatorProps {
  language: Language;
  syncState: NetworkSyncState;
  businessPendingCount: number;
  onSyncNow?: () => Promise<void>;
  compactMobile?: boolean;
}

export const NetworkSyncIndicator: React.FC<NetworkSyncIndicatorProps> = ({
  language,
  syncState,
  businessPendingCount,
  onSyncNow,
  compactMobile = false,
}) => {
  const t = getTranslations(language);
  const [open, setOpen] = useState(false);
  const [manualSyncing, setManualSyncing] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const pendingCount = businessPendingCount;
  const isOffline = !syncState.online;
  const isSyncing = syncState.phase === 'syncing' || manualSyncing;
  const isError = syncState.phase === 'error' && pendingCount > 0;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const badgeTone = isOffline
    ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
    : isError
      ? 'bg-red-50 border-red-300 text-red-900 hover:bg-red-100'
      : isSyncing || pendingCount > 0
        ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
        : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100';

  const statusTextShort = isOffline
    ? t.network.offlineShort
    : isSyncing
      ? t.network.syncingShort
      : isError
        ? t.network.errorShort
        : pendingCount > 0
          ? t.network.pendingShort
          : t.network.syncedShort;

  const statusTextFull = isOffline
    ? t.network.offlineFull
    : isSyncing
      ? t.network.syncingShort
      : isError
        ? t.network.errorShort
        : pendingCount > 0
          ? t.network.pendingShort
          : t.network.syncedFull;

  const handleManualSync = async () => {
    if (!onSyncNow || isOffline || isSyncing) return;
    setManualSyncing(true);
    try {
      await onSyncNow();
    } finally {
      setManualSyncing(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        data-testid="network-sync-indicator"
        aria-label={t.network.ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`px-2 sm:px-2.5 py-1 sm:py-1.5 border rounded-lg text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-colors ${badgeTone}`}
      >
        {isOffline ? (
          <CloudOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
        ) : isSyncing ? (
          <RefreshCw className="w-3.5 h-3.5 text-amber-700 animate-spin shrink-0" />
        ) : isError ? (
          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        ) : pendingCount > 0 ? (
          <Cloud className="w-3.5 h-3.5 text-amber-700 shrink-0" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        )}

        <span className="hidden md:inline">{statusTextFull}</span>
        <span className={compactMobile ? 'hidden sm:inline md:hidden' : 'md:hidden'}>
          {statusTextShort}
        </span>

        <span
          data-testid="offline-queue-count"
          className={`ml-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums ${
            pendingCount > 0
              ? 'bg-amber-200/80 text-amber-950'
              : isOffline
                ? 'bg-amber-100 text-amber-900'
                : 'bg-white/80 text-emerald-800 border border-emerald-200/70'
          }`}
        >
          {pendingCount}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t.network.ariaLabel}
          className="fixed inset-x-4 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50 space-y-3 text-xs"
        >
          <div className="flex items-start gap-2.5 pb-2.5 border-b border-slate-100">
            {isOffline ? (
              <CloudOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <Cloud className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-slate-900">
                {isOffline ? t.network.statusOfflineTitle : t.network.statusOnlineTitle}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                {t.network.offlineHint}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600 inline-flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-slate-400" />
                {t.network.localCacheLabel}
              </span>
              <span className="font-medium text-emerald-700">
                {t.network.localCacheActive}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="text-slate-600">{t.network.queueCountLabel}</span>
              <span
                className={`font-mono font-bold px-2 py-0.5 rounded ${
                  pendingCount > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {pendingCount}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="text-slate-600">{t.network.lastSyncedLabel}</span>
              <span className="font-mono text-[11px] text-slate-700">
                {syncState.lastSyncedAt
                  ? formatKigaliDateTime(syncState.lastSyncedAt)
                  : t.network.neverSynced}
              </span>
            </div>
          </div>

          {syncState.lastSyncError && (
            <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 break-words">
              {syncState.lastSyncError}
            </div>
          )}

          {pendingCount > 0 && !isOffline && onSyncNow && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleManualSync()}
              className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? t.network.syncingNow : t.network.syncNow}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
