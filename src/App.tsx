import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Boxes,
  Building2,
  ClipboardCheck,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { EbmReceiptModal } from './components/EbmReceiptModal';
import { NetworkSyncIndicator } from './components/NetworkSyncIndicator';
import { OverviewView } from './components/OverviewView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PosView } from './components/PosView';
import { QuickJumpModal } from './components/QuickJumpModal';
import { getTranslations } from './domain/i18n';
import type { NetworkSyncState } from './domain/offlineQueue';
import { hasPermission } from './domain/security';
import type { Language, Permission, Sale } from './domain/types';
import { auth } from './firebase';
import { cloudApi, type WorkspaceBundle } from './services/cloudCommerce';
import { getSyncStateSnapshot, subscribeSyncState } from './services/offlineStorage';

// Route-level code splitting for fast initial mobile & low-connectivity startup
const AiAssistantDrawer = lazy(() =>
  import('./components/AiAssistantDrawer').then((m) => ({ default: m.AiAssistantDrawer }))
);
const AuditSecurityView = lazy(() =>
  import('./components/AuditSecurityView').then((m) => ({ default: m.AuditSecurityView }))
);
const CustomersView = lazy(() =>
  import('./components/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const EbmComplianceView = lazy(() =>
  import('./components/EbmComplianceView').then((m) => ({ default: m.EbmComplianceView }))
);
const FinanceView = lazy(() =>
  import('./components/FinanceView').then((m) => ({ default: m.FinanceView }))
);
const InventoryView = lazy(() =>
  import('./components/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const InventoryIntelligenceView = lazy(() =>
  import('./components/InventoryIntelligenceView').then((m) => ({
    default: m.InventoryIntelligenceView,
  }))
);
const ProductsView = lazy(() =>
  import('./components/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const PurchasesView = lazy(() =>
  import('./components/PurchasesView').then((m) => ({ default: m.PurchasesView }))
);
const RiskAiCenterView = lazy(() =>
  import('./components/RiskAiCenterView').then((m) => ({ default: m.RiskAiCenterView }))
);
const SalesView = lazy(() =>
  import('./components/SalesView').then((m) => ({ default: m.SalesView }))
);
const SpecAnalysisView = lazy(() =>
  import('./components/SpecAnalysisView').then((m) => ({ default: m.SpecAnalysisView }))
);
const TeamSettingsView = lazy(() =>
  import('./components/TeamSettingsView').then((m) => ({ default: m.TeamSettingsView }))
);

type NavTabId =
  | 'overview'
  | 'pos'
  | 'sales'
  | 'products'
  | 'inventory'
  | 'inventoryIntelligence'
  | 'purchases'
  | 'customers'
  | 'finance'
  | 'ebm'
  | 'riskAi'
  | 'auditSecurity'
  | 'teamSettings'
  | 'specAnalysis';

const VALID_NAV_TABS = new Set<NavTabId>([
  'overview',
  'pos',
  'sales',
  'products',
  'inventory',
  'inventoryIntelligence',
  'purchases',
  'customers',
  'finance',
  'ebm',
  'riskAi',
  'auditSecurity',
  'teamSettings',
  'specAnalysis',
]);

const LEGACY_NAV_ALIASES: Record<string, NavTabId> = {
  expenses: 'finance',
  reports: 'ebm',
  audit: 'auditSecurity',
  team: 'teamSettings',
};

function normalizeNavTab(tab: string): NavTabId {
  const mapped = LEGACY_NAV_ALIASES[tab] ?? tab;
  return VALID_NAV_TABS.has(mapped as NavTabId) ? (mapped as NavTabId) : 'overview';
}

export default function App() {
  const [language, setLanguage] = useState<Language>('rw');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [needsWorkspace, setNeedsWorkspace] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceBundle | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<NetworkSyncState>(() => getSyncStateSnapshot());

  const t = getTranslations(language);
  const navigateTo = useCallback((tab: string) => {
    setActiveTab(normalizeNavTab(tab));
  }, []);

  useEffect(() => {
    return subscribeSyncState(setSyncState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadWorkspace = useCallback(
    async (businessId: string, branchIdOverride?: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const bundle = await cloudApi.getWorkspace(businessId, branchIdOverride ?? selectedBranchId);
        setWorkspace(bundle);
        if (!selectedBranchId && bundle.branches.length > 0) {
          setSelectedBranchId(bundle.activeBranchId ?? bundle.branches[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load Cloud Firestore workspace');
      } finally {
        setLoading(false);
      }
    },
    [selectedBranchId]
  );

  const handleSyncOfflineQueue = useCallback(async () => {
    if (!workspace || !activeBusinessId) return;
    const res = await cloudApi.syncOfflineQueue(workspace);
    if (res.syncedCount > 0) {
      await loadWorkspace(activeBusinessId, selectedBranchId);
    }
  }, [workspace, activeBusinessId, selectedBranchId, loadWorkspace]);

  // Auto-flush offline POS queue as soon as connectivity returns
  useEffect(() => {
    if (!workspace || !activeBusinessId) return;
    const pendingForBiz = syncState.pendingByBusiness[activeBusinessId] ?? 0;
    if (!syncState.online || pendingForBiz <= 0) return;
    if (syncState.phase === 'pending') {
      void handleSyncOfflineQueue();
      return;
    }
    if (syncState.phase === 'error') {
      const retryTimer = window.setTimeout(() => {
        void handleSyncOfflineQueue();
      }, 2500);
      return () => window.clearTimeout(retryTimer);
    }
  }, [
    syncState.online,
    syncState.pendingByBusiness,
    syncState.phase,
    activeBusinessId,
    workspace,
    handleSyncOfflineQueue,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setError(null);
      if (!user) {
        setActiveBusinessId(null);
        setNeedsWorkspace(false);
        setWorkspace(null);
        setSelectedBranchId(null);
        setAuthReady(true);
        return;
      }

      setLoading(true);
      try {
        const boot = await cloudApi.ensureUserSession(user, language);
        setLanguage(boot.preferredLanguage);
        if (boot.status === 'ready') {
          setNeedsWorkspace(false);
          setActiveBusinessId(boot.businessId);
          setActiveTab(
            boot.role === 'cashier' ? 'pos' : boot.role === 'auditor' ? 'auditSecurity' : 'overview'
          );
        } else {
          setActiveBusinessId(null);
          setNeedsWorkspace(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Authentication initialization failed');
      } finally {
        setLoading(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (firebaseUser && activeBusinessId) {
      void loadWorkspace(activeBusinessId);
    }
  }, [firebaseUser, activeBusinessId, loadWorkspace]);

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    if (firebaseUser) {
      void cloudApi.updateUserLanguage(firebaseUser.uid, nextLang).catch(() => {
        // Non-blocking preference persistence
      });
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveBusinessId(null);
    setNeedsWorkspace(false);
    setWorkspace(null);
    setSelectedBranchId(null);
    setActiveTab('overview');
  };

  type NavGroupKey = 'commerce' | 'operations' | 'governance';
  const navItems = useMemo(() => {
    const role = workspace?.user.role ?? 'cashier';
    const items: Array<{
      id: NavTabId;
      label: string;
      icon: typeof LayoutDashboard;
      group: NavGroupKey;
      perm?: Permission;
    }> = [
      { id: 'overview', label: t.nav.overview, icon: LayoutDashboard, group: 'commerce', perm: 'view_dashboard' },
      { id: 'pos', label: t.nav.pos, icon: ShoppingCart, group: 'commerce', perm: 'pos_sell' },
      { id: 'sales', label: t.nav.sales, icon: Receipt, group: 'commerce', perm: 'view_dashboard' },
      { id: 'customers', label: t.nav.customers, icon: Users, group: 'commerce', perm: 'manage_customers' },
      { id: 'products', label: t.nav.products, icon: Package, group: 'operations', perm: 'view_dashboard' },
      { id: 'inventory', label: t.nav.inventory, icon: Boxes, group: 'operations', perm: 'view_dashboard' },
      { id: 'inventoryIntelligence', label: t.nav.inventoryIntelligence, icon: TrendingUp, group: 'operations', perm: 'view_dashboard' },
      { id: 'purchases', label: t.nav.purchases, icon: ShoppingBag, group: 'operations', perm: 'receive_purchase' },
      { id: 'finance', label: t.nav.finance, icon: Landmark, group: 'operations', perm: 'manage_cash_sessions' },
      { id: 'ebm', label: t.nav.ebm, icon: ClipboardCheck, group: 'governance', perm: 'view_ebm' },
      { id: 'riskAi', label: t.nav.riskAi, icon: ShieldAlert, group: 'governance', perm: 'use_ai_assistant' },
      { id: 'auditSecurity', label: t.nav.auditSecurity, icon: ShieldCheck, group: 'governance', perm: 'view_audit_logs' },
      { id: 'teamSettings', label: t.nav.teamSettings, icon: Settings, group: 'governance', perm: 'view_dashboard' },
      { id: 'specAnalysis', label: t.nav.specAnalysis, icon: FileText, group: 'governance' },
    ];
    return items.filter((item) => !item.perm || hasPermission(role, item.perm));
  }, [workspace?.user.role, t]);

  const navGroups = useMemo(() => {
    const order: NavGroupKey[] = ['commerce', 'operations', 'governance'];
    return order
      .map((key) => ({
        key,
        heading: t.navGroups[key],
        items: navItems.filter((item) => item.group === key),
      }))
      .filter((g) => g.items.length > 0);
  }, [navItems, t.navGroups]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        {t.common.loading}
      </div>
    );
  }

  if (!firebaseUser || needsWorkspace || !activeBusinessId) {
    return (
      <AuthScreen
        language={language}
        onLanguageChange={handleLanguageChange}
        firebaseUser={firebaseUser}
        needsWorkspace={needsWorkspace}
        externalError={error}
        onWorkspaceCreated={(bizId) => {
          setNeedsWorkspace(false);
          setActiveBusinessId(bizId);
          setActiveTab('overview');
        }}
      />
    );
  }

  const effectiveBranchId = selectedBranchId ?? workspace?.branches[0]?.id ?? '';
  const businessPendingCount = syncState.pendingByBusiness[activeBusinessId] ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-5 py-4 border-b border-slate-200">
          <div className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
            {t.appName}
          </div>
          {workspace && (
            <div className="mt-1 text-xs text-slate-500 truncate">
              {workspace.business.name} · TIN {workspace.business.tin}
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Main Navigation">
          {navGroups.map((group) => (
            <div key={group.key} className="space-y-1">
              <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.heading}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          {workspace && (
            <div>
              <div className="font-semibold text-slate-900 truncate">{workspace.user.displayName}</div>
              <div className="text-slate-500 truncate">{t.roles[workspace.user.role]}</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-base font-bold text-slate-900">{t.appName}</span>
              <button
                type="button"
                aria-label={t.common.close}
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {navGroups.map((group) => (
                <div key={group.key} className="space-y-1">
                  <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.heading}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg ${
                          active ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.signOut}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print bg-white border-b border-slate-200 px-2.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-1.5 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 sm:p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            {workspace && (
              <div className="flex items-center gap-2 text-xs min-w-0 flex-1">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                <label htmlFor="branch-select" className="sr-only">
                  {t.branchLabel}
                </label>
                <select
                  id="branch-select"
                  value={effectiveBranchId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSelectedBranchId(next);
                    void loadWorkspace(activeBusinessId, next);
                  }}
                  className="px-1.5 sm:px-2.5 py-1 sm:py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 w-full min-w-0 max-w-[110px] sm:max-w-[200px] truncate"
                >
                  {workspace.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {workspace && (
              <button
                type="button"
                onClick={() => setQuickJumpOpen(true)}
                className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title={`${t.quickJump.buttonLabel} (Ctrl+K)`}
                aria-label={t.quickJump.buttonLabel}
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="hidden md:inline">{t.quickJump.buttonLabel}</span>
                <kbd className="hidden xl:inline font-mono text-[10px] text-slate-400 pl-1">⌘K</kbd>
              </button>
            )}
            <NetworkSyncIndicator
              language={language}
              syncState={syncState}
              businessPendingCount={businessPendingCount}
              onSyncNow={handleSyncOfflineQueue}
              compactMobile
            />
            <PWAInstallButton language={language} />
            {workspace && hasPermission(workspace.user.role, 'use_ai_assistant') && (
              <button
                type="button"
                onClick={() => {
                  setAiInitialPrompt(null);
                  setAiDrawerOpen(true);
                }}
                className="px-2 sm:px-3 py-1 sm:py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0"
                title={t.riskAi.openAssistant}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.riskAi.openAssistant}</span>
                <span className="sm:hidden">AI</span>
              </button>
            )}
            <div className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => handleLanguageChange('rw')}
                className={`px-1.5 sm:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'rw' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                RW
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`px-1.5 sm:px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {error && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium break-words flex items-center justify-between gap-3"
            >
              <span>{error}</span>
              {workspace && hasPermission(workspace.user.role, 'use_ai_assistant') && (
                <button
                  type="button"
                  onClick={() => {
                    setAiInitialPrompt(
                      language === 'rw'
                        ? `Sobanura kandi ukemure iri kosa: ${error}`
                        : `Diagnose and resolve this error: ${error}`
                    );
                    setAiDrawerOpen(true);
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-800 hover:bg-red-100 font-semibold whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === 'rw' ? 'Baza AI' : 'Solve with AI'}</span>
                </button>
              )}
            </div>
          )}

          {loading && !workspace ? (
            <div className="py-16 text-center text-sm text-slate-500">{t.common.loading}</div>
          ) : !workspace ? null : (
            <Suspense
              fallback={
                <div className="py-12 text-center text-xs text-slate-500">{t.common.loading}</div>
              }
            >
              {activeTab === 'overview' && (
                <OverviewView
                  workspace={workspace}
                  language={language}
                  onNavigate={navigateTo}
                  onSelectReceipt={setActiveReceipt}
                />
              )}
              {activeTab === 'pos' && (
                <PosView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onSaleCompleted={async (sale) => {
                    setActiveReceipt(sale);
                    await loadWorkspace(activeBusinessId, effectiveBranchId);
                  }}
                  onAskAiAboutError={(errText) => {
                    setAiInitialPrompt(
                      language === 'rw'
                        ? `Sobanura kandi ukemure ikibazo cya POS: ${errText}`
                        : `Diagnose and solve this POS issue: ${errText}`
                    );
                    setAiDrawerOpen(true);
                  }}
                />
              )}
              {activeTab === 'sales' && (
                <SalesView
                  workspace={workspace}
                  language={language}
                  onSelectReceipt={setActiveReceipt}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'products' && (
                <ProductsView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onNavigate={navigateTo}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'inventoryIntelligence' && (
                <InventoryIntelligenceView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onNavigate={navigateTo}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'purchases' && (
                <PurchasesView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'customers' && (
                <CustomersView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'finance' && (
                <FinanceView
                  workspace={workspace}
                  language={language}
                  selectedBranchId={effectiveBranchId}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'ebm' && (
                <EbmComplianceView
                  workspace={workspace}
                  language={language}
                  onSelectReceipt={setActiveReceipt}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'riskAi' && (
                <RiskAiCenterView
                  workspace={workspace}
                  language={language}
                  onNavigate={navigateTo}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'auditSecurity' && (
                <AuditSecurityView workspace={workspace} language={language} />
              )}
              {activeTab === 'teamSettings' && (
                <TeamSettingsView
                  workspace={workspace}
                  language={language}
                  onRefresh={() => loadWorkspace(activeBusinessId, effectiveBranchId)}
                />
              )}
              {activeTab === 'specAnalysis' && (
                <SpecAnalysisView
                  language={language}
                  onNavigate={navigateTo}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {/* Mobile Bottom Quick Bar for fast one-handed phone operation */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around"
      >
        {hasPermission(workspace?.user.role ?? 'cashier', 'view_dashboard') && (
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium ${
              activeTab === 'overview' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span className="truncate max-w-[72px]">{t.nav.overview}</span>
          </button>
        )}
        {hasPermission(workspace?.user.role ?? 'cashier', 'pos_sell') && (
          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium ${
              activeTab === 'pos' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>POS</span>
          </button>
        )}
        {hasPermission(workspace?.user.role ?? 'cashier', 'use_ai_assistant') && (
          <button
            type="button"
            onClick={() => setActiveTab('riskAi')}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium ${
              activeTab === 'riskAi' ? 'text-emerald-700 bg-emerald-50' : 'text-slate-600'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{language === 'rw' ? 'Impanuka' : 'Risks'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium text-slate-600"
        >
          <Menu className="w-4 h-4" />
          <span>{language === 'rw' ? 'Byose' : 'Menu'}</span>
        </button>
      </nav>

      {activeReceipt && workspace && (
        <EbmReceiptModal
          sale={activeReceipt}
          business={workspace.business}
          language={language}
          saleReturns={workspace.saleReturns ?? []}
          onClose={() => setActiveReceipt(null)}
        />
      )}

      {workspace && quickJumpOpen && (
        <QuickJumpModal
          open={quickJumpOpen}
          onClose={() => setQuickJumpOpen(false)}
          workspace={workspace}
          language={language}
          navItems={navItems.map((n) => ({ id: n.id, label: n.label }))}
          onNavigate={navigateTo}
          onSelectReceipt={setActiveReceipt}
        />
      )}

      {workspace && aiDrawerOpen && (
        <Suspense fallback={null}>
          <AiAssistantDrawer
            open={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            workspace={workspace}
            language={language}
            activeView={activeTab}
            activeError={error}
            initialPrompt={aiInitialPrompt}
            onNavigate={navigateTo}
          />
        </Suspense>
      )}
    </div>
  );
}
