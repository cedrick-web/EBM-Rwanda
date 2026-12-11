import type { TaxCategory, TaxMode } from './types';

export const RWANDA_VAT_RATE = 0.18;

export function roundRwf(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount);
}

export function getTaxRateForCategory(category: TaxCategory): number {
  switch (category) {
    case 'B_VAT_18':
      return RWANDA_VAT_RATE;
    case 'A_EXEMPT':
    case 'C_ZERO':
    default:
      return 0;
  }
}

export interface ComputedSaleLine {
  quantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  discountAmount: number;
  taxCategory: TaxCategory;
  taxRate: number;
  netAmount: number;
  taxAmount: number;
  lineTotal: number;
  lineCogs: number;
}

/**
 * Pure, deterministic RWF sale line calculation.
 * Never trusts client-supplied totals or tax amounts.
 */
export function calculateSaleLine(params: {
  quantity: number;
  unitPrice: number;
  unitCostSnapshot: number;
  discountAmount?: number;
  taxCategory: TaxCategory;
  taxMode: TaxMode;
}): ComputedSaleLine {
  const quantity = Math.max(0, Number(params.quantity) || 0);
  const unitPrice = Math.max(0, roundRwf(params.unitPrice));
  const unitCostSnapshot = Math.max(0, roundRwf(params.unitCostSnapshot));
  const grossBeforeDiscount = roundRwf(quantity * unitPrice);
  const discountAmount = Math.min(
    grossBeforeDiscount,
    Math.max(0, roundRwf(params.discountAmount ?? 0))
  );
  const afterDiscount = grossBeforeDiscount - discountAmount;
  const taxRate = getTaxRateForCategory(params.taxCategory);

  let netAmount = afterDiscount;
  let taxAmount = 0;
  let lineTotal = afterDiscount;

  if (taxRate > 0) {
    if (params.taxMode === 'inclusive') {
      // VAT = Total * 18 / 118
      taxAmount = roundRwf((afterDiscount * taxRate) / (1 + taxRate));
      netAmount = afterDiscount - taxAmount;
      lineTotal = afterDiscount;
    } else {
      // Exclusive: VAT added on top
      taxAmount = roundRwf(afterDiscount * taxRate);
      netAmount = afterDiscount;
      lineTotal = afterDiscount + taxAmount;
    }
  }

  const lineCogs = roundRwf(quantity * unitCostSnapshot);

  return {
    quantity,
    unitPrice,
    unitCostSnapshot,
    discountAmount,
    taxCategory: params.taxCategory,
    taxRate,
    netAmount,
    taxAmount,
    lineTotal,
    lineCogs,
  };
}

export function formatRwf(amount: number): string {
  const rounded = roundRwf(amount);
  return `${new Intl.NumberFormat('en-US').format(rounded)} RWF`;
}

export function formatKigaliDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Kigali',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatKigaliDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Kigali',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export interface LocalLevyPreset {
  id: 'none' | 'district_hygiene_1' | 'municipal_trade_2' | 'tourism_3';
  rate: number;
  labelRw: string;
  labelEn: string;
  tooltipRw: string;
  tooltipEn: string;
}

export const LOCAL_LEVY_PRESETS: LocalLevyPreset[] = [
  {
    id: 'none',
    rate: 0,
    labelRw: '0% — Nta mahoro y’akarere',
    labelEn: '0% — Standard (No Local Levy)',
    tooltipRw: 'Ucuruza ibicuruzwa bisanzwe bitishyurirwa amahoro yihariye y’akarere kuri buri nyemezabuguzi.',
    tooltipEn: 'Standard retail checkout without per-receipt district levy.',
  },
  {
    id: 'district_hygiene_1',
    rate: 0.01,
    labelRw: '1% — Amahoro y’Isuku n’Isoko (Akarere)',
    labelEn: '1% — District Hygiene & Market Levy',
    tooltipRw: 'Amahoro ya 1% y’isuku n’ubucuruzi mu masoko n’amaduka ku rwego rw’Akarere (Itegeko N° 48/2023).',
    tooltipEn: '1% local government sanitation and market trade levy under decentralized revenue rules.',
  },
  {
    id: 'municipal_trade_2',
    rate: 0.02,
    labelRw: '2% — Amahoro y’Ubucuruzi bw’Umujyi',
    labelEn: '2% — Municipal Trade & Service Levy',
    tooltipRw: 'Amahoro ya 2% agenewe serivisi z’ubucuruzi n’ibikorwaremezo mu mujyi wa Kigali n’uturere.',
    tooltipEn: '2% municipal commerce & city service contribution calculated on net taxable base.',
  },
  {
    id: 'tourism_3',
    rate: 0.03,
    labelRw: '3% — Amahoro y’Ubukerarugendo n’Ubwakiranyi',
    labelEn: '3% — Hospitality & Tourism Local Levy',
    tooltipRw: 'Amahoro ya 3% agenewe ubukerarugendo, amahoteli n’ubwakiranyi mu Rwanda.',
    tooltipEn: '3% hospitality and tourism local destination levy calculated on net value.',
  },
];

export function clampLocalLevyRate(rate: number | undefined): number {
  const num = Number(rate ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(0.1, Math.round(num * 10000) / 10000);
}

export interface CheckoutTaxSummary {
  rawGross: number;
  discountTotal: number;
  exemptA: number;
  taxableBNet: number;
  vatB18: number;
  zeroRatedC: number;
  subtotalNet: number;
  localLevyRate: number;
  localLevyAmount: number;
  totalPayable: number;
  cogsTotal: number;
  lines: ComputedSaleLine[];
}

export function calculateCheckoutTaxSummary(params: {
  items: Array<{
    quantity: number;
    unitPrice: number;
    unitCostSnapshot: number;
    taxCategory: TaxCategory;
  }>;
  discountTotal?: number;
  taxMode: TaxMode;
  localLevyRate?: number;
}): CheckoutTaxSummary {
  const rawGross = params.items.reduce(
    (sum, item) =>
      sum + roundRwf(Math.max(0, Number(item.quantity) || 0) * Math.max(0, roundRwf(item.unitPrice))),
    0
  );
  const discountTotal = Math.min(rawGross, Math.max(0, roundRwf(params.discountTotal ?? 0)));
  let remaining = discountTotal;

  let exemptA = 0;
  let taxableBNet = 0;
  let vatB18 = 0;
  let zeroRatedC = 0;
  let subtotalNet = 0;
  let baseSaleTotal = 0;
  let cogsTotal = 0;
  const lines: ComputedSaleLine[] = [];

  params.items.forEach((item, idx) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = Math.max(0, roundRwf(item.unitPrice));
    const lineGross = roundRwf(qty * unitPrice);
    const isLast = idx === params.items.length - 1;
    const lineDiscount = isLast
      ? remaining
      : rawGross > 0
        ? roundRwf((lineGross / rawGross) * discountTotal)
        : 0;
    remaining = Math.max(0, remaining - lineDiscount);

    const computed = calculateSaleLine({
      quantity: qty,
      unitPrice,
      unitCostSnapshot: item.unitCostSnapshot,
      discountAmount: lineDiscount,
      taxCategory: item.taxCategory,
      taxMode: params.taxMode,
    });

    lines.push(computed);
    subtotalNet += computed.netAmount;
    baseSaleTotal += computed.lineTotal;
    cogsTotal += computed.lineCogs;

    if (item.taxCategory === 'A_EXEMPT') exemptA += computed.lineTotal;
    if (item.taxCategory === 'B_VAT_18') {
      taxableBNet += computed.netAmount;
      vatB18 += computed.taxAmount;
    }
    if (item.taxCategory === 'C_ZERO') zeroRatedC += computed.lineTotal;
  });

  const localLevyRate = clampLocalLevyRate(params.localLevyRate);
  const localLevyAmount = localLevyRate > 0 ? roundRwf(subtotalNet * localLevyRate) : 0;
  const totalPayable = baseSaleTotal + localLevyAmount;

  return {
    rawGross,
    discountTotal,
    exemptA,
    taxableBNet,
    vatB18,
    zeroRatedC,
    subtotalNet,
    localLevyRate,
    localLevyAmount,
    totalPayable,
    cogsTotal,
    lines,
  };
}

