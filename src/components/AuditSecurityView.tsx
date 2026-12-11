import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { formatKigaliDateTime } from '../domain/money';
import { ROLE_PERMISSIONS, hasPermission } from '../domain/security';
import type {
  AuditLogEntry,
  AuditVerificationResult,
  Language,
  MembershipRole,
  Permission,
} from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { downloadCsv } from '../utils/csv';

interface AuditSecurityViewProps {
  workspace: WorkspaceBundle;
  language: Language;
}

const PAGE_SIZE = 25;

export const AuditSecurityView: React.FC<AuditSecurityViewProps> = ({ workspace, language }) => {
  const t = getTranslations(language);
  const canViewAudit = hasPermission(workspace.user.role, 'view_audit_logs');
  const canVerify = hasPermission(workspace.user.role, 'verify_security');

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [verification, setVerification] = useState<AuditVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [actionFilter]);

  const loadAudit = useCallback(async () => {
    if (!canViewAudit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await cloudApi.getAuditLogs(workspace.business.id);
      setLogs(res.logs);
      setVerification(res.verification);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Cloud audit logs');
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, workspace.business.id]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const handleVerifyNow = async () => {
    if (!canVerify) return;
    setVerifying(true);
    try {
      const verificationResult = await cloudApi.verifyAuditChain(logs);
      setVerification(verificationResult);
    } finally {
      setVerifying(false);
    }
  };

  const uniqueActions = useMemo(() => {
    const set = new Set(logs.map((l) => l.action));
    return ['ALL', ...Array.from(set)];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (actionFilter === 'ALL') return logs;
    return logs.filter((l) => l.action === actionFilter);
  }, [logs, actionFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedLogs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLogs.slice(start, start + PAGE_SIZE);
  }, [filteredLogs, safePage]);

  const handleExportAudit = () => {
    downloadCsv(
      `sms-rwanda-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Sequence',
        'Timestamp (Kigali)',
        'Actor',
        'Role',
        'Action',
        'Severity',
        'Entity',
        'Summary',
        'AES-256-GCM Cipher Preview',
        'Previous Hash',
        'Entry Hash',
      ],
      filteredLogs.map((l) => [
        l.sequence,
        formatKigaliDateTime(l.createdAt),
        l.actorName,
        l.actorRole,
        l.action,
        l.severity,
        `${l.entityType}:${l.entityId}`,
        l.summary,
        l.metadataCipherPreview,
        l.previousHash,
        l.entryHash,
      ])
    );
  };

  if (!canViewAudit) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h1 className="font-display text-lg font-bold text-slate-900">{t.audit.title}</h1>
        <p className="text-sm text-slate-600">{t.common.accessDenied}</p>
      </div>
    );
  }

  const allRoles: MembershipRole[] = [
    'owner',
    'manager',
    'accountant',
    'cashier',
    'stock_manager',
    'auditor',
  ];
  const keyPermissions: Permission[] = [
    'pos_sell',
    'void_sale',
    'manage_products',
    'adjust_stock',
    'receive_purchase',
    'view_financial_reports',
    'view_audit_logs',
    'manage_team',
    'manage_settings',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{t.audit.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.audit.subtitle}</p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {canVerify && (
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerifyNow}
              className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {verifying ? t.audit.verifying : t.audit.verifyChain}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportAudit}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.audit.exportAuditJson}
          </button>
        </div>
      </div>

      {/* Verification Banner */}
      {verification && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            verification.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {verification.valid ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-semibold">
                {verification.valid ? t.audit.chainValid : t.audit.chainBroken}
              </div>
              <div className="mt-0.5 font-mono text-[11px] opacity-80">
                {t.audit.totalEntries}: {verification.verifiedCount}/{verification.totalEntries} · {language === 'rw' ? 'Byagenzuwe' : 'Checked'}: {formatKigaliDateTime(verification.checkedAt)}
              </div>
            </div>
          </div>
          <span className="font-mono text-[11px] font-semibold whitespace-nowrap">
            {verification.valid ? 'INTEGRITY_OK' : `BROKEN_SEQ_${verification.brokenSequence}`}
          </span>
        </div>
      )}

      {/* Cryptographic Protocols Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Lock className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Ubwirinzi bwa AES-256-GCM ku Makuru'
                : 'AES-256-GCM Field Encryption'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            {language === 'rw'
              ? 'Amakuru y’imisoro, TIN z’abakiriya n’ibimenyetso byo kwishyura bibikwa bifunze hakoreshejwe IV ya 96-bit n’umukono w’ubwirinzi wa 128-bit.'
              : 'Sensitive fiscal metadata, customer TINs, and payment references are sealed at rest with 96-bit random IVs and 128-bit authentication tags.'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <KeyRound className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Firebase Auth & Cloud Rules ku Binjira'
                : 'Firebase Auth + Firestore Rules'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            {language === 'rw'
              ? 'Imyirondoro yose igenzurwa na Google Firebase Auth, buri saba rinyura kuri verifyIdToken, kandi amategeko ya Cloud Firestore arinda imibare n’amategeko ya RBAC.'
              : 'User identities verify via Google Firebase Auth, server crypto routes enforce verifyIdToken, and Cloud Firestore Security Rules lock down RBAC and schema.'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Umurongo wa SHA-256 Udahinduka'
                : 'SHA-256 Hash-Chained Ledger'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            {language === 'rw'
              ? 'Buri gikorwa cyose gihuzwa na hash y’igikorwa cyabanje, bigaha ubucuruzi bw’igihugu umucyo wuzuye no gutahura ihindurwa iryo ari ryo ryose.'
              : 'Every audit event links cryptographically to its predecessor hash, guaranteeing national commerce transparency and tamper detection.'}
          </p>
        </div>
      </div>

      {/* Audit Log Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Igitabo cy’Ubugenzuzi Kidahinduka' : 'Immutable Audit Trail'}
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="audit-filter" className="text-slate-600 font-medium">
              {t.audit.filterByAction}:
            </label>
            <select
              id="audit-filter"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
            >
              {uniqueActions.map((act) => (
                <option key={act} value={act}>
                  {act === 'ALL' ? t.audit.allActions : act}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <div className="p-4 text-xs text-red-700">{error}</div>}
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">{t.common.loading}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-4">{t.common.date}</th>
                  <th className="py-2.5 px-4">{t.common.actor}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Igikorwa' : 'Action'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Incamake' : 'Summary'}</th>
                  <th className="py-2.5 px-4">{t.audit.cipherPreview}</th>
                  <th className="py-2.5 px-4">{t.audit.entryHash}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pagedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                      {log.sequence}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {formatKigaliDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-[11px] text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono">
                      <span
                        className={`font-semibold ${
                          log.severity === 'critical'
                            ? 'text-red-700'
                            : log.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-xs">{log.summary}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-[170px] truncate">
                      {log.metadataCipherPreview}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                      <div>{log.entryHash.slice(0, 14)}...</div>
                      <div className="text-slate-400">prev: {log.previousHash.slice(0, 10)}...</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  {t.pagination.showing} {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filteredLogs.length)} {t.pagination.of}{' '}
                  {filteredLogs.length}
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
          </div>
        )}
      </section>

      {/* RBAC Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">{t.audit.rbacMatrix}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Permission</th>
                {allRoles.map((r) => (
                  <th key={r} className="py-2.5 px-3 text-center capitalize">
                    {r.replace('_', ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {keyPermissions.map((perm) => (
                <tr key={perm} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-mono text-slate-800">{perm}</td>
                  {allRoles.map((r) => {
                    const allowed = ROLE_PERMISSIONS[r].includes(perm);
                    return (
                      <td key={r} className="py-2 px-3 text-center font-mono">
                        <span className={allowed ? 'text-emerald-700 font-bold' : 'text-slate-300'}>
                          {allowed ? 'YES' : '—'}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
