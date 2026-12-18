import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, FilePlus2, Truck } from 'lucide-react';
import type {
  InventoryIntelligenceReport,
  PurchaseRecommendationItem,
  WarehouseTransferRecommendation,
} from '../../domain/inventoryIntelligence';
import { formatKigaliDateTime, formatRwf } from '../../domain/money';
import type { Branch, Language, Supplier } from '../../domain/types';

interface OptimizationAndPurchasingPanelProps {
  report: InventoryIntelligenceReport;
  language: Language;
  branches: Branch[];
  suppliers: Supplier[];
  selectedBranchId: string;
  budgetCapRwf: number | null;
  onBudgetCapChange: (nextBudget: number | null) => void;
  canApproveTransfers: boolean;
  canCreateDraftPo: boolean;
  onApproveTransfer: (rec: WarehouseTransferRecommendation) => Promise<void>;
  onCreateDraftPo: (payload: {
    branchId: string;
    supplierId: string;
    items: Array<{ productId: string; quantity: number; unitCost: number }>;
  }) => Promise<void>;
  onNavigateToPurchases: () => void;
}

export const OptimizationAndPurchasingPanel: React.FC<OptimizationAndPurchasingPanelProps> = ({
  report,
  language,
  branches,
  suppliers,
  selectedBranchId,
  budgetCapRwf,
  onBudgetCapChange,
  canApproveTransfers,
  canCreateDraftPo,
  onApproveTransfer,
  onCreateDraftPo,
  onNavigateToPurchases,
}) => {
  const [confirmTransfer, setConfirmTransfer] =
    useState<WarehouseTransferRecommendation | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);

  // Editable draft PO selection/quantities keyed by productId
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [supplierOverrides, setSupplierOverrides] = useState<Record<string, string>>({});
  const [selectedPoSkus, setSelectedPoSkus] = useState<Record<string, boolean>>({});
  const [poTargetBranchId, setPoTargetBranchId] = useState(
    selectedBranchId || branches[0]?.id || ''
  );
  const [poBusy, setPoBusy] = useState(false);
  const [poSuccessNotice, setPoSuccessNotice] = useState<string | null>(null);

  const selectedItemsForPo = useMemo(() => {
    return report.purchaseRecommendations
      .map((rec) => {
        const checked = selectedPoSkus[rec.productId] ?? rec.includedInBudget;
        const qty = Math.max(1, qtyOverrides[rec.productId] ?? rec.recommendedQty);
        const supId = supplierOverrides[rec.productId] ?? rec.supplierId ?? suppliers[0]?.id ?? '';
        return { rec, checked, qty, supId };
      })
      .filter((entry) => entry.checked && entry.qty > 0 && entry.supId);
  }, [report.purchaseRecommendations, selectedPoSkus, qtyOverrides, supplierOverrides, suppliers]);

  const handleConfirmTransfer = async () => {
    if (!confirmTransfer) return;
    setTransferBusy(true);
    try {
      await onApproveTransfer(confirmTransfer);
      setConfirmTransfer(null);
    } finally {
      setTransferBusy(false);
    }
  };

  const handleGenerateDraftPos = async () => {
    if (selectedItemsForPo.length === 0) return;
    setPoBusy(true);
    setPoSuccessNotice(null);
    try {
      // Group selected lines by supplier so each supplier receives its own human-review Draft PO
      const bySupplier = new Map<
        string,
        Array<{ productId: string; quantity: number; unitCost: number }>
      >();
      for (const entry of selectedItemsForPo) {
        const list = bySupplier.get(entry.supId) ?? [];
        list.push({
          productId: entry.rec.productId,
          quantity: entry.qty,
          unitCost: entry.rec.estimatedUnitCostRwf,
        });
        bySupplier.set(entry.supId, list);
      }

      const targetBranch = poTargetBranchId || selectedBranchId || branches[0]?.id || '';
      for (const [supId, items] of bySupplier.entries()) {
        await onCreateDraftPo({
          branchId: targetBranch,
          supplierId: supId,
          items,
        });
      }
      setPoSuccessNotice(
        language === 'rw'
          ? `Inyandiko y’agateganyo (Draft PO ${bySupplier.size}) yakozwe. Jya muri "Ibyaguzwe n’Abagemura" kugira ngo uyisuzume kandi uyemeze.`
          : `Created ${bySupplier.size} Draft PO(s) for human review. Open Purchases & Suppliers to verify and post receipt.`
      );
    } finally {
      setPoBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature 8: Multi-Warehouse Optimization */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Kwimura Ububiko hagati y’Amashami (Multi-Warehouse Optimization)'
                : 'Intelligent Multi-Warehouse Rebalancing'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'rw'
              ? 'Guhuza amashami afite ububiko bwinshi n’ayakeneye kugura kugira ngo ugabanye ikiguzi.'
              : 'Matches branch surpluses against deficits across your network when internal transfer saves more than ordering new stock.'}
          </p>
        </div>

        {report.warehouseTransfers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {branches.length < 2
              ? language === 'rw'
                ? 'Ongeramo nibura amashami 2 kugira ngo ubone inama zo kwimura ububiko.'
                : 'Add at least 2 active branches/warehouses to receive inter-branch transfer recommendations.'
              : language === 'rw'
                ? 'Ububiko buhagaze neza hagati y’amashami ubu.'
                : 'Branch stock distribution is currently balanced with no profitable transfers.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Kuva → Kujya' : 'Route'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ingano' : 'Transfer Qty'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ikiguzi' : 'Transfer Cost'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Inyungu (Savings)' : 'Net Savings'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Kwemeza' : 'Approval'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.warehouseTransfers.map((rec) => (
                  <tr key={rec.key} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">
                        {language === 'rw' ? rec.productName : rec.productNameEn}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {language === 'rw' ? rec.reasonRw : rec.reasonEn}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-700">
                      <span className="font-medium">{rec.fromBranchName}</span> ({rec.fromBranchStock}) →{' '}
                      <span className="font-medium">{rec.toBranchName}</span> ({rec.toBranchStock})
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {rec.recommendedQty}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatRwf(rec.estimatedTransferCostRwf)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {formatRwf(rec.netSavingsRwf)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {canApproveTransfers && (
                        <button
                          type="button"
                          onClick={() => setConfirmTransfer(rec)}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg whitespace-nowrap"
                        >
                          {language === 'rw' ? 'Suzuma & Wimure' : 'Review & Transfer'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {report.existingTransfers.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              {language === 'rw'
                ? 'Iyimurwa ry’Ububiko Ryemejwe Vuba'
                : 'Recent Approved Inter-Branch Transfers'}
            </h3>
            <ul className="divide-y divide-slate-200/70 text-xs">
              {report.existingTransfers.slice(0, 5).map((tr) => (
                <li key={tr.id} className="py-1.5 flex items-center justify-between gap-2 text-slate-600">
                  <span>
                    <strong className="text-slate-900">{tr.productName}</strong> · {tr.quantity} units ·{' '}
                    {tr.approvedByName}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {tr.completedAtIso ? formatKigaliDateTime(tr.completedAtIso) : '—'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Feature 9: Supplier Intelligence */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-emerald-700" />
            <span>
              {language === 'rw'
                ? 'Isesengura ry’Abagemura (Supplier Intelligence)'
                : 'Supplier Intelligence & Reliability Scorecard'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {language === 'rw'
              ? 'Ugereranya iminsi yo kugeza ibicuruzwa, ukwizerwa, ubuziranenge n’ibiciro by’abagemura.'
              : 'Evaluates delivery lead time, purchase fulfillment rate, quality rating, and spend history.'}
          </p>
        </div>
        {report.supplierIntelligence.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {language === 'rw'
              ? 'Nta mugemura urandikwa mu bucuruzi bwawe.'
              : 'No registered suppliers found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Ugemura' : 'Supplier'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Amanota' : 'Score'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Iminsi' : 'Lead Time'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Kubahiriza' : 'Fulfillment'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ubuziranenge' : 'Quality'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Byaguzwe' : 'Total Spend'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Inama' : 'Assessment'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.supplierIntelligence.map((s) => (
                  <tr key={s.supplierId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{s.supplierName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        TIN {s.tin || '—'} · {s.receivedOrders}/{s.totalOrders} POs
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {s.overallScore}/100
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {s.avgLeadTimeDays}d
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {s.fulfillmentRatePct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {s.qualityRating.toFixed(1)}/5
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatRwf(s.totalSpendRwf)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                      {language === 'rw' ? s.recommendationRw : s.recommendationEn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Feature 10: Predictive Purchasing Optimization */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-emerald-700" />
              <span>
                {language === 'rw'
                  ? 'Igenamigambi ry’Ibyo Kurangura (Predictive Purchasing)'
                  : 'Predictive Purchasing Optimization (Human-Approved Draft PO)'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {language === 'rw'
                ? 'AI ikora inyandiko y’agateganyo (Draft PO) gusa — ntabwo igura cyangwa ngo yongere ububiko utabyemeje.'
                : 'Generates prioritized Draft Purchase Orders respecting MOQs, lead times, and optional budget caps. Never orders or changes stock without your review.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="po-budget-cap" className="text-slate-600 font-medium whitespace-nowrap">
              {language === 'rw' ? 'Ingengo (RWF):' : 'Budget Cap (RWF):'}
            </label>
            <input
              id="po-budget-cap"
              type="number"
              min={0}
              step={5000}
              value={budgetCapRwf ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                onBudgetCapChange(raw === '' ? null : Math.max(0, Number(raw)));
              }}
              placeholder={language === 'rw' ? 'Nta mupaka' : 'No limit'}
              className="w-32 px-2.5 py-1.5 font-mono border border-slate-300 rounded-lg bg-white"
            />
            {branches.length > 0 && (
              <select
                aria-label={language === 'rw' ? 'Ishami ryakira' : 'Receiving Branch'}
                value={poTargetBranchId}
                onChange={(e) => setPoTargetBranchId(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            {canCreateDraftPo && (
              <button
                type="button"
                disabled={poBusy || selectedItemsForPo.length === 0}
                onClick={() => void handleGenerateDraftPos()}
                className="px-3.5 py-1.5 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                {poBusy
                  ? language === 'rw'
                    ? 'Birimo gukorwa...'
                    : 'Creating Draft PO...'
                  : language === 'rw'
                    ? `Kora Draft PO (${selectedItemsForPo.length})`
                    : `Create Draft PO (${selectedItemsForPo.length})`}
              </button>
            )}
          </div>
        </div>

        {poSuccessNotice && (
          <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <span>{poSuccessNotice}</span>
            <button
              type="button"
              onClick={onNavigateToPurchases}
              className="font-semibold underline text-emerald-800 hover:text-emerald-950"
            >
              {language === 'rw' ? 'Fungura Ibyaguzwe →' : 'Open Purchases →'}
            </button>
          </div>
        )}

        {report.purchaseRecommendations.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {language === 'rw'
              ? 'Nta bicuruzwa bikeneye kurangurwa muri iki gihe.'
              : 'All tracked SKUs have adequate stock cover for their current lead times.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Hitamo' : 'Include'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Igicuruzwa' : 'Product'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Ugemura' : 'Supplier'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ingano (MOQ)' : 'Order Qty'}</th>
                  <th className="py-2.5 px-4 text-right">{language === 'rw' ? 'Ikiguzi' : 'Est. Cost'}</th>
                  <th className="py-2.5 px-4">{language === 'rw' ? 'Impamvu' : 'Reasoning'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {report.purchaseRecommendations.map((rec: PurchaseRecommendationItem) => {
                  const checked = selectedPoSkus[rec.productId] ?? rec.includedInBudget;
                  const qty = qtyOverrides[rec.productId] ?? rec.recommendedQty;
                  const supId = supplierOverrides[rec.productId] ?? rec.supplierId ?? suppliers[0]?.id ?? '';
                  return (
                    <tr key={rec.productId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          aria-label={`Select ${rec.productNameEn} for Draft PO`}
                          checked={checked}
                          onChange={(e) =>
                            setSelectedPoSkus((prev) => ({
                              ...prev,
                              [rec.productId]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {language === 'rw' ? rec.productName : rec.productNameEn}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Stock: {rec.currentStock} · Priority: {rec.priority} · MOQ {rec.moq}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Supplier for ${rec.productNameEn}`}
                          value={supId}
                          onChange={(e) =>
                            setSupplierOverrides((prev) => ({
                              ...prev,
                              [rec.productId]: e.target.value,
                            }))
                          }
                          className="px-2 py-1 border border-slate-300 rounded bg-white text-slate-800 max-w-[180px]"
                        >
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          aria-label={`Order quantity for ${rec.productNameEn}`}
                          min={1}
                          value={qty}
                          onChange={(e) =>
                            setQtyOverrides((prev) => ({
                              ...prev,
                              [rec.productId]: Math.max(1, Number(e.target.value || 1)),
                            }))
                          }
                          className="w-20 px-2 py-1 text-right font-mono border border-slate-300 rounded bg-white"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        <div>{formatRwf(qty * rec.estimatedUnitCostRwf)}</div>
                        {!rec.includedInBudget && budgetCapRwf !== null && (
                          <div className="text-[11px] font-sans text-amber-700 font-normal">
                            {language === 'rw' ? 'Birenze ingengo' : 'Over budget cap'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-xs">
                        {language === 'rw' ? rec.reasonRw : rec.reasonEn}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Transfer Approval Confirmation Modal */}
      {confirmTransfer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="font-display text-base font-bold text-slate-900">
              {language === 'rw'
                ? 'Emeza Kwimura Ububiko hagati y’Amashami'
                : 'Approve Inter-Branch Stock Transfer'}
            </h3>
            <p className="text-slate-600">
              {language === 'rw'
                ? `Wemeje kwimura ${confirmTransfer.recommendedQty} bya ${confirmTransfer.productName} kuva kuri ${confirmTransfer.fromBranchName} bijya kuri ${confirmTransfer.toBranchName}?`
                : `Transfer ${confirmTransfer.recommendedQty} units of ${confirmTransfer.productNameEn} from ${confirmTransfer.fromBranchName} to ${confirmTransfer.toBranchName}?`}
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 font-mono tabular-nums space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">{language === 'rw' ? 'Ikiguzi:' : 'Transfer Cost:'}</span>
                <span>{formatRwf(confirmTransfer.estimatedTransferCostRwf)}</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>{language === 'rw' ? 'Inyungu (Net Savings):' : 'Net Savings:'}</span>
                <span>{formatRwf(confirmTransfer.netSavingsRwf)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTransfer(null)}
                className="px-4 py-2 font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {language === 'rw' ? 'Hagarika' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={transferBusy}
                onClick={() => void handleConfirmTransfer()}
                className="px-4 py-2 font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
              >
                {transferBusy
                  ? language === 'rw'
                    ? 'Birimo kwimurwa...'
                    : 'Transferring...'
                  : language === 'rw'
                    ? 'Emeza & Wimure'
                    : 'Confirm Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
