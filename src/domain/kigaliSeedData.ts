import type { PaymentMethod, TaxCategory } from './types';

export interface KigaliProductSeed {
  id: string;
  categoryId: string;
  name: string;
  nameRw: string;
  sku: string;
  barcode: string;
  unit: string;
  unitCost: number;
  sellingPrice: number;
  reorderLevel: number;
  taxCategory: TaxCategory;
  hqQty: number;
  nyaQty: number;
  preferredSupplierId: string;
  leadTimeDays: number;
  safetyStockDays: number;
  targetCoverDays: number;
  moq: number;
  trackExpiry: boolean;
  fifoFefoPolicy: 'fifo' | 'fefo';
}

export interface KigaliHistoricalSaleSeed {
  id: string;
  receiptCounter: number;
  daysAgo: number;
  branchId: 'br_kigali_hq' | 'br_nyabugogo';
  branchName: string;
  customerId: string | null;
  customerName: string | null;
  customerTin: string | null;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  items: Array<{ productId: string; quantity: number }>;
}

export interface KigaliAnomalyMovementSeed {
  id: string;
  daysAgo: number;
  branchId: 'br_kigali_hq' | 'br_nyabugogo';
  productId: string;
  movementType: 'damage' | 'adjustment';
  quantityDelta: number;
  balanceAfter: number;
  reason: string;
}

export interface KigaliPurchaseSeed {
  id: string;
  branchId: 'br_kigali_hq' | 'br_nyabugogo';
  supplierId: string;
  supplierName: string;
  referenceNumber: string;
  status: 'received' | 'draft' | 'cancelled';
  createdDaysAgo: number;
  receivedDaysAgo: number | null;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    quantity: number;
    unitCost: number;
  }>;
}

export const KIGALI_BRANCHES_SEED = [
  {
    id: 'br_kigali_hq',
    name: 'Kigali Heights (HQ)',
    code: 'KGL-HQ',
    phone: '+250 788 310 450',
    address: 'Kigali Heights, Kimihurura',
  },
  {
    id: 'br_nyabugogo',
    name: 'Nyabugogo Trade Hub',
    code: 'NYB-02',
    phone: '+250 788 310 499',
    address: 'Nyabugogo Market Rd, Nyarugenge',
  },
] as const;

export const KIGALI_CATEGORIES_SEED = [
  {
    id: 'cat_beverages',
    name: 'Beverages & Dairy',
    nameRw: 'Ibinyobwa n’Amata',
    description: 'Inyange, Bralirwa, coffee and tea',
  },
  {
    id: 'cat_groceries',
    name: 'Staple Groceries',
    nameRw: 'Ibiribwa by’Ibanze',
    description: 'Flour, rice, cooking oil, sugar',
  },
  {
    id: 'cat_hardware',
    name: 'Hardware & Home',
    nameRw: 'Ibikoresho by’Inzu',
    description: 'Solar lamps, tools, electrical',
  },
  {
    id: 'cat_cosmetics',
    name: 'Personal Care',
    nameRw: 'Isuku n’Ubuzima',
    description: 'Soaps, lotions, hygiene',
  },
] as const;

export const KIGALI_SUPPLIERS_SEED = [
  {
    id: 'sup_inyange',
    name: 'Inyange Industries Ltd',
    tin: '100024891',
    phone: '+250 788 301 900',
    email: 'orders@inyange.rw',
    address: 'Masaka, Kicukiro, Kigali',
    leadTimeDays: 2,
    reliabilityScore: 96,
    qualityRating: 4.9,
    moqDefault: 12,
    paymentTerms: 'Net 14',
  },
  {
    id: 'sup_bakhresa',
    name: 'Bakhresa Grain Milling Rwanda',
    tin: '102994012',
    phone: '+250 788 308 112',
    email: 'sales@bakhresa.rw',
    address: 'Kigali Special Economic Zone',
    leadTimeDays: 3,
    reliabilityScore: 91,
    qualityRating: 4.6,
    moqDefault: 10,
    paymentTerms: 'Cash / MoMo',
  },
  {
    id: 'sup_sulfo',
    name: 'Sulfo Rwanda Industries',
    tin: '100001824',
    phone: '+250 788 300 410',
    email: 'supply@sulfo.rw',
    address: 'Nyarugenge, Kigali',
    leadTimeDays: 4,
    reliabilityScore: 84,
    qualityRating: 4.3,
    moqDefault: 10,
    paymentTerms: 'Net 7',
  },
] as const;

export const KIGALI_PRODUCTS_SEED: KigaliProductSeed[] = [
  {
    id: 'prd_inyange_milk',
    categoryId: 'cat_beverages',
    name: 'Inyange Fresh Milk 1L',
    nameRw: 'Amata ya Inyange 1L',
    sku: 'INY-1001',
    barcode: '6161100140011',
    unit: 'pack',
    unitCost: 1100,
    sellingPrice: 1500,
    reorderLevel: 20,
    taxCategory: 'A_EXEMPT',
    hqQty: 14,
    nyaQty: 5,
    preferredSupplierId: 'sup_inyange',
    leadTimeDays: 2,
    safetyStockDays: 4,
    targetCoverDays: 21,
    moq: 12,
    trackExpiry: true,
    fifoFefoPolicy: 'fefo',
  },
  {
    id: 'prd_gorilla_coffee',
    categoryId: 'cat_beverages',
    name: 'Gorilla Highland Coffee 250g',
    nameRw: 'Ikawa ya Gorilla 250g',
    sku: 'GOR-2004',
    barcode: '6161100250048',
    unit: 'bag',
    unitCost: 4200,
    sellingPrice: 6500,
    reorderLevel: 12,
    taxCategory: 'B_VAT_18',
    hqQty: 26,
    nyaQty: 14,
    preferredSupplierId: 'sup_inyange',
    leadTimeDays: 2,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 12,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_azam_flour',
    categoryId: 'cat_groceries',
    name: 'Azam Wheat Flour 2kg',
    nameRw: 'Ifarini ya Azam 2kg',
    sku: 'AZM-3002',
    barcode: '6161100300201',
    unit: 'bag',
    unitCost: 2300,
    sellingPrice: 3000,
    reorderLevel: 15,
    taxCategory: 'A_EXEMPT',
    hqQty: 96,
    nyaQty: 44,
    preferredSupplierId: 'sup_bakhresa',
    leadTimeDays: 3,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 10,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_basmati_rice',
    categoryId: 'cat_groceries',
    name: 'Kigali Gold Rice 5kg',
    nameRw: 'Umuceri wa Kigali Gold 5kg',
    sku: 'RIC-3015',
    barcode: '6161100301505',
    unit: 'sack',
    unitCost: 6800,
    sellingPrice: 8800,
    reorderLevel: 12,
    taxCategory: 'A_EXEMPT',
    hqQty: 28,
    nyaQty: 15,
    preferredSupplierId: 'sup_bakhresa',
    leadTimeDays: 3,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 6,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_cooking_oil',
    categoryId: 'cat_groceries',
    name: 'Sunflower Cooking Oil 2L',
    nameRw: 'Amavuta yo guteka 2L',
    sku: 'OIL-3044',
    barcode: '6161100304401',
    unit: 'bottle',
    unitCost: 4100,
    sellingPrice: 5500,
    reorderLevel: 14,
    taxCategory: 'B_VAT_18',
    hqQty: 18,
    nyaQty: 12,
    preferredSupplierId: 'sup_bakhresa',
    leadTimeDays: 3,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 6,
    trackExpiry: true,
    fifoFefoPolicy: 'fefo',
  },
  {
    id: 'prd_inyange_water',
    categoryId: 'cat_beverages',
    name: 'Inyange Mineral Water 1.5L',
    nameRw: 'Amazi ya Inyange 1.5L',
    sku: 'WAT-1015',
    barcode: '6161100101500',
    unit: 'bottle',
    unitCost: 450,
    sellingPrice: 700,
    reorderLevel: 30,
    taxCategory: 'B_VAT_18',
    hqQty: 82,
    nyaQty: 44,
    preferredSupplierId: 'sup_inyange',
    leadTimeDays: 2,
    safetyStockDays: 4,
    targetCoverDays: 30,
    moq: 24,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_solar_lamp',
    categoryId: 'cat_hardware',
    name: 'EcoSolar Home Lantern',
    nameRw: 'Itara rya Solar Eco',
    sku: 'SOL-5008',
    barcode: '6161100500802',
    unit: 'unit',
    unitCost: 11500,
    sellingPrice: 16500,
    reorderLevel: 6,
    taxCategory: 'C_ZERO',
    hqQty: 3,
    nyaQty: 28,
    preferredSupplierId: 'sup_sulfo',
    leadTimeDays: 5,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 4,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_extension_cord',
    categoryId: 'cat_hardware',
    name: 'Surge Protected Power Strip 4-Way',
    nameRw: 'Rallonge y’Amashanyarazi 4-Way',
    sku: 'ELC-5021',
    barcode: '6161100502103',
    unit: 'unit',
    unitCost: 6200,
    sellingPrice: 9500,
    reorderLevel: 8,
    taxCategory: 'B_VAT_18',
    hqQty: 6,
    nyaQty: 9,
    preferredSupplierId: 'sup_sulfo',
    leadTimeDays: 5,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 4,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_sulfo_soap',
    categoryId: 'cat_cosmetics',
    name: 'Sulfo Family Soap Pack (4x)',
    nameRw: 'Isabune ya Sulfo (4)',
    sku: 'SLF-4010',
    barcode: '6161100401009',
    unit: 'pack',
    unitCost: 1800,
    sellingPrice: 2600,
    reorderLevel: 20,
    taxCategory: 'B_VAT_18',
    hqQty: 90,
    nyaQty: 42,
    preferredSupplierId: 'sup_sulfo',
    leadTimeDays: 4,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 12,
    trackExpiry: false,
    fifoFefoPolicy: 'fifo',
  },
  {
    id: 'prd_hand_sanitizer',
    categoryId: 'cat_cosmetics',
    name: 'Kigali Care Gel 500ml',
    nameRw: 'Umuti w’Intoki 500ml',
    sku: 'HYG-4022',
    barcode: '6161100402204',
    unit: 'bottle',
    unitCost: 2200,
    sellingPrice: 3500,
    reorderLevel: 8,
    taxCategory: 'B_VAT_18',
    hqQty: 24,
    nyaQty: 14,
    preferredSupplierId: 'sup_sulfo',
    leadTimeDays: 4,
    safetyStockDays: 4,
    targetCoverDays: 45,
    moq: 6,
    trackExpiry: true,
    fifoFefoPolicy: 'fefo',
  },
];

// Multi-day historical sales spanning 32 days so velocity, confidence, and performance classify accurately
export const KIGALI_SALES_TIMELINE: KigaliHistoricalSaleSeed[] = [
  {
    id: 'sal_hist_01',
    receiptCounter: 101,
    daysAgo: 32,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: 'cus_horizon',
    customerName: 'Horizon Hospitality Group',
    customerTin: '105441209',
    paymentMethod: 'mtn_momo',
    paymentReference: 'MOMO-261101-101',
    items: [
      { productId: 'prd_inyange_milk', quantity: 10 },
      { productId: 'prd_gorilla_coffee', quantity: 5 },
      { productId: 'prd_inyange_water', quantity: 18 },
    ],
  },
  {
    id: 'sal_hist_02',
    receiptCounter: 102,
    daysAgo: 26,
    branchId: 'br_nyabugogo',
    branchName: 'Nyabugogo Trade Hub',
    customerId: 'cus_umucyo',
    customerName: 'Umucyo Cooperative',
    customerTin: '108931044',
    paymentMethod: 'bank_transfer',
    paymentReference: 'BNK-261107-102',
    items: [
      { productId: 'prd_inyange_milk', quantity: 12 },
      { productId: 'prd_azam_flour', quantity: 4 },
      { productId: 'prd_basmati_rice', quantity: 5 },
    ],
  },
  {
    id: 'sal_hist_03',
    receiptCounter: 103,
    daysAgo: 21,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: null,
    customerName: null,
    customerTin: null,
    paymentMethod: 'cash',
    paymentReference: null,
    items: [
      { productId: 'prd_gorilla_coffee', quantity: 6 },
      { productId: 'prd_cooking_oil', quantity: 5 },
      { productId: 'prd_solar_lamp', quantity: 3 },
    ],
  },
  {
    id: 'sal_hist_04',
    receiptCounter: 104,
    daysAgo: 17,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: 'cus_horizon',
    customerName: 'Horizon Hospitality Group',
    customerTin: '105441209',
    paymentMethod: 'mtn_momo',
    paymentReference: 'MOMO-261116-104',
    items: [
      { productId: 'prd_inyange_milk', quantity: 14 },
      { productId: 'prd_inyange_water', quantity: 24 },
      { productId: 'prd_sulfo_soap', quantity: 2 },
    ],
  },
  {
    id: 'sal_hist_05',
    receiptCounter: 105,
    daysAgo: 13,
    branchId: 'br_nyabugogo',
    branchName: 'Nyabugogo Trade Hub',
    customerId: 'cus_gasana',
    customerName: 'Gasana Olivier',
    customerTin: null,
    paymentMethod: 'airtel_money',
    paymentReference: 'AIR-261120-105',
    items: [
      { productId: 'prd_basmati_rice', quantity: 4 },
      { productId: 'prd_cooking_oil', quantity: 4 },
      { productId: 'prd_extension_cord', quantity: 3 },
    ],
  },
  {
    id: 'sal_hist_06',
    receiptCounter: 106,
    daysAgo: 9,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: null,
    customerName: null,
    customerTin: null,
    paymentMethod: 'cash',
    paymentReference: null,
    items: [
      { productId: 'prd_inyange_milk', quantity: 16 },
      { productId: 'prd_gorilla_coffee', quantity: 4 },
      { productId: 'prd_solar_lamp', quantity: 4 },
    ],
  },
  {
    id: 'sal_hist_07',
    receiptCounter: 107,
    daysAgo: 5,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: 'cus_horizon',
    customerName: 'Horizon Hospitality Group',
    customerTin: '105441209',
    paymentMethod: 'mtn_momo',
    paymentReference: 'MOMO-261128-107',
    items: [
      { productId: 'prd_inyange_milk', quantity: 15 },
      { productId: 'prd_inyange_water', quantity: 20 },
      { productId: 'prd_extension_cord', quantity: 3 },
    ],
  },
  {
    id: 'sal_hist_08',
    receiptCounter: 108,
    daysAgo: 2,
    branchId: 'br_nyabugogo',
    branchName: 'Nyabugogo Trade Hub',
    customerId: 'cus_umucyo',
    customerName: 'Umucyo Cooperative',
    customerTin: '108931044',
    paymentMethod: 'mtn_momo',
    paymentReference: 'MOMO-261201-108',
    items: [
      { productId: 'prd_gorilla_coffee', quantity: 5 },
      { productId: 'prd_basmati_rice', quantity: 4 },
      { productId: 'prd_cooking_oil', quantity: 3 },
    ],
  },
  {
    id: 'sal_hist_09',
    receiptCounter: 109,
    daysAgo: 1,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: null,
    customerName: null,
    customerTin: null,
    paymentMethod: 'cash',
    paymentReference: null,
    items: [
      { productId: 'prd_inyange_milk', quantity: 12 },
      { productId: 'prd_solar_lamp', quantity: 3 },
      { productId: 'prd_inyange_water', quantity: 15 },
    ],
  },
  {
    id: 'sal_hist_10',
    receiptCounter: 110,
    daysAgo: 0,
    branchId: 'br_kigali_hq',
    branchName: 'Kigali Heights (HQ)',
    customerId: 'cus_horizon',
    customerName: 'Horizon Hospitality Group',
    customerTin: '105441209',
    paymentMethod: 'mtn_momo',
    paymentReference: 'MOMO-TODAY-110',
    items: [
      { productId: 'prd_gorilla_coffee', quantity: 3 },
      { productId: 'prd_inyange_milk', quantity: 4 },
      { productId: 'prd_extension_cord', quantity: 2 },
    ],
  },
];

export const KIGALI_ANOMALY_MOVEMENTS_SEED: KigaliAnomalyMovementSeed[] = [
  {
    id: 'mov_anom_damage_1',
    daysAgo: 4,
    branchId: 'br_kigali_hq',
    productId: 'prd_cooking_oil',
    movementType: 'damage',
    quantityDelta: -4,
    balanceAfter: 18,
    reason: 'Leaking 2L oil jerrycans damaged during shelf restocking',
  },
  {
    id: 'mov_anom_adj_2',
    daysAgo: 2,
    branchId: 'br_nyabugogo',
    productId: 'prd_basmati_rice',
    movementType: 'adjustment',
    quantityDelta: -6,
    balanceAfter: 15,
    reason: 'Unreconciled physical stock count variance at Nyabugogo bay',
  },
];

export const KIGALI_PURCHASES_SEED: KigaliPurchaseSeed[] = [
  {
    id: 'pur_seed_001',
    branchId: 'br_kigali_hq',
    supplierId: 'sup_inyange',
    supplierName: 'Inyange Industries Ltd',
    referenceNumber: 'PO-2026-1101',
    status: 'received',
    createdDaysAgo: 24,
    receivedDaysAgo: 22,
    items: [
      {
        id: 'pi_1',
        productId: 'prd_inyange_milk',
        productName: 'Amata ya Inyange 1L',
        quantity: 60,
        unitCost: 1100,
      },
      {
        id: 'pi_2',
        productId: 'prd_inyange_water',
        productName: 'Amazi ya Inyange 1.5L',
        quantity: 120,
        unitCost: 450,
      },
    ],
  },
  {
    id: 'pur_seed_002',
    branchId: 'br_kigali_hq',
    supplierId: 'sup_bakhresa',
    supplierName: 'Bakhresa Grain Milling Rwanda',
    referenceNumber: 'PO-2026-1148',
    status: 'received',
    createdDaysAgo: 15,
    receivedDaysAgo: 12,
    items: [
      {
        id: 'pi_3',
        productId: 'prd_azam_flour',
        productName: 'Ifarini ya Azam 2kg',
        quantity: 40,
        unitCost: 2300,
      },
      {
        id: 'pi_4',
        productId: 'prd_basmati_rice',
        productName: 'Umuceri wa Kigali Gold 5kg',
        quantity: 20,
        unitCost: 6800,
      },
      {
        id: 'pi_5',
        productId: 'prd_cooking_oil',
        productName: 'Amavuta yo guteka 2L',
        quantity: 24,
        unitCost: 4100,
      },
    ],
  },
  {
    id: 'pur_seed_003',
    branchId: 'br_nyabugogo',
    supplierId: 'sup_sulfo',
    supplierName: 'Sulfo Rwanda Industries',
    referenceNumber: 'PO-2026-1162',
    status: 'received',
    createdDaysAgo: 10,
    receivedDaysAgo: 6,
    items: [
      {
        id: 'pi_6',
        productId: 'prd_sulfo_soap',
        productName: 'Isabune ya Sulfo (4)',
        quantity: 48,
        unitCost: 1800,
      },
      {
        id: 'pi_7',
        productId: 'prd_hand_sanitizer',
        productName: 'Umuti w’Intoki 500ml',
        quantity: 24,
        unitCost: 2200,
      },
    ],
  },
  {
    id: 'pur_seed_004',
    branchId: 'br_kigali_hq',
    supplierId: 'sup_sulfo',
    supplierName: 'Sulfo Rwanda Industries',
    referenceNumber: 'PO-2026-1170',
    status: 'cancelled',
    createdDaysAgo: 7,
    receivedDaysAgo: null,
    items: [
      {
        id: 'pi_8',
        productId: 'prd_extension_cord',
        productName: 'Rallonge y’Amashanyarazi 4-Way',
        quantity: 12,
        unitCost: 6200,
      },
    ],
  },
];
