import type { Language, MembershipRole, PaymentMethod, TaxCategory } from './types';

export interface Translations {
  appName: string;
  tagline: string;
  languageLabel: string;
  branchLabel: string;
  allBranches: string;
  signOut: string;
  nav: {
    overview: string;
    pos: string;
    sales: string;
    products: string;
    inventory: string;
    inventoryIntelligence: string;
    purchases: string;
    customers: string;
    finance: string;
    ebm: string;
    auditSecurity: string;
    teamSettings: string;
    riskAi: string;
    specAnalysis: string;
  };
  auth: {
    title: string;
    subtitle: string;
    email: string;
    password: string;
    signIn: string;
    signingIn: string;
    registerTab: string;
    loginTab: string;
    businessName: string;
    tinNumber: string;
    displayName: string;
    createBusiness: string;
    sandboxTitle: string;
    sandboxDesc: string;
    enterAsRole: string;
    securityNote: string;
  };
  roles: Record<MembershipRole, string>;
  paymentMethods: Record<PaymentMethod, string>;
  taxCategories: Record<TaxCategory, string>;
  common: {
    search: string;
    add: string;
    save: string;
    cancel: string;
    close: string;
    exportCsv: string;
    print: string;
    reason: string;
    status: string;
    date: string;
    actor: string;
    actions: string;
    amount: string;
    branch: string;
    loading: string;
    noData: string;
    confirm: string;
    total: string;
    subtotal: string;
    discount: string;
    vat: string;
    rwf: string;
    verified: string;
    accessDenied: string;
  };
  overview: {
    title: string;
    subtitle: string;
    grossSales: string;
    netSales: string;
    grossProfit: string;
    vatCollected: string;
    operatingExpenses: string;
    netOperatingIncome: string;
    stockValuation: string;
    lowStockItems: string;
    customerCredit: string;
    paymentBreakdown: string;
    recentSales: string;
    lowStockAlert: string;
  };
  pos: {
    title: string;
    searchPlaceholder: string;
    allCategories: string;
    inStock: string;
    outOfStock: string;
    cartTitle: string;
    emptyCart: string;
    selectCustomer: string;
    walkInCustomer: string;
    paymentMethod: string;
    paymentRef: string;
    discountLabel: string;
    completeSale: string;
    completing: string;
    receiptTitle: string;
    ebmFiscalInfo: string;
    sdcId: string;
    mrcCode: string;
    receiptSig: string;
    cisDate: string;
    newSale: string;
    qty: string;
    unitPrice: string;
  };
  ebm: {
    title: string;
    subtitle: string;
    modeBanner: string;
    modeBannerProduction: string;
    sandboxTitle: string;
    productionTitle: string;
    connectCredentialsBtn: string;
    manageCredentialsBtn: string;
    switchToSandboxBtn: string;
    activateProductionBtn: string;
    ownerOnlyHint: string;
    readinessTitle: string;
    modalTitle: string;
    modalSubtitle: string;
    tinLabel: string;
    sdcIdLabel: string;
    mrcLabel: string;
    branchCodeLabel: string;
    receiptPrefixLabel: string;
    certSerialLabel: string;
    certSerialHint: string;
    useStandardPreset: string;
    verifyAndActivateBtn: string;
    verifyingBtn: string;
    statusProduction: string;
    statusSandbox: string;
    statusQueuedOffline: string;
    taxpayerTin: string;
    sdcStatus: string;
    vatSummary: string;
    exemptSales: string;
    taxableSales: string;
    vat18Amount: string;
    zeroRatedSales: string;
    fiscalReceiptsTable: string;
    zReport: string;
  };
  audit: {
    title: string;
    subtitle: string;
    verifyChain: string;
    verifying: string;
    chainValid: string;
    chainBroken: string;
    totalEntries: string;
    encryptionStatus: string;
    rbacMatrix: string;
    filterByAction: string;
    allActions: string;
    exportAuditJson: string;
    cipherPreview: string;
    prevHash: string;
    entryHash: string;
  };
  posTax: {
    breakdownTitle: string;
    exemptA: string;
    exemptATip: string;
    taxableB: string;
    taxableBTip: string;
    zeroC: string;
    zeroCTip: string;
    vat18: string;
    vat18Tip: string;
    localLevy: string;
    localLevyTip: string;
    localLevySelector: string;
    amountTendered: string;
    changeDue: string;
    exactAmount: string;
    taxModeInclusive: string;
    taxModeExclusive: string;
    shortcutHint: string;
  };
  riskAi: {
    title: string;
    subtitle: string;
    openAssistant: string;
    askPlaceholder: string;
    send: string;
    analyzeWithAi: string;
    analyzing: string;
    markResolved: string;
    reopen: string;
    criticalRisks: string;
    highRisks: string;
    totalExposure: string;
    noRisksTitle: string;
    noRisksDesc: string;
    aiHelperTitle: string;
    aiHelperSubtitle: string;
  };
  network: {
    syncedShort: string;
    syncedFull: string;
    offlineShort: string;
    offlineFull: string;
    syncingShort: string;
    pendingShort: string;
    errorShort: string;
    queuedLabel: string;
    statusOnlineTitle: string;
    statusOfflineTitle: string;
    localCacheLabel: string;
    localCacheActive: string;
    queueCountLabel: string;
    lastSyncedLabel: string;
    neverSynced: string;
    syncNow: string;
    syncingNow: string;
    offlineHint: string;
    ariaLabel: string;
  };
  pwa: {
    installBtn: string;
    installShort: string;
    iosTitle: string;
    iosSubtitle: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    mobileTitle: string;
    mobileStep1: string;
    mobileStep2: string;
    mobileStep3: string;
    gotIt: string;
  };
  ebmWizard: {
    title: string;
    subtitle: string;
    openWizardBtn: string;
    closeWizardBtn: string;
    vaultTitle: string;
    vaultDesc: string;
    vaultSealed: string;
    vaultUnprovisioned: string;
    vaultRevoked: string;
    revokeBtn: string;
    revokeConfirm: string;
    revokeCancel: string;
    revokeConfirmYes: string;
    step1Title: string;
    step2Title: string;
    step3Title: string;
    step4Title: string;
    deviceTypeLabel: string;
    vsdcCloudLabel: string;
    vsdcCloudHint: string;
    hardwareSdcLabel: string;
    hardwareSdcHint: string;
    endpointUrlLabel: string;
    endpointUrlHint: string;
    apiKeyLabel: string;
    apiSecretLabel: string;
    certPassphraseLabel: string;
    certFileLabel: string;
    certFileHint: string;
    certFingerprintLabel: string;
    fillDemoPreset: string;
    nextStep: string;
    prevStep: string;
    runHandshakeBtn: string;
    runningHandshake: string;
    handshakeSuccess: string;
    saveAndActivateBtn: string;
    savingVaultBtn: string;
    sampleSigLabel: string;
    sampleQrLabel: string;
  };
  navGroups: {
    commerce: string;
    operations: string;
    governance: string;
  };
  quickJump: {
    buttonLabel: string;
    placeholder: string;
    noResults: string;
    viewsHeading: string;
    productsHeading: string;
    salesHeading: string;
    customersHeading: string;
  };
  posExtra: {
    holdCart: string;
    heldOrders: string;
    recallCart: string;
    deleteHeld: string;
    inCart: string;
    shortcutCheckout: string;
  };
  pagination: {
    showing: string;
    of: string;
    prev: string;
    next: string;
    page: string;
  };
  posAdvanced: {
    scanBarcodeBtn: string;
    scannerTitle: string;
    scannerSubtitle: string;
    scannerUnsupported: string;
    scannerPermissionDenied: string;
    scannerLooking: string;
    scannerDetected: string;
    scannerManualLabel: string;
    scannerManualPlaceholder: string;
    scannerApplyManual: string;
    scannerTorchOn: string;
    scannerTorchOff: string;
    quickFavoritesTitle: string;
    quickFavoritesHint: string;
    paymentModeSingle: string;
    paymentModeSplit: string;
    addSplitRow: string;
    splitRemainingDue: string;
    splitBalanced: string;
    splitOverpaidCashChange: string;
    splitCreditRequiresCustomer: string;
    splitInvalidNonCashOverpay: string;
    thermalStandard: string;
    thermal80mm: string;
    thermal58mm: string;
    copyReceiptText: string;
    copiedReceiptText: string;
    shareReceipt: string;
    whatsappShare: string;
    splitBreakdownLabel: string;
    creditNotesSection: string;
    returnAction: string;
    partialReturnTitle: string;
    partialReturnDesc: string;
    returnQtyCol: string;
    remainingCol: string;
    refundMethodLabel: string;
    returnReasonPlaceholder: string;
    submitCreditNote: string;
    submittingCreditNote: string;
    estimatedRefund: string;
    fullyReturnedLabel: string;
    zReportBtn: string;
    zReportTitle: string;
    zReportPeriod: string;
    zReportTenderBreakdown: string;
    zReportCashDrawer: string;
    zReportVoidedCount: string;
    zReportReturnsCount: string;
    zReportCashRefunds: string;
    zReportPrint: string;
  };
}

const rw: Translations = {
  appName: 'SMS Rwanda',
  tagline: 'Sisitemu y’Ubucuruzi, POS na EBM yizewe mu Rwanda',
  languageLabel: 'Ururimi',
  branchLabel: 'Ishami',
  allBranches: 'Amashami yose',
  signOut: 'Sohoka',
  nav: {
    overview: 'Incamake',
    pos: 'Aho Bagurishiriza (POS)',
    sales: 'Ibyagurishijwe',
    products: 'Ibicuruzwa',
    inventory: 'Ububiko (Stock)',
    inventoryIntelligence: 'Ububiko Bwenge (AI)',
    purchases: 'Ibyaguzwe n’Abagemura',
    customers: 'Abakiriya n’Imyenda',
    finance: 'Ibikoresho n’Isanduku',
    ebm: 'EBM & Imisoro (RRA)',
    auditSecurity: 'Ubugenzuzi n’Umutekano',
    teamSettings: 'Abakozi n’Igenamiterere',
    riskAi: 'Impanuka & Ubufasha (AI)',
    specAnalysis: 'Isesengura rya Sisitemu',
  },
  auth: {
    title: 'Injira muri SMS Rwanda (Cloud)',
    subtitle: 'Sisitemu y’ubucuruzi, POS, EBM n’ubugenzuzi bw’imari ikorera mu gicu (Cloud Firestore & Firebase Auth)',
    email: 'Imeyili ya Google (Email)',
    password: 'Ijambobanga',
    signIn: 'Injira ukoresheje Google',
    signingIn: 'Birimo kwinjira mu gicu...',
    registerTab: 'Fungura Ubucuruzi Bushya',
    loginTab: 'Injira nka Google',
    businessName: 'Izina ry’Ubucuruzi',
    tinNumber: 'Nimero ya TIN (RRA)',
    displayName: 'Amazina yawe',
    createBusiness: 'Tangiza Ubucuruzi mu Gicu',
    sandboxTitle: 'Icyitegererezo cya Kigali n’Ikoranabuhanga ryo mu Gicu',
    sandboxDesc: 'Injira na konti yawe ya Google, maze uhitemo gutangiza Icyitegererezo cya Kigali cyangwa ubucuruzi bwawe bwite mu gicu (Cloud Firestore).',
    enterAsRole: 'Injira nka',
    securityNote: 'Amakuru yose abikwa muri Cloud Firestore, kwinjira bigenzurwa na Firebase Auth, ibanga ririndwa na AES-256-GCM, kandi buri gikorwa cyandikwa mu gitabo cya SHA-256.',
  },
  roles: {
    owner: 'Nyir’ubucuruzi (Owner)',
    manager: 'Umuyobozi (Manager)',
    accountant: 'Umubaruramari (Accountant)',
    cashier: 'Umukozi w’Isanduku (Cashier)',
    stock_manager: 'Ushinzwe Ububiko (Stock)',
    auditor: 'Umugenzuzi (Auditor)',
  },
  paymentMethods: {
    cash: 'Amafaranga mu ntoki (Cash)',
    mtn_momo: 'MTN MoMo',
    airtel_money: 'Airtel Money',
    card: 'Ikarita ya Banki',
    bank_transfer: 'Kohereza kuri Banki',
    credit: 'Ideni ry’Umukiriya',
  },
  taxCategories: {
    B_VAT_18: 'B - TVA 18%',
    A_EXEMPT: 'A - Isonerwa (0%)',
    C_ZERO: 'C - Igipimo cya 0%',
  },
  common: {
    search: 'Shakisha...',
    add: 'Ongeraho',
    save: 'Bika',
    cancel: 'Hagarika',
    close: 'Funga',
    exportCsv: 'Kurura CSV',
    print: 'Sohora ku Rupapuro',
    reason: 'Impamvu',
    status: 'Imiterere',
    date: 'Itariki',
    actor: 'Uwabikoze',
    actions: 'Ibikorwa',
    amount: 'Umubare (RWF)',
    branch: 'Ishami',
    loading: 'Birimo gutegurwa...',
    noData: 'Nta makuru araboneka.',
    confirm: 'Emeza',
    total: 'Igiteranyo',
    subtotal: 'Igiteranyo mbere y’umusoro',
    discount: 'Igabanyirizwa',
    vat: 'TVA (18%)',
    rwf: 'RWF',
    verified: 'Byemejwe',
    accessDenied: 'Ntabwo ufite uburenganzira bwo kubona cyangwa gukora iki gikorwa.',
  },
  overview: {
    title: 'Incamake y’Ubucuruzi',
    subtitle: 'Imibare y’ukuri ituruka kuri seriveri, yubahirije ububiko n’imisoro mu gihe cya Kigali (CAT).',
    grossSales: 'Ibyagurishijwe byose',
    netSales: 'Ibyagurishijwe nyakuri',
    grossProfit: 'Inyungu ya mbere',
    vatCollected: 'TVA yakusanyijwe (18%)',
    operatingExpenses: 'Ibikoresho n’Inyishyu',
    netOperatingIncome: 'Inyungu isigara',
    stockValuation: 'Agaciro k’Ububiko',
    lowStockItems: 'Ibishira mu bubiko',
    customerCredit: 'Imyenda y’abakiriya',
    paymentBreakdown: 'Uburyo bwo Kwishyura bwakoreshejwe',
    recentSales: 'Inyemezabuguzi ziheruka',
    lowStockAlert: 'Ibicuruzwa bigomba kongerwa mu bubiko',
  },
  pos: {
    title: 'Aho Bagurishiriza (POS)',
    searchPlaceholder: 'Shakisha izina, SKU cyangwa barcode...',
    allCategories: 'Ibyiciro byose',
    inStock: 'Bihari',
    outOfStock: 'Byashize',
    cartTitle: 'Agaseke k’Umukiriya',
    emptyCart: 'Hitamo igicuruzwa kugira ngo utangire kugurisha.',
    selectCustomer: 'Umukiriya',
    walkInCustomer: 'Umukiriya usanzwe (Nta TIN)',
    paymentMethod: 'Uburyo bwo Kwishyura',
    paymentRef: 'Nimero y’icyemezo (MoMo/Bank Ref)',
    discountLabel: 'Igabanyirizwa (RWF)',
    completeSale: 'Emeza Ugurishe (EBM)',
    completing: 'Birimo kwemezwa...',
    receiptTitle: 'Inyemezabuguzi ya EBM v2.1',
    ebmFiscalInfo: 'Amakuru y’Umusoro ya RRA EBM',
    sdcId: 'SDC ID',
    mrcCode: 'MRC Code',
    receiptSig: 'Umukono w’Inyemezabuguzi',
    cisDate: 'Itariki ya CIS (Kigali)',
    newSale: 'Komeza Ugurishe',
    qty: 'Umubare',
    unitPrice: 'Igiciro',
  },
  ebm: {
    title: 'EBM Rwanda & Umusoro (RRA)',
    subtitle: 'Gukurikirana inyemezabuguzi zisinywe, imisoro ya TVA 18%, ibyangombwa bya RRA VSDC/SDC na raporo za X/Z.',
    modeBanner: 'Icyitonderwa: Sisitemu iri mu buryo bwo kwigana (Sandbox Simulation). Huza ibyangombwa byemewe na RRA (TIN, SDC ID, MRC na Certificate) kugira ngo utangire gusinyira imisoro nyakuri.',
    modeBannerProduction: 'Ibyangombwa bya RRA EBM v2.1 byagenzuwe kandi byemejwe. Inyemezabuguzi zose zishyirwaho umukono wa HMAC-SHA256 & AES-256-GCM mu buryo bwemewe.',
    sandboxTitle: 'EBM v2.1 Sandbox / Simulation Mode',
    productionTitle: 'EBM v2.1 Production Verified (RRA)',
    connectCredentialsBtn: 'Huza Ibyangombwa bya RRA & Tangiza Production',
    manageCredentialsBtn: 'Hindura Ibyangombwa bya RRA',
    switchToSandboxBtn: 'Subira muri Sandbox',
    activateProductionBtn: 'Tangiza Production',
    ownerOnlyHint: 'Nyir’ubucuruzi (Owner) wenyine ni we wemeza ibyangombwa bya RRA Production.',
    readinessTitle: 'Igenzura ryo Gukora mu Buryo Bwemewe bwa RRA (Readiness)',
    modalTitle: 'Huza Ibyangombwa bya RRA EBM v2.1 & SDC Certificate',
    modalSubtitle: 'Injiza TIN, SDC ID, MRC, Kode y’Ishami na nimero y’icyemezo cya VSDC/SDC. Seriveri iragenzura kandi ifunge umukono (SHA-256 Fingerprint) itabika urufunguzo rw’ibanga muri Firestore.',
    tinLabel: 'TIN y’Usora wa RRA',
    sdcIdLabel: 'SDC ID ya RRA',
    mrcLabel: 'MRC Code',
    branchCodeLabel: 'Kode y’Ishami (RRA Branch Code)',
    receiptPrefixLabel: 'Inyuguti Zitangira Inyemezabuguzi (Prefix)',
    certSerialLabel: 'Icyemezo cya SDC / VSDC Certificate Serial cyangwa Key Reference',
    certSerialHint: 'Urugendo rw’icyemezo rusigara kuri seriveri gusa; muri Firestore habikwa umukono wa SHA-256 (Fingerprint) utabangamira umutekano.',
    useStandardPreset: 'Koresha Urugero rwa Kigali RRA',
    verifyAndActivateBtn: 'Genzura & Tangiza EBM Production',
    verifyingBtn: 'Birimo kugenzurwa na seriveri...',
    statusProduction: 'Production Verified',
    statusSandbox: 'Sandbox',
    statusQueuedOffline: 'Offline Queued',
    taxpayerTin: 'TIN y’Usora',
    sdcStatus: 'Imiterere ya SDC',
    vatSummary: 'Incamake ya TVA & Ibyiciro by’Imisoro',
    exemptSales: 'Ibicuruzwa bisonerwa (A-EX)',
    taxableSales: 'Ibicuruzwa bisoreshwa (B-18%)',
    vat18Amount: 'Umusoro wa TVA (18%)',
    zeroRatedSales: 'Ibicuruzwa ku gipimo cya 0% (C)',
    fiscalReceiptsTable: 'Urutonde rw’Inyemezabuguzi za EBM',
    zReport: 'Kurura Raporo ya Z (CSV)',
  },
  audit: {
    title: 'Ubugenzuzi, Umutekano n’Umukono wa SHA-256',
    subtitle: 'Igitabo kidahinduka cy’ibikorwa byose, amakuru abikwa afunze na AES-256-GCM, n’ubugenzuzi bw’uburenganzira (RBAC).',
    verifyChain: 'Genzura Ubudahangarwa bw’Inyandiko',
    verifying: 'Birimo kugenzurwa...',
    chainValid: 'Igitabo cy’ubugenzuzi ntikigeze gihindurwa (SHA-256 Hash Chain yuzuye 100%)',
    chainBroken: 'Hari ikibazo cyo guhindura amakuru mu murongo w’ubugenzuzi!',
    totalEntries: 'Inyandiko zagenzuwe',
    encryptionStatus: 'Ubwirinzi bwa AES-256-GCM & scrypt',
    rbacMatrix: 'Imbonerahamwe y’Uburenganzira (RBAC)',
    filterByAction: 'Shungura ku gikorwa',
    allActions: 'Ibikorwa byose',
    exportAuditJson: 'Kurura Igitabo cy’Ubugenzuzi (CSV)',
    cipherPreview: 'Amakuru afunze (AES-256-GCM)',
    prevHash: 'Hash yabanje',
    entryHash: 'Hash y’iyi nyandiko',
  },
  posTax: {
    breakdownTitle: 'Isesengura ry’Imisoro (TVA 18% & Akarere)',
    exemptA: 'A-EX (Isonerwa 0%)',
    exemptATip: 'Ibicuruzwa bisonerwa umusoro na RRA (urugero: amata, ifarini, umuceri). Ntibibarirwa TVA.',
    taxableB: 'B-18% (Igiciro fatizo)',
    taxableBTip: 'Agaciro k’ibicuruzwa bisoreshwa mbere yo gushyiraho cyangwa gukuramo TVA ya 18%.',
    zeroC: 'C-0% (Igipimo cya 0%)',
    zeroCTip: 'Ibicuruzwa bifite igipimo cya 0% nk’ibikoresho by’izuba (Solar) cyangwa ibyoherezwa hanze.',
    vat18: 'TVA ya RRA (18%)',
    vat18Tip: 'Umusoro ku Nyongeragaciro wa 18%. Ku giciro kirimo TVA: Igiciro × 18 ÷ 118; ku kitayirimo: × 18%.',
    localLevy: 'Umusoro w’Akarere (Local Levy)',
    localLevyTip: 'Amahoro y’Akarere (nk’isuku y’isoko, ubucuruzi bw’umujyi cyangwa ubukerarugendo) abazwe ku giciro fatizo.',
    localLevySelector: 'Amahoro y’Akarere (Local Levy)',
    amountTendered: 'Amafaranga Umukiriya Atanze',
    changeDue: 'Amafaranga yo Gusubiza (Change)',
    exactAmount: 'Yose',
    taxModeInclusive: 'TVA irimo mu giciro',
    taxModeExclusive: 'TVA yiyongeraho',
    shortcutHint: 'Kanda "/" cyangwa F2 ushakisha barcode',
  },
  riskAi: {
    title: 'Gukumira Impanuka & Ubufasha bwa AI',
    subtitle: 'Sisitemu yo mu gicu itahura ibibazo by’ububiko, imisoro, isanduku n’umutekano kandi ikabikemura ikoresheje Gemini AI.',
    openAssistant: 'Ubufasha bwa AI',
    askPlaceholder: 'Baza ikibazo mu Kinyarwanda cyangwa Icyongereza (urugero: Kuki TVA ingana gutya? Nkemura nte ikibazo cy’isanduku?)...',
    send: 'Ohereza',
    analyzeWithAi: 'Sesengura & Kemura na AI',
    analyzing: 'AI irimo gusesengura...',
    markResolved: 'Emeza ko Byakemutse',
    reopen: 'Ongera Ufungure',
    criticalRisks: 'Ibikomeye Cyane',
    highRisks: 'Ibifite Ingaruka Nini',
    totalExposure: 'Ingaruka mu Mibare',
    noRisksTitle: 'Nta kibazo cy’impanuka gihari ubu',
    noRisksDesc: 'Ububiko, imisoro ya EBM, isanduku n’umutekano wa SHA-256 biri ku murongo mwiza.',
    aiHelperTitle: 'Umuvugizi & Umufasha wa AI (Cloud)',
    aiHelperSubtitle: 'Gukemura ibibazo bya sisitemu, ibaruramari rya TVA 18%, n’impanuka z’ubucuruzi ako kanya.',
  },
  network: {
    syncedShort: 'Mu Gicu',
    syncedFull: 'Byahujwe n’Igicu',
    offlineShort: 'Nta murongo',
    offlineFull: 'Offline · Ububiko bw’Imbere',
    syncingShort: 'Birimo guhuzwa',
    pendingShort: 'Bitegereje',
    errorShort: 'Ikosa ryo guhuza',
    queuedLabel: 'Bitegereje',
    statusOnlineTitle: 'Murongo wa Interineti Uhujwe na Cloud Firestore',
    statusOfflineTitle: 'Interineti Yahagaze — Sisitemu Ikorera muri Offline',
    localCacheLabel: 'Ububiko bwihuse (IndexedDB)',
    localCacheActive: 'Burakora neza (Cached)',
    queueCountLabel: 'Inyemezabuguzi zitegereje EBM',
    lastSyncedLabel: 'Iheruka guhuzwa (Kigali)',
    neverSynced: 'Ntabwo birahuzwa',
    syncNow: 'Huza n’Igicu Ubu',
    syncingNow: 'Birimo koherezwa...',
    offlineHint: 'Ushobora gukomeza kugurisha nta interineti. Inyemezabuguzi zose zisinywa na RRA EBM mu buryo bwikora interineti igarutse.',
    ariaLabel: 'Imiterere y’umuyoboro n’igicu',
  },
  pwa: {
    installBtn: 'Shiramo App',
    installShort: 'App',
    iosTitle: 'Shyira SMS Rwanda kuri Ecran ya iPhone/iPad',
    iosSubtitle: 'Koresha SMS Rwanda nka porogaramu yihuse kandi ikora no muri offline.',
    iosStep1: '1. Kanda akamenyetso ka Share (ko kohereza) hasi muri Safari.',
    iosStep2: '2. Manuka uhitemo "Add to Home Screen".',
    iosStep3: '3. Kanda "Add" hejuru iburyo kugira ngo uyifungure nk’iyindi App.',
    mobileTitle: 'Shyira SMS Rwanda kuri Telefone yawe (Android / iOS)',
    mobileStep1: '1. Fungura iyi link mu buryo busanzwe muri Chrome cyangwa Safari (ntuyifungurire muri frame/preview).',
    mobileStep2: '2. Kanda menu ya Chrome (⋮) hejuru iburyo uhitemo "Install app" cyangwa "Add to Home screen".',
    mobileStep3: '3. Yifungure kuva kuri Home Screen ukoreshe POS na EBM nta kibazo na offline.',
    gotIt: 'Ndabyumvise',
  },
  ebmWizard: {
    title: 'Igenamiterere ry’Icyemezo cya RRA SDC & API Vault',
    subtitle: 'Intambwe 4 zitekanye zo guhuza TIN, SDC ID, MRC, urufunguzo rwa API n’icyemezo cya VSDC/SDC bifungwa na AES-256-GCM.',
    openWizardBtn: 'Fungura Igenamiterere rya SDC Wizard',
    closeWizardBtn: 'Hisha Wizard',
    vaultTitle: 'Ububiko bw’Ibanga bwa RRA SDC (Owner-Only AES-256-GCM Vault)',
    vaultDesc: 'Amakuru y’ibanga ya API n’umubare w’icyemezo afungirwa kuri seriveri agashyirwa mu bubiko bwihariye burebwa gusa na Nyir’ubucuruzi.',
    vaultSealed: 'Bifunzwe na AES-256-GCM',
    vaultUnprovisioned: 'Ntikarabikwa',
    vaultRevoked: 'Byahagaritswe',
    revokeBtn: 'Hagarika Ibyangombwa (Revoke)',
    revokeConfirm: 'Uremeza guhagarika ibyangombwa bya RRA ukayasubiza muri Sandbox?',
    revokeCancel: 'Oya, Bireke',
    revokeConfirmYes: 'Yego, Hagarika Vault',
    step1Title: '1. Usora & Aho VSDC Ikorera',
    step2Title: '2. SDC ID, MRC & Ishami',
    step3Title: '3. API Credentials & Icyemezo',
    step4Title: '4. Isuzuma & Kwemeza',
    deviceTypeLabel: 'Ubwoko bw’Igikoresho cya EBM v2.1',
    vsdcCloudLabel: 'RRA Cloud VSDC Gateway (HTTPS)',
    vsdcCloudHint: 'Ikorana na seriveri ya RRA Cloud VSDC ikoresha HTTPS API.',
    hardwareSdcLabel: 'Local Hardware SDC / LAN Controller',
    hardwareSdcHint: 'Ikorana na SDC cyangwa LAN gateway yo mu iduka (HTTPS cyangwa localhost).',
    endpointUrlLabel: 'URL ya VSDC / SDC Gateway',
    endpointUrlHint: 'Koresha https://... kuri RRA Cloud cyangwa http://localhost:... ku gikoresho cyo mu iduka.',
    apiKeyLabel: 'RRA VSDC API Key / Client ID',
    apiSecretLabel: 'RRA API Secret / Device Initialization Key',
    certPassphraseLabel: 'Ijambobanga ry’Icyemezo (Passphrase — si itegeko)',
    certFileLabel: 'Hitamo Dosiye y’Icyemezo (.pem, .crt, .p12, .pfx)',
    certFileHint: 'Seriveri yawe ibara SHA-256 Fingerprint hano mu mashini yawe mbere yo kohereza ibikenewe byonyine.',
    certFingerprintLabel: 'SHA-256 Fingerprint y’Icyemezo',
    fillDemoPreset: 'Uzuza Urugero rwa RRA Kigali',
    nextStep: 'Intambwe Ikurikira',
    prevStep: 'Subira Inyuma',
    runHandshakeBtn: 'Gerageza Umukono wa EBM Ubu',
    runningHandshake: 'Birimo kugerageza umukono...',
    handshakeSuccess: 'Isuzuma ryagenze neza: Umukono wa EBM v2.1 na AES-256-GCM Vault byateguwe.',
    saveAndActivateBtn: 'Bika mu Bubiko & Tangiza Production',
    savingVaultBtn: 'Birimo kubika no gutangiza...',
    sampleSigLabel: 'Urugero rw’Umukono wa EBM',
    sampleQrLabel: 'Urugero rwa QR Payload',
  },
  navGroups: {
    commerce: 'Ubucuruzi',
    operations: 'Ibikorwa',
    governance: 'Imisoro & Ubugenzuzi',
  },
  quickJump: {
    buttonLabel: 'Simbuka vuba',
    placeholder: 'Shakisha urupapuro, igicuruzwa, SKU, inyemezabuguzi cyangwa umukiriya...',
    noResults: 'Nta bisubizo bibonetse.',
    viewsHeading: 'Ibice bya Sisitemu',
    productsHeading: 'Ibicuruzwa',
    salesHeading: 'Inyemezabuguzi',
    customersHeading: 'Abakiriya',
  },
  posExtra: {
    holdCart: 'Bika Agaseke',
    heldOrders: 'Uduseke Tubitse',
    recallCart: 'Subiramo',
    deleteHeld: 'Siba',
    inCart: 'Mu gaseke',
    shortcutCheckout: 'Ctrl+Enter kwemeza ugurishe',
  },
  pagination: {
    showing: 'Byerekana',
    of: 'muri',
    prev: 'Ibabanje',
    next: 'Ibikurikira',
    page: 'Urupapuro',
  },
  posAdvanced: {
    scanBarcodeBtn: 'Sikana Barcode',
    scannerTitle: 'Sikana Barcode ukoresheje Kamera',
    scannerSubtitle: 'Tungisha kamera kuri barcode cyangwa QR y’igicuruzwa kugira ngo gihite kijya mu gaseke.',
    scannerUnsupported: 'Muri iyi mushakisha ya telefone/mudasobwa kamera ya BarcodeDetector ntibashije gufunguka. Injiza kode intoki hasi.',
    scannerPermissionDenied: 'Kamera ntiyemerewe gufunguka. Emerera kamera muri browser cyangwa wandike barcode hasi.',
    scannerLooking: 'Kamera iri gushakisha barcode...',
    scannerDetected: 'Barcode yabonetse:',
    scannerManualLabel: 'Cyangwa wandike Barcode / SKU intoki',
    scannerManualPlaceholder: 'Urugero: 6001234567890 cyangwa SKU...',
    scannerApplyManual: 'Ongeraho mu Gaseke',
    scannerTorchOn: 'Funga Itara',
    scannerTorchOff: 'Cana Itara',
    quickFavoritesTitle: 'Ibicuruzwa Bikunzwe Cyane',
    quickFavoritesHint: 'Kanda rimwe uhite ushyira mu gaseke',
    paymentModeSingle: 'Uburyo Bumwe',
    paymentModeSplit: 'Kwishyura Uburyo Bwinshi (Split)',
    addSplitRow: '+ Ongeraho Ubundi Buryo',
    splitRemainingDue: 'Hasigaye kwishyura',
    splitBalanced: 'Yose yuzuye neza',
    splitOverpaidCashChange: 'Amafaranga yo gusubiza (Cash Change)',
    splitCreditRequiresCustomer: 'Hitamo umukiriya mbere yo kwishyura ku ideni (Credit).',
    splitInvalidNonCashOverpay: 'MoMo, Airtel, Bank cyangwa Card ntibishobora kurenga igiteranyo cyishyurwa.',
    thermalStandard: 'A4 / Standard',
    thermal80mm: '80mm Thermal',
    thermal58mm: '58mm Thermal',
    copyReceiptText: 'Koporora Inyandiko',
    copiedReceiptText: 'Byakoporowe',
    shareReceipt: 'Sangiza',
    whatsappShare: 'WhatsApp',
    splitBreakdownLabel: 'Uko Byishyuwe (Split Tender)',
    creditNotesSection: 'Inyemezabuguzi Zisubiza (Credit Notes)',
    returnAction: 'Subiza / Credit Note',
    partialReturnTitle: 'Gusubiza Ibicuruzwa & Gusohora EBM Credit Note',
    partialReturnDesc: 'Hitamo umubare w’ibicuruzwa bigarutse. Ububiko buriyongera kandi TVA isubizwe mu buryo bwa RRA EBM.',
    returnQtyCol: 'Umubare Usubizwa',
    remainingCol: 'Asigaye Gushoboka',
    refundMethodLabel: 'Uburyo bwo Gusubiza Amafaranga',
    returnReasonPlaceholder: 'Urugero: Igicuruzwa cyari gifite ikibazo / Umukiriya yahinduye',
    submitCreditNote: 'Emeza EBM Credit Note',
    submittingCreditNote: 'Birimo kwandikwa...',
    estimatedRefund: 'Amafaranga Asubizwa Yose',
    fullyReturnedLabel: 'Byasubijwe byose',
    zReportBtn: 'Raporo ya Z',
    zReportTitle: 'Raporo ya Z y’Icyiciro cy’Isanduku (Shift Z-Report)',
    zReportPeriod: 'Igihe cy’Icyiciro',
    zReportTenderBreakdown: 'Ibyagurishijwe ku Buryo bwo Kwishyura',
    zReportCashDrawer: 'Igenzura ry’Isanduku ya Cash',
    zReportVoidedCount: 'Inyemezabuguzi Zahagaritswe (Void)',
    zReportReturnsCount: 'Inyemezabuguzi Zisubiza (Credit Notes)',
    zReportCashRefunds: 'Amafaranga Yasubijwe mu Ntoki (Cash)',
    zReportPrint: 'Sohora Raporo ya Z',
  },
};

const en: Translations = {
  appName: 'SMS Rwanda',
  tagline: 'Trusted Rwanda Retail POS, EBM & National Commerce Platform',
  languageLabel: 'Language',
  branchLabel: 'Branch',
  allBranches: 'All Branches',
  signOut: 'Sign Out',
  nav: {
    overview: 'Overview',
    pos: 'Point of Sale',
    sales: 'Sales & Receipts',
    products: 'Products',
    inventory: 'Inventory Ledger',
    inventoryIntelligence: 'AI Inventory',
    purchases: 'Purchases & Suppliers',
    customers: 'Customers & Credit',
    finance: 'Expenses & Cash',
    ebm: 'EBM & Tax (RRA)',
    auditSecurity: 'Audit & Security',
    teamSettings: 'Team & Settings',
    riskAi: 'Risk & AI Solver',
    specAnalysis: 'System Blueprint',
  },
  auth: {
    title: 'Sign in to SMS Rwanda Cloud',
    subtitle: 'Cloud-native retail POS, EBM v2.1 fiscal compliance, and immutable audit ledger powered by Firebase & Cloud Firestore',
    email: 'Google Email Address',
    password: 'Password',
    signIn: 'Continue with Google',
    signingIn: 'Signing in to Cloud...',
    registerTab: 'Create Custom Business',
    loginTab: 'Google Cloud Sign In',
    businessName: 'Business Name',
    tinNumber: 'RRA TIN Number',
    displayName: 'Full Name',
    createBusiness: 'Launch Cloud Business',
    sandboxTitle: 'Cloud Architecture & National Commerce Controls',
    sandboxDesc: 'Sign in with Google to seed Kigali Prime Retail into Cloud Firestore or launch your own RRA-compliant retail workspace.',
    enterAsRole: 'Enter as',
    securityNote: 'All records live in Cloud Firestore, identity runs on Firebase Auth, sensitive payloads are sealed with AES-256-GCM, and every action chains in SHA-256.',
  },
  roles: {
    owner: 'Owner',
    manager: 'Manager',
    accountant: 'Accountant',
    cashier: 'Cashier',
    stock_manager: 'Stock Manager',
    auditor: 'Auditor',
  },
  paymentMethods: {
    cash: 'Cash (RWF)',
    mtn_momo: 'MTN MoMo',
    airtel_money: 'Airtel Money',
    card: 'Bank Card',
    bank_transfer: 'Bank Transfer',
    credit: 'Customer Credit',
  },
  taxCategories: {
    B_VAT_18: 'B - VAT 18%',
    A_EXEMPT: 'A - Exempt (0%)',
    C_ZERO: 'C - Zero-Rated (0%)',
  },
  common: {
    search: 'Search...',
    add: 'Add',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    exportCsv: 'Export CSV',
    print: 'Print Receipt',
    reason: 'Reason',
    status: 'Status',
    date: 'Date',
    actor: 'Actor',
    actions: 'Actions',
    amount: 'Amount (RWF)',
    branch: 'Branch',
    loading: 'Loading...',
    noData: 'No records found.',
    confirm: 'Confirm',
    total: 'Total',
    subtotal: 'Subtotal (Excl. VAT)',
    discount: 'Discount',
    vat: 'VAT (18%)',
    rwf: 'RWF',
    verified: 'Verified',
    accessDenied: 'Your role does not have permission to view or perform this action.',
  },
  overview: {
    title: 'Business Overview',
    subtitle: 'Server-verified operational metrics synchronized in Africa/Kigali time.',
    grossSales: 'Gross Sales',
    netSales: 'Net Sales',
    grossProfit: 'Gross Profit',
    vatCollected: 'VAT Collected (18%)',
    operatingExpenses: 'Operating Expenses',
    netOperatingIncome: 'Net Operating Income',
    stockValuation: 'Stock Valuation (Cost)',
    lowStockItems: 'Low Stock Alerts',
    customerCredit: 'Outstanding Credit',
    paymentBreakdown: 'Payment Method Totals',
    recentSales: 'Recent Fiscal Sales',
    lowStockAlert: 'Items Requiring Reorder',
  },
  pos: {
    title: 'Point of Sale (POS)',
    searchPlaceholder: 'Search by product name, SKU, or barcode...',
    allCategories: 'All Categories',
    inStock: 'In Stock',
    outOfStock: 'Out of Stock',
    cartTitle: 'Active Cart',
    emptyCart: 'Select a product to begin a transaction.',
    selectCustomer: 'Customer',
    walkInCustomer: 'Walk-in Customer (No TIN)',
    paymentMethod: 'Payment Method',
    paymentRef: 'Payment Reference (MoMo / Txn ID)',
    discountLabel: 'Discount (RWF)',
    completeSale: 'Finalize Sale & Issue EBM',
    completing: 'Finalizing...',
    receiptTitle: 'EBM v2.1 Fiscal Receipt',
    ebmFiscalInfo: 'RRA EBM Fiscal Signature',
    sdcId: 'SDC ID',
    mrcCode: 'MRC Code',
    receiptSig: 'Receipt Signature',
    cisDate: 'CIS Time (Kigali)',
    newSale: 'Start New Sale',
    qty: 'Qty',
    unitPrice: 'Unit Price',
  },
  ebm: {
    title: 'EBM Rwanda & Tax Compliance',
    subtitle: 'Monitor signed fiscal receipts, VAT 18% breakdown, RRA VSDC/SDC credentials, and X/Z reconciliation.',
    modeBanner: 'Notice: Running in Sandbox Simulation mode. Connect authorized RRA production credentials and SDC certificates before live tax submission.',
    modeBannerProduction: 'Authorized RRA EBM v2.1 credentials and SDC certificate fingerprint are verified and active. New sales seal under Verified Production compliance.',
    sandboxTitle: 'EBM v2.1 Sandbox / Simulation Mode',
    productionTitle: 'EBM v2.1 Production Verified',
    connectCredentialsBtn: 'Connect RRA Credentials & Activate Production',
    manageCredentialsBtn: 'Update / Rotate RRA Credentials',
    switchToSandboxBtn: 'Switch to Sandbox',
    activateProductionBtn: 'Activate Production',
    ownerOnlyHint: 'Only the Business Owner can authorize RRA production credentials.',
    readinessTitle: 'RRA Production Readiness Checklist',
    modalTitle: 'Connect RRA EBM v2.1 Production Credentials & SDC Certificate',
    modalSubtitle: 'Enter your RRA Taxpayer TIN, SDC ID, MRC, RRA Branch Code, and SDC/VSDC certificate serial. Server verification binds a SHA-256 fingerprint without storing raw keys in Firestore.',
    tinLabel: 'RRA Taxpayer TIN',
    sdcIdLabel: 'RRA SDC ID',
    mrcLabel: 'MRC Code',
    branchCodeLabel: 'RRA Branch Code',
    receiptPrefixLabel: 'Receipt Prefix',
    certSerialLabel: 'SDC / VSDC Certificate Serial or Initialization Key',
    certSerialHint: 'Raw certificate material is digested server-side into a SHA-256 fingerprint; private secrets are never stored in client-readable Firestore documents.',
    useStandardPreset: 'Fill Kigali RRA Format',
    verifyAndActivateBtn: 'Verify & Activate Production EBM',
    verifyingBtn: 'Verifying on cloud server...',
    statusProduction: 'Production Verified',
    statusSandbox: 'Sandbox',
    statusQueuedOffline: 'Offline Queued',
    taxpayerTin: 'Taxpayer TIN',
    sdcStatus: 'SDC Status',
    vatSummary: 'VAT & Tax Category Breakdown',
    exemptSales: 'Exempt Sales (A-EX)',
    taxableSales: 'Taxable Sales (B-18%)',
    vat18Amount: 'VAT Output (18%)',
    zeroRatedSales: 'Zero-Rated Sales (C)',
    fiscalReceiptsTable: 'EBM Signed Receipts Ledger',
    zReport: 'Export Z-Report (CSV)',
  },
  audit: {
    title: 'Audit Trails & Cryptographic Security',
    subtitle: 'Append-only SHA-256 hash-chained ledger, AES-256-GCM encrypted metadata vault, and RBAC matrix.',
    verifyChain: 'Verify Ledger Integrity',
    verifying: 'Verifying...',
    chainValid: 'Audit ledger integrity verified (SHA-256 hash chain 100% intact)',
    chainBroken: 'Tampering detected in audit hash chain!',
    totalEntries: 'Verified Entries',
    encryptionStatus: 'AES-256-GCM & scrypt Protection',
    rbacMatrix: 'Role-Based Access Control Matrix',
    filterByAction: 'Filter by action',
    allActions: 'All Actions',
    exportAuditJson: 'Export Audit Report (CSV)',
    cipherPreview: 'Encrypted Payload (AES-256-GCM)',
    prevHash: 'Previous Hash',
    entryHash: 'Entry Hash',
  },
  posTax: {
    breakdownTitle: 'Rwanda Tax & Local Levy Breakdown',
    exemptA: 'A-EX (Exempt 0%)',
    exemptATip: 'RRA tax-exempt essential goods (e.g., milk, wheat flour, staple rice). Zero VAT applied.',
    taxableB: 'B-18% (Net Taxable Base)',
    taxableBTip: 'Base value of standard-rated items excluding 18% VAT.',
    zeroC: 'C-0% (Zero-Rated)',
    zeroCTip: 'Zero-rated supplies such as clean energy solar hardware or exports (0% VAT).',
    vat18: 'Rwanda VAT (18%)',
    vat18Tip: 'Standard RRA EBM v2.1 Value Added Tax (18%). Extracted as Total × 18 ÷ 118 when tax-inclusive.',
    localLevy: 'Local District Levy',
    localLevyTip: 'Decentralized district/municipal levy (hygiene, market trade, or hospitality) calculated on net base.',
    localLevySelector: 'Local Levy Rate',
    amountTendered: 'Cash Tendered (RWF)',
    changeDue: 'Change Due',
    exactAmount: 'Exact',
    taxModeInclusive: 'Tax Inclusive',
    taxModeExclusive: 'Tax Exclusive',
    shortcutHint: 'Press "/" or F2 for instant barcode search',
  },
  riskAi: {
    title: 'Cloud Risk Handler & AI Problem Solver',
    subtitle: 'Proactive cloud detection and Gemini AI resolution for inventory, cash variance, pricing, and EBM compliance.',
    openAssistant: 'AI Problem Solver',
    askPlaceholder: 'Ask about VAT 18%, local levies, stock alerts, or any system issue in Kinyarwanda or English...',
    send: 'Ask AI',
    analyzeWithAi: 'Analyze & Solve with AI',
    analyzing: 'AI analyzing...',
    markResolved: 'Mark Resolved',
    reopen: 'Reopen Case',
    criticalRisks: 'Critical Risks',
    highRisks: 'High Risks',
    totalExposure: 'Total Exposure',
    noRisksTitle: 'No Active Risks Detected',
    noRisksDesc: 'Stock levels, EBM fiscal receipts, cash sessions, and SHA-256 ledger integrity look healthy.',
    aiHelperTitle: 'SMS Rwanda AI Problem Solver',
    aiHelperSubtitle: 'Instant cloud guidance for errors, RRA VAT 18% math, and business risk mitigation.',
  },
  network: {
    syncedShort: 'Synced',
    syncedFull: 'Cloud Synced',
    offlineShort: 'Offline',
    offlineFull: 'Offline · Local Cache',
    syncingShort: 'Syncing',
    pendingShort: 'Pending',
    errorShort: 'Sync Retry',
    queuedLabel: 'Queued',
    statusOnlineTitle: 'Online — Connected to Cloud Firestore',
    statusOfflineTitle: 'Offline Mode — Resilient Local Operation',
    localCacheLabel: 'Fast Local Storage (IndexedDB)',
    localCacheActive: 'Active (Instant Load)',
    queueCountLabel: 'Offline POS Queue',
    lastSyncedLabel: 'Last Cloud Sync (Kigali)',
    neverSynced: 'Not synced yet',
    syncNow: 'Sync Queue Now',
    syncingNow: 'Syncing to Cloud...',
    offlineHint: 'POS checkouts continue seamlessly without internet. Queued receipts automatically seal with RRA EBM once connection returns.',
    ariaLabel: 'Network and cloud sync status',
  },
  pwa: {
    installBtn: 'Install App',
    installShort: 'Install',
    iosTitle: 'Install SMS Rwanda on Home Screen',
    iosSubtitle: 'Run as a full-screen mobile app with instant startup and offline POS resilience.',
    iosStep1: '1. Tap the Share button in Safari.',
    iosStep2: '2. Scroll down and tap "Add to Home Screen".',
    iosStep3: '3. Tap "Add" to launch SMS Rwanda from your home screen.',
    mobileTitle: 'Install SMS Rwanda on Your Phone',
    mobileStep1: '1. Open the app URL directly in mobile Chrome (Android) or Safari (iPhone/iPad).',
    mobileStep2: '2. Tap browser menu (⋮) → "Install app" or "Add to Home screen".',
    mobileStep3: '3. Launch from your Home Screen with full offline POS & IndexedDB queuing.',
    gotIt: 'Got It',
  },
  ebmWizard: {
    title: 'RRA SDC Certificate & API Vault Configuration Wizard',
    subtitle: '4-step guided workflow to bind your RRA TIN, SDC ID, MRC, API credentials, and VSDC/SDC certificate inside an AES-256-GCM owner-only vault.',
    openWizardBtn: 'Open SDC Certificate Wizard',
    closeWizardBtn: 'Hide Wizard',
    vaultTitle: 'Owner-Only Encrypted RRA SDC Vault (AES-256-GCM)',
    vaultDesc: 'API keys, device secrets, and certificate passphrases are encrypted server-side and isolated inside a dedicated owner-only Firestore subcollection.',
    vaultSealed: 'Sealed with AES-256-GCM',
    vaultUnprovisioned: 'Not Provisioned',
    vaultRevoked: 'Revoked',
    revokeBtn: 'Revoke Vault Credentials',
    revokeConfirm: 'Revoke stored RRA credentials and revert to Sandbox simulation?',
    revokeCancel: 'Keep Active',
    revokeConfirmYes: 'Yes, Revoke Vault',
    step1Title: '1. Taxpayer & VSDC Endpoint',
    step2Title: '2. SDC / MRC Binding',
    step3Title: '3. API Credentials & Certificate',
    step4Title: '4. Live Test & Activate',
    deviceTypeLabel: 'EBM v2.1 Integration Mode',
    vsdcCloudLabel: 'RRA Cloud VSDC Gateway (HTTPS)',
    vsdcCloudHint: 'Direct cloud-to-cloud fiscal signing over encrypted HTTPS endpoint.',
    hardwareSdcLabel: 'Local Hardware SDC / LAN Controller',
    hardwareSdcHint: 'Connects to an on-premise SDC or local bridge (HTTPS or localhost).',
    endpointUrlLabel: 'RRA VSDC / SDC Gateway URL',
    endpointUrlHint: 'Must use https:// for cloud gateways (http://localhost allowed for local SDC).',
    apiKeyLabel: 'RRA VSDC API Key / Client ID',
    apiSecretLabel: 'RRA API Secret / Device Initialization Key',
    certPassphraseLabel: 'Certificate Passphrase (Optional)',
    certFileLabel: 'Load Certificate File (.pem, .crt, .p12, .pfx)',
    certFileHint: 'Computed locally in your browser via Web Crypto SHA-256 before verification.',
    certFingerprintLabel: 'Certificate SHA-256 Fingerprint',
    fillDemoPreset: 'Fill Kigali RRA Preset',
    nextStep: 'Next Step',
    prevStep: 'Back',
    runHandshakeBtn: 'Run Live EBM Handshake Test',
    runningHandshake: 'Testing EBM signature...',
    handshakeSuccess: 'Handshake passed: EBM v2.1 signature generated and AES-256-GCM vault sealed.',
    saveAndActivateBtn: 'Seal Vault & Activate Production',
    savingVaultBtn: 'Sealing vault & activating...',
    sampleSigLabel: 'Sample EBM Signature',
    sampleQrLabel: 'Sample QR Payload',
  },
  navGroups: {
    commerce: 'Commerce',
    operations: 'Operations',
    governance: 'Compliance & Control',
  },
  quickJump: {
    buttonLabel: 'Quick Jump',
    placeholder: 'Jump to page, product SKU, receipt #, or customer...',
    noResults: 'No matching destinations or records.',
    viewsHeading: 'Views',
    productsHeading: 'Products',
    salesHeading: 'Receipts',
    customersHeading: 'Customers',
  },
  posExtra: {
    holdCart: 'Hold Cart',
    heldOrders: 'Held Carts',
    recallCart: 'Recall',
    deleteHeld: 'Discard',
    inCart: 'In cart',
    shortcutCheckout: 'Ctrl+Enter to finalize',
  },
  pagination: {
    showing: 'Showing',
    of: 'of',
    prev: 'Previous',
    next: 'Next',
    page: 'Page',
  },
  posAdvanced: {
    scanBarcodeBtn: 'Scan Barcode',
    scannerTitle: 'Live Camera Barcode Scanner',
    scannerSubtitle: 'Point your rear camera at a product barcode or QR label to add it instantly to the cart.',
    scannerUnsupported: 'Live BarcodeDetector camera scanning is unavailable in this browser. Enter or scan barcode below.',
    scannerPermissionDenied: 'Camera access was denied. Enable camera permissions or enter the barcode manually below.',
    scannerLooking: 'Scanning for barcode...',
    scannerDetected: 'Detected barcode:',
    scannerManualLabel: 'Or Enter Barcode / SKU Manually',
    scannerManualPlaceholder: 'e.g. 6001234567890 or SKU...',
    scannerApplyManual: 'Add to Cart',
    scannerTorchOn: 'Torch Off',
    scannerTorchOff: 'Torch On',
    quickFavoritesTitle: 'Branch Top Sellers',
    quickFavoritesHint: 'One-tap fast add',
    paymentModeSingle: 'Single Tender',
    paymentModeSplit: 'Split Payment',
    addSplitRow: '+ Add Tender',
    splitRemainingDue: 'Remaining Due',
    splitBalanced: 'Exact Balance Met',
    splitOverpaidCashChange: 'Cash Change Due',
    splitCreditRequiresCustomer: 'Select a customer before assigning any amount to Credit.',
    splitInvalidNonCashOverpay: 'Non-cash tenders (MoMo, Card, Bank, Credit) cannot exceed total payable.',
    thermalStandard: 'Standard',
    thermal80mm: '80mm Thermal',
    thermal58mm: '58mm Thermal',
    copyReceiptText: 'Copy Text',
    copiedReceiptText: 'Copied',
    shareReceipt: 'Share',
    whatsappShare: 'WhatsApp',
    splitBreakdownLabel: 'Split Payment Breakdown',
    creditNotesSection: 'Issued EBM Credit Notes',
    returnAction: 'Return',
    partialReturnTitle: 'Partial Item Return & EBM Credit Note',
    partialReturnDesc: 'Select item quantities to return. Stock is restored to branch inventory and VAT is adjusted proportionally.',
    returnQtyCol: 'Return Qty',
    remainingCol: 'Returnable',
    refundMethodLabel: 'Refund Method',
    returnReasonPlaceholder: 'e.g. Damaged packaging / Customer exchange',
    submitCreditNote: 'Issue EBM Credit Note',
    submittingCreditNote: 'Issuing Credit Note...',
    estimatedRefund: 'Total Refund Amount',
    fullyReturnedLabel: 'Fully Returned',
    zReportBtn: 'Z-Report',
    zReportTitle: 'End-of-Shift Z-Report Reconciliation',
    zReportPeriod: 'Shift Window',
    zReportTenderBreakdown: 'Tender Breakdown (Incl. Split Payments)',
    zReportCashDrawer: 'Cash Drawer Reconciliation',
    zReportVoidedCount: 'Voided Receipts',
    zReportReturnsCount: 'Credit Notes Issued',
    zReportCashRefunds: 'Cash Refunds Paid Out',
    zReportPrint: 'Print Z-Report',
  },
};

export function getTranslations(lang: Language): Translations {
  return lang === 'rw' ? rw : en;
}
