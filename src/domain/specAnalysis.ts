export interface SpecModuleAnalysis {
  code: string;
  sourceFile: string;
  titleRw: string;
  titleEn: string;
  domain: 'Architecture' | 'Security' | 'Commerce' | 'Compliance' | 'Operations';
  summaryRw: string;
  summaryEn: string;
  implementedInAppRw: string;
  implementedInAppEn: string;
  keyControls: string[];
}

export const SPEC_MODULES: SpecModuleAnalysis[] = [
  {
    code: '00-01',
    sourceFile: '00_PROJECT_OVERVIEW & 01_PRODUCT_REQUIREMENTS',
    titleRw: 'Intego y’Ubucuruzi n’Ibisabwa by’Ibanze (PRD)',
    titleEn: 'Product Vision & MVP Requirements',
    domain: 'Commerce',
    summaryRw:
      'Guhuza amagurisha ya POS, ububiko bw’ibicuruzwa, ibyaguzwe, ibikoresho, abakiriya, abagemura n’umutungo mu buryo bworoshye kandi bwizewe mu mafaranga y’u Rwanda (RWF).',
    summaryEn:
      'Unifies POS checkout, inventory ledger, purchasing, expenses, customers, suppliers, and multi-branch retail operations in RWF.',
    implementedInAppRw:
      'Ibice byose bya MVP byashyizwe hamwe muri iyi sisitemu bikora mu buryo butabangamiye umucuruzi kandi mu Kinyarwanda.',
    implementedInAppEn:
      'All core MVP retail modules are unified into a single responsive workspace with instant Kinyarwanda and English switching.',
    keyControls: ['RWF Exact Integer Arithmetic', 'Africa/Kigali Timezone', 'Multi-Branch Scope'],
  },
  {
    code: '02-03',
    sourceFile: '02_FUNCTIONAL_AND_NONFUNCTIONAL & 03_SYSTEM_ARCHITECTURE',
    titleRw: 'Imiterere ya Sisitemu n’Ibyemezo by’Ikoranabuhanga',
    titleEn: 'System Architecture & Non-Functional Rigor',
    domain: 'Architecture',
    summaryRw:
      'Seriveri yizewe niyo ibara ibiciro, imisoro, ububiko n’inyungu (never trust client totals), hamwe na idempotency ikumira kwandika inyemezabuguzi inshuro ebyiri.',
    summaryEn:
      'Server-authoritative pricing, tax calculation, stock validation, and idempotency keys eliminate duplicate transactions and client tampering.',
    implementedInAppRw:
      'Buri igurisha ryose rinyura kuri API ya Express rigenzurwa na seriveri mbere yo kubikwa no gusohora inyemezabuguzi ya EBM.',
    implementedInAppEn:
      'Every checkout executes atomically on the Express server with idempotency deduplication before committing stock and EBM records.',
    keyControls: ['Server-Authoritative Totals', 'Idempotency Keys', 'Atomic Commit Rollback'],
  },
  {
    code: '04',
    sourceFile: '04_DATABASE_AND_DATA_MODEL & schema_starter.sql',
    titleRw: 'Imiterere y’Ububiko bw’Amakuru (Ledger Data Model)',
    titleEn: 'Immutable Ledger & Relational Data Model',
    domain: 'Architecture',
    summaryRw:
      'Ububiko bw’ibicuruzwa, imyenda y’abakiriya, n’ibyagurishijwe ntibisibwa (append-only); buri mpinduka ikora inyandiko nshya igaragaza impamvu n’uwayikoze.',
    summaryEn:
      'Stock movements, customer credit, and posted sales are append-only ledgers with historical cost/price snapshots rather than mutable fields.',
    implementedInAppRw:
      'Ibitabo bya stock_movements, customer_ledger, sales na audit_logs byandikwa gusa, ntibishobora gusibwa n’abakozi.',
    implementedInAppEn:
      'Implemented append-only stock movement ledger, credit ledger, historical sale snapshots, and non-destructive product archiving.',
    keyControls: ['Append-Only Stock Ledger', 'COGS Cost Snapshots', 'Void Reversal Workflow'],
  },
  {
    code: '05',
    sourceFile: '05_SECURITY_AND_RLS',
    titleRw: 'Umutekano, Umwirondoro, na RBAC/RLS',
    titleEn: 'Authentication, Encryption & Access Control',
    domain: 'Security',
    summaryRw:
      'Icyegeranyo cy’umutekano cyahinduwe ibikorwa: amajambobanga afungishwa scrypt, session zisinywa na HMAC-SHA256, amakuru y’ibanga afungishwa AES-256-GCM, kandi buri rwego rugenzurwa ku rwego rwa seriveri.',
    summaryEn:
      'Implements scrypt password hashing, server-verified Bearer tokens, AES-256-GCM field encryption at rest, and strict server-side RBAC.',
    implementedInAppRw:
      'Umukozi w’isanduku ntashobora guhindura ibiciro, guhindura ububiko cyangwa kureba raporo z’umugenzuzi; ibyo bigenzurwa kuri seriveri.',
    implementedInAppEn:
      'Enforced across every API route and reflected in the Security & Audit Center with live RBAC verification.',
    keyControls: ['scrypt + timingSafeEqual', 'AES-256-GCM Encryption', 'Server-Side RBAC'],
  },
  {
    code: '06',
    sourceFile: '06_API_AND_INTEGRATIONS',
    titleRw: 'Imikoranire na EBM v2.1, MTN MoMo na Airtel Money',
    titleEn: 'RRA EBM v2.1, MTN MoMo & Airtel Money Protocols',
    domain: 'Compliance',
    summaryRw:
      'Inyemezabuguzi zisinywa zifite SDC ID, MRC, Receipt Signature na QR code ya RRA, hamwe no guhuza ibyangombwa bya VSDC/SDC no gukurikirana ubwishyu bwa MoMo na Airtel.',
    summaryEn:
      'Generates RRA EBM v2.1 fiscal receipts (SDC/MRC/Signature/QR) with built-in RRA production credential verification, SDC certificate binding, and Sandbox-to-Production activation.',
    implementedInAppRw:
      'Igice cya EBM & Imisoro cyemerera nyir’ubucuruzi guhuza TIN, SDC ID, MRC n’icyemezo cya VSDC, kikanerekana TVA 18%, A-EX, C-0%, na raporo za Z-Report.',
    implementedInAppEn:
      'EBM & Tax module supports live RRA credential & SDC fingerprint verification, mode switching, A-EX/B-18%/C-0% tracking, receipt signatures, and Z-Report CSV exports.',
    keyControls: ['EBM v2.1 Digital Signature', 'VAT 18% / A-EX / C-0%', 'MoMo & Airtel Tracking'],
  },
  {
    code: '07-08',
    sourceFile: '07_UI_UX_AND_USER_FLOWS & 08_TESTING_AND_ACCEPTANCE',
    titleRw: 'Imikorere yoroshye (UX), Igeragezwa n’Ikinyarwanda',
    titleEn: 'Cashier-First UX, Bilingual Support & Automated Testing',
    domain: 'Operations',
    summaryRw:
      'Umukozi w’isanduku arangiza igurisha munsi y’amasegonda 30, akabona inyemezabuguzi ako kanya, kandi amategeko yose y’imibare n’umutekano agenzurwa na unit tests.',
    summaryEn:
      'Streamlined keyboard-friendly POS checkout under 30s, bilingual Kinyarwanda/English UI, and automated unit tests for tax, margin, and hash-chain verification.',
    implementedInAppRw:
      'Sisitemu yose ikora mu Kinyarwanda ku buryo bworoshye kandi inafite uburyo bwo guhindura mu Cyongereza igihe cyose.',
    implementedInAppEn:
      'Built-in Kinyarwanda-first interface, tabular financial typography, and verified unit test suite.',
    keyControls: ['Kinyarwanda Default UI', '30s POS Checkout', 'Automated Unit Verification'],
  },
  {
    code: '09-12',
    sourceFile: '09_DEPLOYMENT, 10_ROADMAP, 11_COMPETITOR & 12_BUILD_PLAN',
    titleRw: 'Kwaguka mu Gihugu, Igenamigambi n’Icyerekezo',
    titleEn: 'National Scalability, Audit Reporting & Operational Readiness',
    domain: 'Compliance',
    summaryRw:
      'Kugira ngo ubucuruzi bw’igihugu bugire umucyo wuzuye, buri gikorwa cyose cyandikwa mu murongo wa SHA-256 Hash Chain ushobora kugenzurwa n’umugenzuzi wa RRA cyangwa nyir’ubucuruzi.',
    summaryEn:
      'Delivers complete national commerce transparency via SHA-256 hash-chained audit logs, tamper detection, and exportable compliance reports.',
    implementedInAppRw:
      'Ubugenzuzi bwose bwahujwe mu gice cya Audit & Security hamwe no kugenzura ubudahangarwa bw’igitabo mu kanya gato.',
    implementedInAppEn:
      'Combines full ledger verification, encrypted payload auditing, and exportable compliance artifacts in one dashboard.',
    keyControls: ['SHA-256 Hash-Chained Audit', 'Tamper Detection Engine', 'CSV & Print Compliance'],
  },
];
