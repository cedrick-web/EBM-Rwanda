import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileKey2,
  KeyRound,
  Lock,
  Radio,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  evaluateEbmReadiness,
  validateRraWizardInput,
  validateRraWizardStep,
} from '../domain/ebmCredentials';
import { getTranslations } from '../domain/i18n';
import type { EbmDeviceType, Language } from '../domain/types';
import {
  cloudApi,
  type EbmVerifyPreviewResult,
  type WorkspaceBundle,
} from '../services/cloudCommerce';

interface EbmCertificateWizardProps {
  workspace: WorkspaceBundle;
  language: Language;
  variant?: 'inline' | 'modal';
  cryptoStatus?: { encryptionConfigured: boolean; ebmSigningConfigured: boolean } | null;
  onClose?: () => void;
  onActivated: () => Promise<void>;
}

async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const EbmCertificateWizard: React.FC<EbmCertificateWizardProps> = ({
  workspace,
  language,
  variant = 'inline',
  cryptoStatus,
  onClose,
  onActivated,
}) => {
  const t = getTranslations(language);
  const { business } = workspace;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [deviceType, setDeviceType] = useState<EbmDeviceType>(
    business.ebmDeviceType || 'vsdc_cloud'
  );
  const [endpointUrl, setEndpointUrl] = useState(
    business.ebmEndpointUrl || 'https://vsdc.rra.gov.rw/api/v2.1'
  );
  const [tin, setTin] = useState(business.tin || '104829310');
  const [sdcId, setSdcId] = useState(business.ebmSdcId || 'SDC001048293');
  const [mrc, setMrc] = useState(business.ebmMrc || 'MRC-RW-004821');
  const [branchCode, setBranchCode] = useState(business.ebmBranchCode || '00');
  const [receiptPrefix, setReceiptPrefix] = useState(business.receiptPrefix || 'KPR');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [certInput, setCertInput] = useState(business.ebmCertSerial || '');
  const [pemFingerprint, setPemFingerprint] = useState('');
  const [certFileName, setCertFileName] = useState('');
  const [certPassphrase, setCertPassphrase] = useState('');
  const [showSecrets, setShowSecrets] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [testingHandshake, setTestingHandshake] = useState(false);
  const [handshakeResult, setHandshakeResult] = useState<EbmVerifyPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const readiness = evaluateEbmReadiness(
    {
      ...business,
      tin,
      ebmSdcId: sdcId,
      ebmMrc: mrc,
      ebmBranchCode: branchCode,
    },
    cryptoStatus
  );

  const handleFillPreset = () => {
    setError(null);
    setHandshakeResult(null);
    const cleanSdc = (sdcId || business.ebmSdcId || 'SDC001048293').trim().toUpperCase();
    setDeviceType('vsdc_cloud');
    setEndpointUrl('https://vsdc.rra.gov.rw/api/v2.1');
    setTin(business.tin || '104829310');
    setSdcId(cleanSdc);
    setMrc(business.ebmMrc || 'MRC-RW-004821');
    setBranchCode(business.ebmBranchCode || '00');
    setReceiptPrefix(business.receiptPrefix || 'KPR');
    setApiKey(`rra_vsdc_live_${cleanSdc.toLowerCase()}_9482a1`);
    setApiSecret(`rra_sec_${cleanSdc.toLowerCase()}_aes256_v21_key`);
    setCertInput(`RRA-VSDC-2026-${cleanSdc}`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError(
        language === 'rw'
          ? 'Dosiye y’icyemezo ntigomba kurenza 1 MB.'
          : 'Certificate file must be 1 MB or smaller.'
      );
      return;
    }
    try {
      const shaHex = await computeFileSha256Hex(file);
      setPemFingerprint(shaHex);
      setCertFileName(file.name);
      if (!certInput.trim()) {
        setCertInput(`FILE-${shaHex.slice(0, 16).toUpperCase()}`);
      }
      setHandshakeResult(null);
    } catch {
      setError(
        language === 'rw'
          ? 'Ntibishobotse gusoma umukono wa SHA-256 w’iyi dosiye.'
          : 'Unable to compute SHA-256 digest for the selected certificate file.'
      );
    }
  };

  const handleNext = () => {
    setError(null);
    if (step === 1 || step === 2 || step === 3) {
      const check = validateRraWizardStep(
        step,
        {
          deviceType,
          endpointUrl,
          tin,
          sdcId,
          mrc,
          branchCode,
          receiptPrefix,
          apiKey,
          apiSecret,
          certInput,
          pemFingerprint,
          certPassphrase,
        },
        language
      );
      if (!check.valid) {
        setError(check.errors[0]);
        return;
      }
      setStep((step + 1) as 2 | 3 | 4);
    }
  };

  const buildNormalizedPayload = () => {
    const check = validateRraWizardInput(
      {
        deviceType,
        endpointUrl,
        tin,
        sdcId,
        mrc,
        branchCode,
        receiptPrefix,
        apiKey,
        apiSecret,
        certInput,
        pemFingerprint,
        certPassphrase,
      },
      language
    );
    return check;
  };

  const handleRunHandshake = async () => {
    setError(null);
    const check = buildNormalizedPayload();
    if (!check.valid) {
      setError(check.errors[0]);
      return;
    }
    setTestingHandshake(true);
    try {
      const res = await cloudApi.verifyEbmCredentialsPreview(workspace, {
        ...check.normalized,
        lang: language,
      });
      setHandshakeResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify RRA credentials.');
    } finally {
      setTestingHandshake(false);
    }
  };

  const handleSaveAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = buildNormalizedPayload();
    if (!check.valid) {
      setError(check.errors[0]);
      return;
    }
    setSubmitting(true);
    try {
      await cloudApi.configureEbmProduction(workspace, {
        ...check.normalized,
        lang: language,
      });
      await onActivated();
      if (onClose) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to seal and activate RRA vault.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepsMeta: Array<{ id: 1 | 2 | 3 | 4; label: string }> = [
    { id: 1, label: t.ebmWizard.step1Title },
    { id: 2, label: t.ebmWizard.step2Title },
    { id: 3, label: t.ebmWizard.step3Title },
    { id: 4, label: t.ebmWizard.step4Title },
  ];

  const wizardBody = (
    <div
      className={
        variant === 'modal'
          ? 'bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden my-auto'
          : 'bg-white border border-slate-200 rounded-xl overflow-hidden'
      }
    >
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
            <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="truncate">{t.ebmWizard.title}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">{t.ebmWizard.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleFillPreset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-medium whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.ebmWizard.fillDemoPreset}</span>
          </button>
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Stepper Bar */}
      <div className="px-5 py-3 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {stepsMeta.map((item) => {
            const active = step === item.id;
            const completed = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setError(null);
                  if (item.id <= step) {
                    setStep(item.id);
                  }
                }}
                disabled={item.id > step}
                className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-2 ${
                  active
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : completed
                      ? 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      : 'border-slate-200 bg-white text-slate-400 cursor-not-allowed'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    active ? 'bg-emerald-700' : completed ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSaveAndActivate} className="p-5 sm:p-6 space-y-5 text-xs">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 font-medium"
          >
            {error}
          </div>
        )}

        {/* STEP 1: Taxpayer TIN & VSDC/SDC Endpoint */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <span className="block font-semibold text-slate-800 mb-2">
                {t.ebmWizard.deviceTypeLabel}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDeviceType('vsdc_cloud');
                    if (endpointUrl.startsWith('http://localhost')) {
                      setEndpointUrl('https://vsdc.rra.gov.rw/api/v2.1');
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    deviceType === 'vsdc_cloud'
                      ? 'border-emerald-700 bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Server className="w-4 h-4 text-emerald-700" />
                    <span>{t.ebmWizard.vsdcCloudLabel}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                    {t.ebmWizard.vsdcCloudHint}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeviceType('hardware_sdc');
                    if (endpointUrl.includes('vsdc.rra.gov.rw')) {
                      setEndpointUrl('http://localhost:8080/ebm/v2.1');
                    }
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    deviceType === 'hardware_sdc'
                      ? 'border-emerald-700 bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Radio className="w-4 h-4 text-emerald-700" />
                    <span>{t.ebmWizard.hardwareSdcLabel}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                    {t.ebmWizard.hardwareSdcHint}
                  </p>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wiz-tin" className="block font-medium text-slate-700 mb-1">
                  {t.ebm.tinLabel}
                </label>
                <input
                  id="wiz-tin"
                  type="text"
                  required
                  value={tin}
                  onChange={(e) => setTin(e.target.value)}
                  placeholder="104829310"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="wiz-endpoint" className="block font-medium text-slate-700 mb-1">
                  {t.ebmWizard.endpointUrlLabel}
                </label>
                <input
                  id="wiz-endpoint"
                  type="url"
                  required
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="https://vsdc.rra.gov.rw/api/v2.1"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">{t.ebmWizard.endpointUrlHint}</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: SDC ID, MRC, Branch Code, Receipt Prefix */}
        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wiz-sdc-id" className="block font-medium text-slate-700 mb-1">
                {t.ebm.sdcIdLabel}
              </label>
              <input
                id="wiz-sdc-id"
                type="text"
                required
                value={sdcId}
                onChange={(e) => setSdcId(e.target.value)}
                placeholder="SDC001048293"
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="wiz-mrc" className="block font-medium text-slate-700 mb-1">
                {t.ebm.mrcLabel}
              </label>
              <input
                id="wiz-mrc"
                type="text"
                required
                value={mrc}
                onChange={(e) => setMrc(e.target.value)}
                placeholder="MRC-RW-004821"
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="wiz-branch" className="block font-medium text-slate-700 mb-1">
                {t.ebm.branchCodeLabel}
              </label>
              <input
                id="wiz-branch"
                type="text"
                required
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                placeholder="00"
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="wiz-prefix" className="block font-medium text-slate-700 mb-1">
                {t.ebm.receiptPrefixLabel}
              </label>
              <input
                id="wiz-prefix"
                type="text"
                required
                value={receiptPrefix}
                onChange={(e) => setReceiptPrefix(e.target.value)}
                placeholder="KPR"
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}

        {/* STEP 3: API Credentials & SDC Certificate */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t.ebmWizard.vaultTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowSecrets((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showSecrets ? 'Hide' : 'Reveal'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wiz-api-key" className="block font-medium text-slate-700 mb-1">
                  {t.ebmWizard.apiKeyLabel}
                </label>
                <input
                  id="wiz-api-key"
                  type={showSecrets ? 'text' : 'password'}
                  required
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setHandshakeResult(null);
                  }}
                  placeholder="rra_vsdc_live_..."
                  autoComplete="off"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="wiz-api-secret" className="block font-medium text-slate-700 mb-1">
                  {t.ebmWizard.apiSecretLabel}
                </label>
                <input
                  id="wiz-api-secret"
                  type={showSecrets ? 'text' : 'password'}
                  required
                  value={apiSecret}
                  onChange={(e) => {
                    setApiSecret(e.target.value);
                    setHandshakeResult(null);
                  }}
                  placeholder="rra_sec_..."
                  autoComplete="off"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wiz-cert-serial" className="block font-medium text-slate-700 mb-1">
                  {t.ebm.certSerialLabel}
                </label>
                <input
                  id="wiz-cert-serial"
                  type="text"
                  required
                  value={certInput}
                  onChange={(e) => {
                    setCertInput(e.target.value);
                    setHandshakeResult(null);
                  }}
                  placeholder="RRA-VSDC-2026-SDC001048293"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="wiz-cert-pass" className="block font-medium text-slate-700 mb-1">
                  {t.ebmWizard.certPassphraseLabel}
                </label>
                <input
                  id="wiz-cert-pass"
                  type={showSecrets ? 'text' : 'password'}
                  value={certPassphrase}
                  onChange={(e) => setCertPassphrase(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="off"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <FileKey2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{t.ebmWizard.certFileLabel}</span>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-medium cursor-pointer whitespace-nowrap self-start sm:self-auto">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{certFileName || (language === 'rw' ? 'Hitamo Dosiye' : 'Choose Certificate')}</span>
                  <input
                    type="file"
                    accept=".pem,.crt,.cer,.p12,.pfx"
                    onChange={(e) => void handleFileChange(e)}
                    className="sr-only"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">{t.ebmWizard.certFileHint}</p>
              {pemFingerprint && (
                <div className="font-mono text-[11px] text-emerald-800 break-all pt-1">
                  {t.ebmWizard.certFingerprintLabel}: {pemFingerprint}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: Readiness Check, Live Handshake Test & Activate */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{t.ebm.readinessTitle}</span>
                <span className="font-mono text-[11px] text-slate-600">
                  TIN {tin} · SDC {sdcId} · MRC {mrc}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {readiness.checks.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-2 rounded-lg bg-white border border-slate-200 p-2.5"
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        item.passed ? 'text-emerald-700' : 'text-amber-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">
                        {language === 'rw' ? item.labelRw : item.labelEn}
                      </div>
                      <div className="text-[11px] text-slate-600 break-words">
                        {language === 'rw' ? item.detailRw : item.detailEn}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
              <div className="space-y-1">
                <div className="font-semibold text-slate-900">
                  {t.ebmWizard.runHandshakeBtn}
                </div>
                <div className="text-[11px] font-mono text-slate-500 break-all">
                  {endpointUrl} ({deviceType === 'vsdc_cloud' ? 'Cloud VSDC' : 'Hardware SDC'})
                </div>
              </div>
              <button
                type="button"
                disabled={testingHandshake}
                onClick={() => void handleRunHandshake()}
                className="px-3.5 py-2 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {testingHandshake ? t.ebmWizard.runningHandshake : t.ebmWizard.runHandshakeBtn}
                </span>
              </button>
            </div>

            {handshakeResult && (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{t.ebmWizard.handshakeSuccess}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] text-emerald-900 pt-1">
                  <div>Cert Serial: {handshakeResult.certSerial}</div>
                  <div>Key Preview: {handshakeResult.apiKeyMasked}</div>
                  {handshakeResult.sampleSignature && (
                    <div className="sm:col-span-2">
                      {t.ebmWizard.sampleSigLabel}: {handshakeResult.sampleSignature}
                    </div>
                  )}
                  {handshakeResult.sampleQrPayload && (
                    <div className="sm:col-span-2 break-all">
                      {t.ebmWizard.sampleQrLabel}: {handshakeResult.sampleQrPayload}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((step - 1) as 1 | 2 | 3);
                }}
                className="px-3.5 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t.ebmWizard.prevStep}</span>
              </button>
            ) : (
              variant === 'modal' &&
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  {t.common.cancel}
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5"
              >
                <span>{t.ebmWizard.nextStep}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-lg inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {submitting ? t.ebmWizard.savingVaultBtn : t.ebmWizard.saveAndActivateBtn}
                </span>
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );

  if (variant === 'modal') {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={t.ebmWizard.title}
      >
        {wizardBody}
      </div>
    );
  }

  return wizardBody;
};
