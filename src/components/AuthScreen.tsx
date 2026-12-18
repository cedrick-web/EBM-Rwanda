import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Cloud, Database, LogOut, ShieldCheck, Sparkles, Store } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import type { NetworkSyncState } from '../domain/offlineQueue';
import type { Language, TaxMode } from '../domain/types';
import { auth, googleProvider } from '../firebase';
import { cloudApi } from '../services/cloudCommerce';
import { getSyncStateSnapshot, subscribeSyncState } from '../services/offlineStorage';
import { NetworkSyncIndicator } from './NetworkSyncIndicator';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  firebaseUser: FirebaseUser | null;
  needsWorkspace: boolean;
  onWorkspaceCreated: (businessId: string) => void;
  externalError?: string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language,
  onLanguageChange,
  firebaseUser,
  needsWorkspace,
  onWorkspaceCreated,
  externalError,
}) => {
  const t = getTranslations(language);
  const [businessName, setBusinessName] = useState('');
  const [tin, setTin] = useState('');
  const [taxMode, setTaxMode] = useState<TaxMode>('inclusive');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<NetworkSyncState>(() => getSyncStateSnapshot());

  useEffect(() => {
    return subscribeSyncState(setSyncState);
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSeedKigaliWorkspace = async () => {
    setError(null);
    setLoading(true);
    try {
      const bizId = await cloudApi.seedKigaliCloudWorkspace(language);
      onWorkspaceCreated(bizId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to seed Cloud workspace');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCustomBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const bizId = await cloudApi.createCustomBusiness({
        businessName,
        tin,
        taxMode,
        preferredLanguage: language,
      });
      onWorkspaceCreated(bizId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Cloud business');
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || externalError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-1.5 sm:gap-4 sticky top-0 z-30">
        <div className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          {t.appName}
        </div>
        <div className="flex items-center gap-1 sm:gap-3 min-w-0">
          <NetworkSyncIndicator
            language={language}
            syncState={syncState}
            businessPendingCount={syncState.pendingCount}
          />
          <PWAInstallButton language={language} />
          <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onLanguageChange('rw')}
              className={`px-1.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                language === 'rw'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">RW</span>
              <span className="hidden sm:inline">Kinyarwanda</span>
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-1.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                language === 'en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="sm:hidden">EN</span>
              <span className="hidden sm:inline">English</span>
            </button>
          </div>
          {firebaseUser && (
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="px-2 sm:px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.signOut}</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 text-balance">
              {needsWorkspace
                ? language === 'rw'
                  ? 'Tangiza Ubucuruzi mu Gicu'
                  : 'Initialize Cloud Workspace'
                : t.auth.title}
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t.auth.subtitle}</p>
          </div>

          {displayError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 font-medium break-words"
            >
              {displayError}
            </div>
          )}

          {!firebaseUser || !needsWorkspace ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-emerald-700" />
                  <span>
                    {language === 'rw'
                      ? 'Umutekano w’Imyirondoro mu Gicu (Firebase Auth)'
                      : 'Cloud Identity Verification (Firebase Auth)'}
                  </span>
                </div>
                <p className="leading-relaxed">
                  {language === 'rw'
                    ? 'Injira ukoresheje konti ya Google yemejwe. Niba watumiwe nk’umukozi w’ishami, imirimo yawe ihita ifunguka mu gicu.'
                    : 'Sign in with your verified Google account. Invited team members are automatically linked to their assigned branch and RBAC role.'}
                </p>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                {loading ? t.auth.signingIn : t.auth.signIn}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">
                <div className="font-semibold">{firebaseUser.displayName || firebaseUser.email}</div>
                <div className="font-mono text-[11px] opacity-80">{firebaseUser.email}</div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  {language === 'rw'
                    ? '1. Icyitegererezo cya Kigali Prime Retail (Cloud Firestore)'
                    : '1. Launch Kigali Prime Retail Cloud Workspace'}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {language === 'rw'
                    ? 'Ishyiraho amashami 2 ya Kigali, ibicuruzwa 10 bya TVA/A-EX/C-0%, amateka y’iminsi 35 y’igurisha rya EBM v2.1, abagemura n’amabatch afite itariki yo kurangira.'
                    : 'Provisions 2 Kigali branches, 10 RRA-categorized SKUs, 35 days of EBM v2.1 receipts, supplier deliveries, and expiry batches directly into Cloud Firestore.'}
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSeedKigaliWorkspace}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {loading
                    ? t.common.loading
                    : language === 'rw'
                      ? 'Tangiza Icyitegererezo mu Gicu (Seed Cloud)'
                      : 'Seed Kigali Cloud Workspace'}
                </button>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <div className="text-xs font-semibold text-slate-900 mb-3">
                  {language === 'rw'
                    ? '2. Cyangwa Fungura Ubucuruzi Bwawe Bwite'
                    : '2. Or Create a Blank Custom Business'}
                </div>
                <form onSubmit={handleCreateCustomBusiness} className="space-y-3 text-xs">
                  <div>
                    <label htmlFor="cloud-biz-name" className="block font-medium text-slate-700 mb-1">
                      {t.auth.businessName}
                    </label>
                    <input
                      id="cloud-biz-name"
                      type="text"
                      required
                      minLength={2}
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Nyarugenge Supermarket Ltd"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cloud-tin" className="block font-medium text-slate-700 mb-1">
                        {t.auth.tinNumber}
                      </label>
                      <input
                        id="cloud-tin"
                        type="text"
                        required
                        minLength={9}
                        value={tin}
                        onChange={(e) => setTin(e.target.value)}
                        placeholder="104829310"
                        className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="cloud-tax" className="block font-medium text-slate-700 mb-1">
                        {language === 'rw' ? 'Uburyo bw’Umusoro (TVA)' : 'Tax Mode'}
                      </label>
                      <select
                        id="cloud-tax"
                        value={taxMode}
                        onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="inclusive">
                          {language === 'rw' ? 'TVA irimo mu giciro' : 'Tax Inclusive'}
                        </option>
                        <option value="exclusive">
                          {language === 'rw' ? 'TVA yiyongeraho' : 'Tax Exclusive'}
                        </option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <Store className="w-4 h-4" />
                    {t.auth.createBusiness}
                  </button>
                </form>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{t.auth.securityNote}</p>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {t.auth.sandboxTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">{t.auth.sandboxDesc}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-700" />
                <span>Cloud Firestore Enterprise</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                {language === 'rw'
                  ? 'Amakuru yose y’ibicuruzwa, imari, amashami n’inyemezabuguzi abikwa mu gicu hamwe n’amategeko ya Firestore Security Rules.'
                  : 'Multi-branch inventory balances, sales, purchases, and cash sessions persist in Cloud Firestore protected by strict schema & RBAC rules.'}
              </p>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Firebase Auth + verifyIdToken</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                {language === 'rw'
                  ? 'Kwinjira bigenzurwa na Google Firebase Auth, kandi buri gusinya kwa EBM na SHA-256 bigenzurwa na seriveri mbere yo kubikwa.'
                  : 'Google OAuth ID tokens are cryptographically verified server-side before issuing EBM signatures, AES-256-GCM sealing, or audit hashes.'}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600">
            <div>
              <div className="font-semibold text-slate-900">
                {language === 'rw' ? 'Moteri ya EBM v2.1' : 'EBM v2.1 Fiscal Engine'}
              </div>
              <p className="mt-1">
                {language === 'rw'
                  ? 'Ibara TVA 18%, A-EX & C-0%, imikono ya SDC/MRC n’ikimenyetso cya QR.'
                  : 'TVA 18%, A-EX & C-0% tax categories, SDC/MRC signatures & QR verification.'}
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {language === 'rw' ? 'Ububiko bwa AES-256-GCM' : 'AES-256-GCM Vault'}
              </div>
              <p className="mt-1">
                {language === 'rw'
                  ? 'Amakuru y’ibanga akingirwa ku rwego rwa seriveri hamwe na IV ya 96-bit.'
                  : 'Server-verified payloads encrypted at rest with 96-bit IVs and auth tags.'}
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {language === 'rw' ? 'Igitabo cya SHA-256' : 'SHA-256 Audit Chain'}
              </div>
              <p className="mt-1">
                {language === 'rw'
                  ? 'Igitabo kidahindurwa muri Cloud Firestore gihuza buri gikorwa.'
                  : 'Append-only Cloud Firestore ledger linking every sale, void, and stock change.'}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
