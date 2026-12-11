import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  KeyRound,
  Lock,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { evaluateEbmReadiness } from '../domain/ebmCredentials';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime, formatRwf } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, Sale } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';
import { EbmCertificateWizard } from './EbmCertificateWizard';

interface EbmComplianceViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  onSelectReceipt: (sale: Sale) => void;
  onRefresh: () => Promise<void>;
}

const PAGE_SIZE = 25;

export const EbmComplianceView: React.FC<EbmComplianceViewProps> = ({
  workspace,
  language,
  onSelectReceipt,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const { business, sales, user, ebmVault } = workspace;
  const canManageSettings = hasPermission(user.role, 'manage_settings');

  const isProduction = business.ebmMode === 'production_verified';
  const [wizardOpen, setWizardOpen] = useState(!isProduction && canManageSettings);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [cryptoStatus, setCryptoStatus] = useState<{
    encryptionConfigured: boolean;
    ebmSigningConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.crypto) {
          setCryptoStatus(data.crypto);
        }
      })
      .catch(() => {
        // Non-blocking health check
      });
    return () => {
      active = false;
    };
  }, []);

  const readiness = useMemo(
    () => evaluateEbmReadiness(business, cryptoStatus),
    [business, cryptoStatus]
  );

  const activeSales = useMemo(() => sales.filter((s) => s.status !== 'voided'), [sales]);

  const taxTotals = useMemo(() => {
    let exemptA = 0;
    let taxableB = 0;
    let vatB18 = 0;
    let zeroRatedC = 0;
    for (const s of activeSales) {
      exemptA += s.ebm.taxBreakdown.exemptA;
      taxableB += s.ebm.taxBreakdown.taxableB;
      vatB18 += s.ebm.taxBreakdown.vatB18;
      zeroRatedC += s.ebm.taxBreakdown.zeroRatedC;
    }
    return { exemptA, taxableB, vatB18, zeroRatedC };
  }, [activeSales]);

  const totalPages = Math.max(1, Math.ceil(sales.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSales = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sales.slice(start, start + PAGE_SIZE);
  }, [sales, safePage]);

  const handleToggleMode = async (nextMode: 'sandbox_simulation' | 'production_verified') => {
    setActionError(null);
    setActionSuccess(null);
    setSwitchingMode(true);
    try {
      await cloudApi.switchEbmMode(workspace, nextMode);
      await onRefresh();
      setActionSuccess(
        nextMode === 'production_verified'
          ? language === 'rw'
            ? 'EBM v2.1 yashyizwe mu buryo bwemewe bwa RRA Production.'
            : 'Switched to RRA EBM v2.1 Production Verified mode.'
          : language === 'rw'
            ? 'EBM yasubijwe mu buryo bw’icyitegererezo (Sandbox).'
            : 'Switched back to EBM Sandbox simulation mode.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to switch EBM mode.');
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleRevokeVault = async () => {
    setActionError(null);
    setActionSuccess(null);
    setRevoking(true);
    try {
      await cloudApi.revokeEbmCredentials(workspace);
      setConfirmRevoke(false);
      setWizardOpen(true);
      await onRefresh();
      setActionSuccess(
        language === 'rw'
          ? 'Ibyangombwa bya RRA byahagaritswe kandi sisitemu yasubijwe muri Sandbox.'
          : 'RRA SDC vault credentials revoked and business reverted to Sandbox mode.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to revoke RRA credentials.');
    } finally {
      setRevoking(false);
    }
  };

  const handleExportZReport = () => {
    downloadCsv(
      `rra-ebm-z-report-${business.tin}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Receipt #',
        'CIS Date (Kigali)',
        'Taxpayer TIN',
        'Client TIN',
        'SDC ID',
        'MRC',
        'Receipt Counter',
        'Exempt A (RWF)',
        'Taxable B Net (RWF)',
        'VAT 18% (RWF)',
        'Zero C (RWF)',
        'Total RWF',
        'EBM Signature',
        'Sync Mode',
        'Status',
      ],
      sales.map((s) => [
        s.receiptNumber,
        s.ebm.cisDateTime,
        s.ebm.taxpayerTin,
        s.ebm.customerTin ?? '',
        s.ebm.sdcId,
        s.ebm.mrc,
        s.ebm.receiptCounter,
        s.ebm.taxBreakdown.exemptA,
        s.ebm.taxBreakdown.taxableB,
        s.ebm.taxBreakdown.vatB18,
        s.ebm.taxBreakdown.zeroRatedC,
        s.total,
        s.ebm.receiptSignature,
        s.ebm.syncStatus,
        s.status,
      ])
    );
  };

  const renderReceiptSyncLabel = (syncStatus: Sale['ebm']['syncStatus']) => {
    if (syncStatus === 'verified_production') {
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
          <span>{t.ebm.statusProduction}</span>
        </span>
      );
    }
    if (syncStatus === 'queued_offline') {
      return (
        <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
          <span>{t.ebm.statusQueuedOffline}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
        <span>{t.ebm.statusSandbox}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.ebm.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.ebm.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canManageSettings && (
            <button
              type="button"
              onClick={() => setWizardOpen((v) => !v)}
              className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
              <span>{wizardOpen ? t.ebmWizard.closeWizardBtn : t.ebmWizard.openWizardBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportZReport}
            className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.ebm.zReport}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 font-medium">
          {actionSuccess}
        </div>
      )}

      {/* State-aware EBM Mode & RRA Credentials Banner */}
      {isProduction ? (
        <div className="p-4 sm:p-5 rounded-xl border border-emerald-200 bg-emerald-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-emerald-950">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-sm text-emerald-900">{t.ebm.productionTitle}</div>
              <p className="leading-relaxed text-emerald-900/90">{t.ebm.modeBannerProduction}</p>
              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-emerald-800">
                <span>SDC: {business.ebmSdcId}</span>
                <span>MRC: {business.ebmMrc}</span>
                <span>Branch: {business.ebmBranchCode || '00'}</span>
                {business.ebmCertSerial && <span>Cert: {business.ebmCertSerial}</span>}
                {business.ebmVerifiedAt && (
                  <span>Verified: {formatKigaliDateTime(business.ebmVerifiedAt)}</span>
                )}
              </div>
            </div>
          </div>
          {canManageSettings && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{t.ebm.manageCredentialsBtn}</span>
              </button>
              <button
                type="button"
                disabled={switchingMode}
                onClick={() => void handleToggleMode('sandbox_simulation')}
                className="px-3.5 py-2 rounded-lg border border-emerald-300/80 hover:bg-emerald-100/70 text-emerald-900 font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.ebm.switchToSandboxBtn}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 sm:p-5 rounded-xl border border-amber-200 bg-amber-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-amber-950">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-sm text-amber-900">{t.ebm.sandboxTitle}</div>
              <p className="leading-relaxed text-amber-900">{t.ebm.modeBanner}</p>
              {!canManageSettings && (
                <p className="text-[11px] font-medium text-amber-800">{t.ebm.ownerOnlyHint}</p>
              )}
            </div>
          </div>
          {canManageSettings && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{t.ebm.connectCredentialsBtn}</span>
              </button>
              {readiness.canActivateProduction && (
                <button
                  type="button"
                  disabled={switchingMode}
                  onClick={() => void handleToggleMode('production_verified')}
                  className="px-3.5 py-2 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t.ebm.activateProductionBtn}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner-Only Encrypted RRA SDC Vault Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
            <Lock className="w-4 h-4 text-emerald-700" />
            <span>{t.ebmWizard.vaultTitle}</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 ml-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  ebmVault?.status === 'active'
                    ? 'bg-emerald-600'
                    : ebmVault?.status === 'revoked'
                      ? 'bg-red-600'
                      : 'bg-amber-500'
                }`}
              />
              <span>
                {ebmVault?.status === 'active'
                  ? t.ebmWizard.vaultSealed
                  : ebmVault?.status === 'revoked'
                    ? t.ebmWizard.vaultRevoked
                    : t.ebmWizard.vaultUnprovisioned}
              </span>
            </span>
          </div>
          <p className="text-slate-600">{t.ebmWizard.vaultDesc}</p>
          <div className="font-mono text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
            <span>
              Mode:{' '}
              {business.ebmDeviceType === 'hardware_sdc'
                ? 'Hardware SDC'
                : business.ebmDeviceType === 'vsdc_cloud'
                  ? 'Cloud VSDC'
                  : 'VSDC Default'}
            </span>
            {business.ebmEndpointUrl && <span>Gateway: {business.ebmEndpointUrl}</span>}
            {business.ebmKeyPreview && <span>API Key: {business.ebmKeyPreview}</span>}
            {ebmVault?.certFingerprint && (
              <span>Vault Cert: {ebmVault.certFingerprint}</span>
            )}
            {ebmVault?.updatedAt && <span>Sealed: {formatKigaliDateTime(ebmVault.updatedAt)}</span>}
          </div>
        </div>

        {canManageSettings && (business.ebmCertSerial || ebmVault?.status === 'active') && (
          <div className="shrink-0">
            {!confirmRevoke ? (
              <button
                type="button"
                onClick={() => setConfirmRevoke(true)}
                className="px-3.5 py-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-700 font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.ebmWizard.revokeBtn}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg border border-red-200 bg-red-50">
                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                <span className="text-red-800 font-medium">{t.ebmWizard.revokeConfirm}</span>
                <button
                  type="button"
                  disabled={revoking}
                  onClick={() => void handleRevokeVault()}
                  className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold disabled:opacity-60"
                >
                  {t.ebmWizard.revokeConfirmYes}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(false)}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium"
                >
                  {t.ebmWizard.revokeCancel}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Dedicated 4-Step RRA SDC Certificate & API Credentials Configuration Wizard */}
      {canManageSettings && wizardOpen && (
        <EbmCertificateWizard
          workspace={workspace}
          language={language}
          variant="inline"
          cryptoStatus={cryptoStatus}
          onActivated={async () => {
            await onRefresh();
            setWizardOpen(false);
            setActionSuccess(
              language === 'rw'
                ? 'Ibyangombwa bya RRA EBM v2.1 byagenzuwe, bibikwa mu bubiko bwa AES-256-GCM kandi Production yatangijwe.'
                : 'RRA EBM v2.1 credentials verified, sealed in the AES-256-GCM owner vault, and Production activated.'
            );
          }}
        />
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.ebm.taxpayerTin}</div>
          <div className="mt-2 font-mono text-xl font-bold text-slate-900">{business.tin}</div>
          <div className="mt-2 text-xs text-slate-500 font-mono">
            SDC: {business.ebmSdcId} · MRC: {business.ebmMrc}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.ebm.taxableSales}</div>
          <div className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatRwf(taxTotals.taxableB)}
          </div>
          <div className="mt-2 text-xs text-slate-500">Tax Category B (Standard)</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.ebm.vat18Amount}</div>
          <div className="mt-2 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {formatRwf(taxTotals.vatB18)}
          </div>
          <div className="mt-2 text-xs text-slate-500">RRA Output VAT (18%)</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.ebm.exemptSales}</div>
          <div className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatRwf(taxTotals.exemptA)}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {t.ebm.zeroRatedSales}: {formatRwf(taxTotals.zeroRatedC)}
          </div>
        </div>
      </div>

      {/* Live RRA Production Readiness Checklist */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">{t.ebm.readinessTitle}</h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              isProduction ? 'text-emerald-800' : 'text-amber-800'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isProduction ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
            />
            <span>{isProduction ? t.ebm.statusProduction : t.ebm.statusSandbox}</span>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {readiness.checks.map((item) => (
            <div
              key={item.id}
              className={`rounded-lg border p-3 flex items-start gap-2.5 ${
                item.passed ? 'border-slate-200 bg-slate-50/70' : 'border-amber-200 bg-amber-50/50'
              }`}
            >
              <CheckCircle2
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  item.passed ? 'text-emerald-700' : 'text-amber-500'
                }`}
              />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">
                  {language === 'rw' ? item.labelRw : item.labelEn}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 break-words">
                  {language === 'rw' ? item.detailRw : item.detailEn}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
            <FileCheck2 className="w-4 h-4 text-emerald-700" />
            <span>{t.ebm.fiscalReceiptsTable}</span>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {sales.length} receipts
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Receipt #</th>
                <th className="py-2.5 px-4">CIS Time</th>
                <th className="py-2.5 px-4">SDC / Counter</th>
                <th className="py-2.5 px-4">Signature</th>
                <th className="py-2.5 px-4">{t.common.status}</th>
                <th className="py-2.5 px-4 text-right">VAT 18%</th>
                <th className="py-2.5 px-4 text-right">{t.common.total}</th>
                <th className="py-2.5 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pagedSales.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {s.receiptNumber}
                    {s.status === 'voided' && (
                      <span className="ml-1.5 text-red-700 font-sans">VOID</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                    {formatKigaliDateTime(s.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {s.ebm.sdcId} · #{s.ebm.receiptCounter}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                    {s.ebm.receiptSignature}
                  </td>
                  <td className="py-2.5 px-4">{renderReceiptSyncLabel(s.ebm.syncStatus)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatRwf(s.ebm.taxBreakdown.vatB18)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    {formatRwf(s.total)}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectReceipt(s)}
                      className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-medium"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>QR / EBM</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, sales.length)} {t.pagination.of} {sales.length}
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
    </div>
  );
};
