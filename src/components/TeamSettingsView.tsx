import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Shield, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { getTranslations } from '../domain/i18n';
import { LOCAL_LEVY_PRESETS, clampLocalLevyRate } from '../domain/money';
import { hasPermission } from '../domain/security';
import type { Language, MembershipRole, TaxMode } from '../domain/types';
import { cloudApi, type WorkspaceBundle } from '../services/cloudCommerce';
import { EbmCredentialSetupModal } from './EbmCredentialSetupModal';

interface TeamSettingsViewProps {
  workspace: WorkspaceBundle;
  language: Language;
  onRefresh: () => Promise<void>;
}

export const TeamSettingsView: React.FC<TeamSettingsViewProps> = ({
  workspace,
  language,
  onRefresh,
}) => {
  const t = getTranslations(language);
  const canManageTeam = hasPermission(workspace.user.role, 'manage_team');
  const canManageSettings = hasPermission(workspace.user.role, 'manage_settings');

  const [bizForm, setBizForm] = useState({
    name: workspace.business.name,
    tin: workspace.business.tin,
    phone: workspace.business.phone,
    address: workspace.business.address,
    taxMode: workspace.business.taxMode,
    localLevyRate: clampLocalLevyRate(workspace.business.localLevyRate),
    receiptFooter: workspace.business.receiptFooter,
    allowNegativeStock: workspace.business.allowNegativeStock,
  });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [ebmModalOpen, setEbmModalOpen] = useState(false);
  const [memberModal, setMemberModal] = useState(false);
  const [memberForm, setMemberForm] = useState({
    displayName: '',
    email: '',
    phone: '',
    role: 'cashier' as MembershipRole,
    branchId: workspace.branches[0]?.id ?? '',
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBizForm({
      name: workspace.business.name,
      tin: workspace.business.tin,
      phone: workspace.business.phone,
      address: workspace.business.address,
      taxMode: workspace.business.taxMode,
      localLevyRate: clampLocalLevyRate(workspace.business.localLevyRate),
      receiptFooter: workspace.business.receiptFooter,
      allowNegativeStock: workspace.business.allowNegativeStock,
    });
  }, [workspace.business]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await cloudApi.updateSettings(workspace, bizForm);
    setSavedMsg(language === 'rw' ? 'Igenamiterere ryabitswe mu gicu.' : 'Settings saved to Cloud Firestore and audited.');
    await onRefresh();
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await cloudApi.inviteTeamMember(workspace, {
        displayName: memberForm.displayName,
        email: memberForm.email,
        phone: memberForm.phone,
        role: memberForm.role,
        branchId: memberForm.branchId || null,
      });
      setMemberModal(false);
      setMemberForm({
        displayName: '',
        email: '',
        phone: '',
        role: 'cashier',
        branchId: workspace.branches[0]?.id ?? '',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to invite member');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-slate-900">{t.nav.teamSettings}</h1>
        {canManageTeam && (
          <button
            type="button"
            onClick={() => setMemberModal(true)}
            className="px-3.5 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {language === 'rw' ? 'Tumira Umukozi (Google)' : 'Invite Staff Member'}
          </button>
        )}
      </div>

      {/* Team Members */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-700" />
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {language === 'rw' ? 'Abakozi n’Uburenganzira' : 'Team Members & Branch Scope'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">{language === 'rw' ? 'Amazina' : 'Name'}</th>
                <th className="py-2.5 px-4">Google Email</th>
                <th className="py-2.5 px-4">{language === 'rw' ? 'Urwego' : 'Role'}</th>
                <th className="py-2.5 px-4">{t.common.branch}</th>
                <th className="py-2.5 px-4">{t.common.status}</th>
                <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {workspace.team.map((m) => {
                const brName = m.branchId
                  ? workspace.branches.find((b) => b.id === m.branchId)?.name ?? m.branchId
                  : t.allBranches;
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{m.displayName}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{m.email}</td>
                    <td className="py-2.5 px-4 text-slate-800">{t.roles[m.role]}</td>
                    <td className="py-2.5 px-4 text-slate-600">{brName}</td>
                    <td className="py-2.5 px-4">
                      <span className={m.status === 'active' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                        {m.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {canManageTeam && m.id !== workspace.user.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await cloudApi.toggleMemberStatus(workspace, m.id);
                            await onRefresh();
                          }}
                          className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 font-medium"
                        >
                          {m.status === 'active' ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          <span>{m.status === 'active' ? 'Suspend' : 'Activate'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Business Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">
          {language === 'rw' ? 'Igenamiterere ry’Ubucuruzi n’Imisoro' : 'Business & Tax Compliance Settings'}
        </h2>
        {savedMsg && (
          <div className="mb-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label htmlFor="set-name" className="block font-medium text-slate-700 mb-1">Business Name</label>
            <input
              id="set-name"
              disabled={!canManageSettings}
              value={bizForm.name}
              onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label htmlFor="set-tin" className="block font-medium text-slate-700 mb-1">RRA TIN</label>
            <input
              id="set-tin"
              disabled={!canManageSettings}
              value={bizForm.tin}
              onChange={(e) => setBizForm({ ...bizForm, tin: e.target.value })}
              className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label htmlFor="set-tax" className="block font-medium text-slate-700 mb-1">VAT Calculation Mode</label>
            <select
              id="set-tax"
              disabled={!canManageSettings}
              value={bizForm.taxMode}
              onChange={(e) => setBizForm({ ...bizForm, taxMode: e.target.value as TaxMode })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
            >
              <option value="inclusive">Tax Inclusive (Standard Retail Rwanda)</option>
              <option value="exclusive">Tax Exclusive (B2B Wholesale)</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-levy" className="block font-medium text-slate-700 mb-1">
              {t.posTax.localLevySelector}
            </label>
            <select
              id="set-levy"
              disabled={!canManageSettings}
              value={bizForm.localLevyRate}
              onChange={(e) => setBizForm({ ...bizForm, localLevyRate: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
            >
              {LOCAL_LEVY_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.rate}>
                  {language === 'rw' ? preset.labelRw : preset.labelEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="set-phone" className="block font-medium text-slate-700 mb-1">Phone</label>
            <input
              id="set-phone"
              disabled={!canManageSettings}
              value={bizForm.phone}
              onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
              className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-footer" className="block font-medium text-slate-700 mb-1">EBM Receipt Footer</label>
            <input
              id="set-footer"
              disabled={!canManageSettings}
              value={bizForm.receiptFooter}
              onChange={(e) => setBizForm({ ...bizForm, receiptFooter: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="set-neg"
              type="checkbox"
              disabled={!canManageSettings}
              checked={bizForm.allowNegativeStock}
              onChange={(e) => setBizForm({ ...bizForm, allowNegativeStock: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700"
            />
            <label htmlFor="set-neg" className="font-medium text-slate-700">
              {language === 'rw'
                ? 'Emerera kugurisha iyo ububiko bwabaye zero (Ntibikunze gusabwa)'
                : 'Allow negative stock sales (Not recommended)'}
            </label>
          </div>
          {canManageSettings && (
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-medium rounded-lg"
              >
                {t.common.save}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* RRA EBM v2.1 & SDC Certificate Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
            <ShieldCheck
              className={`w-4 h-4 ${
                workspace.business.ebmMode === 'production_verified'
                  ? 'text-emerald-700'
                  : 'text-amber-600'
              }`}
            />
            <span>
              {workspace.business.ebmMode === 'production_verified'
                ? t.ebm.productionTitle
                : t.ebm.sandboxTitle}
            </span>
          </div>
          <div className="font-mono text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
            <span>TIN: {workspace.business.tin}</span>
            <span>SDC: {workspace.business.ebmSdcId}</span>
            <span>MRC: {workspace.business.ebmMrc}</span>
            <span>Branch: {workspace.business.ebmBranchCode || '00'}</span>
            {workspace.business.ebmDeviceType && (
              <span>
                Mode: {workspace.business.ebmDeviceType === 'hardware_sdc' ? 'Hardware SDC' : 'Cloud VSDC'}
              </span>
            )}
            {workspace.business.ebmKeyPreview && <span>Key: {workspace.business.ebmKeyPreview}</span>}
            <span>
              Cert:{' '}
              {workspace.business.ebmCertSerial
                ? workspace.business.ebmCertSerial
                : language === 'rw'
                  ? 'Ntikarabikwa'
                  : 'Not provisioned'}
            </span>
          </div>
        </div>
        {canManageSettings && (
          <button
            type="button"
            onClick={() => setEbmModalOpen(true)}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-medium rounded-lg inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {workspace.business.ebmMode === 'production_verified'
                ? t.ebm.manageCredentialsBtn
                : t.ebm.connectCredentialsBtn}
            </span>
          </button>
        )}
      </section>

      {ebmModalOpen && (
        <EbmCredentialSetupModal
          workspace={workspace}
          language={language}
          onClose={() => setEbmModalOpen(false)}
          onActivated={async () => {
            await onRefresh();
            setSavedMsg(
              language === 'rw'
                ? 'Ibyangombwa bya RRA EBM v2.1 byagenzuwe kandi uburyo bwa Production bwatangijwe.'
                : 'RRA EBM v2.1 credentials verified and Production mode activated.'
            );
          }}
        />
      )}

      {memberModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddMember} className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-900">
              {language === 'rw' ? 'Tumira Umukozi ukoresheje Google' : 'Invite Staff Account via Google'}
            </h2>
            <p className="text-slate-600">
              {language === 'rw'
                ? 'Umukozi natangira kwinjira akoresheje iyi imeyili ya Google, azahita ahabwa urwego rwe.'
                : 'When this staff member signs in with Google using this email, they automatically join with their assigned role.'}
            </p>
            {error && <div className="p-2.5 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>}
            <div>
              <label htmlFor="mem-name" className="block font-medium text-slate-700 mb-1">Full Name</label>
              <input id="mem-name" required minLength={2} value={memberForm.displayName} onChange={(e) => setMemberForm({ ...memberForm, displayName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="mem-email" className="block font-medium text-slate-700 mb-1">Google Email</label>
              <input id="mem-email" type="email" required value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mem-role" className="block font-medium text-slate-700 mb-1">Role</label>
                <select id="mem-role" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as MembershipRole })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {(['cashier', 'stock_manager', 'accountant', 'manager', 'auditor'] as MembershipRole[]).map((r) => (
                    <option key={r} value={r}>{t.roles[r]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mem-branch" className="block font-medium text-slate-700 mb-1">Branch</label>
                <select id="mem-branch" value={memberForm.branchId} onChange={(e) => setMemberForm({ ...memberForm, branchId: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">{t.allBranches}</option>
                  {workspace.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="mem-phone" className="block font-medium text-slate-700 mb-1">Phone (Optional)</label>
              <input id="mem-phone" value={memberForm.phone} onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })} className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMemberModal(false)} className="px-4 py-2 font-medium border border-slate-300 rounded-lg">{t.common.cancel}</button>
              <button type="submit" className="px-4 py-2 font-medium bg-emerald-700 text-white rounded-lg">{t.common.save}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
