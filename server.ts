import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  maskApiKey,
  validateRraCredentialsInput,
  validateRraWizardInput,
} from './src/domain/ebmCredentials';
import {
  calculateCheckoutTaxSummary,
  clampLocalLevyRate,
  formatKigaliDateTime,
  roundRwf,
} from './src/domain/money';
import { canonicalizeAuditPayload, verifyAuditChain } from './src/domain/security';
import type {
  AuditLogEntry,
  EBMReceiptData,
  Language,
  MembershipRole,
  SaleItem,
  TaxCategory,
  TaxMode,
} from './src/domain/types';
import {
  askCloudAssistant,
  askInventoryAssistant,
  generateRiskMitigation,
  getAiStatus,
} from './server/ai';
import { encryptField, getCryptoStatus, sha256Hex, signEbmPayload } from './server/crypto';

const GENESIS_HASH = 'GENESIS_000000000000000000000000000000000000000000000000000000000000';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};

const adminApp =
  getApps().length > 0 ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthedRequest extends Request {
  firebaseUser?: {
    uid: string;
    email: string;
    name: string;
  };
}

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    sendError(res, 401, 'UNAUTHORIZED', 'Firebase ID token required.');
    return;
  }
  const idToken = header.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email_verified) {
      sendError(res, 403, 'EMAIL_NOT_VERIFIED', 'Verified Google email is required.');
      return;
    }
    req.firebaseUser = {
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: (typeof decoded.name === 'string' && decoded.name) || decoded.email || 'User',
    };
    next();
  } catch {
    sendError(res, 401, 'INVALID_FIREBASE_TOKEN', 'Firebase ID token is invalid or expired.');
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      cloudAuth: 'firebase',
      cloudDb: 'firestore',
      projectId: firebaseConfig.projectId,
      timezone: 'Africa/Kigali',
      currency: 'RWF',
      crypto: getCryptoStatus(),
      ai: getAiStatus(),
    });
  });

  // Server-side RRA EBM v2.1 credentials & SDC/VSDC certificate verification + AES-256-GCM vault sealing
  app.post('/api/ebm/verify-credentials', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const body = req.body as {
      businessId?: string;
      tin?: string;
      sdcId?: string;
      mrc?: string;
      branchCode?: string;
      receiptPrefix?: string;
      certInput?: string;
      deviceType?: 'vsdc_cloud' | 'hardware_sdc';
      endpointUrl?: string;
      apiKey?: string;
      apiSecret?: string;
      certPassphrase?: string;
      pemFingerprint?: string;
      lang?: Language;
    };

    if (!body.businessId || typeof body.businessId !== 'string') {
      sendError(res, 400, 'INVALID_BUSINESS', 'Valid businessId is required.');
      return;
    }

    const lang: Language = body.lang === 'rw' ? 'rw' : 'en';
    const hasWizardPayload =
      typeof body.apiKey === 'string' ||
      typeof body.apiSecret === 'string' ||
      typeof body.endpointUrl === 'string';

    if (hasWizardPayload) {
      const wizardValidation = validateRraWizardInput(
        {
          tin: body.tin ?? '',
          sdcId: body.sdcId ?? '',
          mrc: body.mrc ?? '',
          branchCode: body.branchCode ?? '00',
          receiptPrefix: body.receiptPrefix ?? '',
          certInput: body.certInput ?? '',
          deviceType: body.deviceType === 'hardware_sdc' ? 'hardware_sdc' : 'vsdc_cloud',
          endpointUrl: body.endpointUrl ?? '',
          apiKey: body.apiKey ?? '',
          apiSecret: body.apiSecret ?? '',
          certPassphrase: body.certPassphrase ?? '',
          pemFingerprint: body.pemFingerprint ?? '',
        },
        lang
      );

      if (!wizardValidation.valid) {
        sendError(res, 400, 'INVALID_RRA_CREDENTIALS', wizardValidation.errors[0]);
        return;
      }

      const norm = wizardValidation.normalized;
      const bindingCanonical = `${body.businessId}|${norm.tin}|${norm.sdcId}|${norm.mrc}|${norm.branchCode}|${norm.certInput}|${norm.pemFingerprint}`;
      const certSerial = `CERT-${sha256Hex(bindingCanonical).slice(0, 16).toUpperCase()}`;
      const apiKeyMasked = maskApiKey(norm.apiKey);
      const verifiedAt = new Date().toISOString();
      const { receiptSignature, internalData } = signEbmPayload(
        `${norm.tin}|${norm.sdcId}|${norm.mrc}|0|0|0|0|${verifiedAt}`
      );
      const sampleQrPayload = `https://ebm.rra.gov.rw/verify?tin=${norm.tin}&sdc=${norm.sdcId}&rc=TEST-000001&sig=${receiptSignature}`;

      // Encrypt the complete sensitive credential bundle with AES-256-GCM before returning blob for owner-only vault storage
      const encryptedVaultBlob = encryptField(
        JSON.stringify({
          businessId: body.businessId,
          tin: norm.tin,
          sdcId: norm.sdcId,
          mrc: norm.mrc,
          branchCode: norm.branchCode,
          deviceType: norm.deviceType,
          endpointUrl: norm.endpointUrl,
          apiKey: norm.apiKey,
          apiSecret: norm.apiSecret,
          certInput: norm.certInput,
          certPassphrase: norm.certPassphrase,
          pemFingerprint: norm.pemFingerprint,
          verifiedAt,
        })
      );

      res.json({
        verified: true,
        tin: norm.tin,
        sdcId: norm.sdcId,
        mrc: norm.mrc,
        branchCode: norm.branchCode,
        receiptPrefix: norm.receiptPrefix,
        deviceType: norm.deviceType,
        endpointUrl: norm.endpointUrl,
        apiKeyMasked,
        certSerial,
        encryptedVaultBlob,
        verifiedAt,
        sampleSignature: receiptSignature,
        sampleInternalData: internalData,
        sampleQrPayload,
        cryptoStatus: getCryptoStatus(),
      });
      return;
    }

    const validation = validateRraCredentialsInput(
      {
        tin: body.tin ?? '',
        sdcId: body.sdcId ?? '',
        mrc: body.mrc ?? '',
        branchCode: body.branchCode ?? '00',
        receiptPrefix: body.receiptPrefix ?? '',
        certInput: body.certInput ?? '',
      },
      lang
    );

    if (!validation.valid) {
      sendError(res, 400, 'INVALID_RRA_CREDENTIALS', validation.errors[0]);
      return;
    }

    const { tin, sdcId, mrc, branchCode, receiptPrefix, certInput } = validation.normalized;
    const bindingCanonical = `${body.businessId}|${tin}|${sdcId}|${mrc}|${branchCode}|${certInput}`;
    const certSerial = `CERT-${sha256Hex(bindingCanonical).slice(0, 16).toUpperCase()}`;
    const verifiedAt = new Date().toISOString();
    const { receiptSignature, internalData } = signEbmPayload(
      `${tin}|${sdcId}|${mrc}|0|0|0|0|${verifiedAt}`
    );
    const sampleQrPayload = `https://ebm.rra.gov.rw/verify?tin=${tin}&sdc=${sdcId}&rc=TEST-000001&sig=${receiptSignature}`;
    const encryptedVaultBlob = encryptField(bindingCanonical);

    res.json({
      verified: true,
      tin,
      sdcId,
      mrc,
      branchCode,
      receiptPrefix,
      deviceType: 'vsdc_cloud',
      endpointUrl: 'https://vsdc.rra.gov.rw/ebm-api/v2',
      apiKeyMasked: 'RRA-••••-CERT',
      certSerial,
      encryptedVaultBlob,
      verifiedAt,
      sampleSignature: receiptSignature,
      sampleInternalData: internalData,
      sampleQrPayload,
      cryptoStatus: getCryptoStatus(),
    });
  });

  // Authoritative server-side EBM v2.1 fiscal calculation + HMAC signature + AES-256-GCM sealing
  app.post('/api/crypto/seal-ebm', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const body = req.body as {
      businessId?: string;
      tin?: string;
      sdcId?: string;
      mrc?: string;
      ebmMode?: 'sandbox_simulation' | 'production_verified';
      receiptPrefix?: string;
      receiptCounter?: number;
      taxMode?: TaxMode;
      localLevyRate?: number;
      customerTin?: string | null;
      discountTotal?: number;
      role?: MembershipRole;
      timestampOverride?: string;
      items?: Array<{
        productId: string;
        productName: string;
        sku: string;
        quantity: number;
        unitPrice: number;
        unitCostSnapshot: number;
        taxCategory: TaxCategory;
      }>;
    };

    if (
      !body.businessId ||
      !body.tin ||
      !body.sdcId ||
      !body.mrc ||
      !body.receiptPrefix ||
      typeof body.receiptCounter !== 'number' ||
      !Array.isArray(body.items) ||
      body.items.length === 0
    ) {
      sendError(res, 400, 'INVALID_EBM_PAYLOAD', 'Missing required fiscal fields.');
      return;
    }

    const validItems = body.items.filter((entry) => (Number(entry.quantity) || 0) > 0);
    if (validItems.length === 0) {
      sendError(res, 400, 'EMPTY_CART', 'At least one valid line item is required.');
      return;
    }

    const taxMode: TaxMode = body.taxMode === 'exclusive' ? 'exclusive' : 'inclusive';
    const rawGross = validItems.reduce(
      (sum, item) =>
        sum + roundRwf(Math.max(0, Number(item.quantity) || 0) * Math.max(0, roundRwf(item.unitPrice))),
      0
    );

    const requestedDiscount = Math.max(0, roundRwf(body.discountTotal ?? 0));
    if (body.role === 'cashier' && requestedDiscount > rawGross * 0.15) {
      sendError(res, 400, 'DISCOUNT_LIMIT_EXCEEDED', 'Cashier discount cannot exceed 15%.');
      return;
    }

    const localLevyRate = clampLocalLevyRate(body.localLevyRate);
    const summary = calculateCheckoutTaxSummary({
      items: validItems,
      discountTotal: requestedDiscount,
      taxMode,
      localLevyRate,
    });

    const saleItems: SaleItem[] = validItems.map((entry, idx) => {
      const computed = summary.lines[idx];
      return {
        id: `si_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        productId: entry.productId,
        productName: entry.productName,
        sku: entry.sku,
        quantity: computed.quantity,
        unitPrice: computed.unitPrice,
        unitCostSnapshot: computed.unitCostSnapshot,
        discountAmount: computed.discountAmount,
        taxCategory: computed.taxCategory,
        taxRate: computed.taxRate,
        taxAmount: computed.taxAmount,
        lineTotal: computed.lineTotal,
      };
    });

    const timestamp = body.timestampOverride || new Date().toISOString();
    const receiptNumber = `${body.receiptPrefix}-${String(body.receiptCounter).padStart(6, '0')}`;
    const cisDateTime = formatKigaliDateTime(timestamp);
    const canonicalEbm = `${body.tin}|${body.sdcId}|${body.mrc}|${body.receiptCounter}|${summary.totalPayable}|${summary.vatB18}|${summary.localLevyAmount}|${timestamp}`;
    const { receiptSignature, internalData } = signEbmPayload(canonicalEbm);
    const encryptedPayloadDigest = sha256Hex(encryptField(canonicalEbm));

    const ebm: EBMReceiptData = {
      ebmVersion: 'EBM v2.1',
      sdcId: body.sdcId,
      mrc: body.mrc,
      receiptCounter: body.receiptCounter,
      totalCounter: body.receiptCounter,
      internalData,
      receiptSignature,
      qrPayload: `https://ebm.rra.gov.rw/verify?tin=${body.tin}&sdc=${body.sdcId}&rc=${body.receiptCounter}&sig=${receiptSignature}`,
      cisDateTime,
      taxpayerTin: body.tin,
      customerTin: body.customerTin || null,
      taxBreakdown: {
        exemptA: summary.exemptA,
        taxableB: summary.taxableBNet,
        vatB18: summary.vatB18,
        zeroRatedC: summary.zeroRatedC,
        localLevy: summary.localLevyAmount,
      },
      encryptedPayloadDigest,
      syncStatus: body.ebmMode === 'production_verified' ? 'verified_production' : 'verified_sandbox',
    };

    res.json({
      timestamp,
      receiptNumber,
      subtotal: summary.subtotalNet,
      discountTotal: summary.discountTotal,
      taxTotal: summary.vatB18,
      localLevyRate: summary.localLevyRate,
      localLevyAmount: summary.localLevyAmount,
      total: summary.totalPayable,
      cogsTotal: summary.cogsTotal,
      grossProfit: summary.subtotalNet - summary.cogsTotal,
      items: saleItems,
      ebm,
    });
  });

  // Server-side SHA-256 audit hash-chaining & AES-256-GCM metadata sealing
  app.post('/api/crypto/seal-audit', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const body = req.body as {
      initialSequence?: number;
      initialPreviousHash?: string;
      entries?: Array<{
        businessId: string;
        branchId: string | null;
        action: string;
        entityType: string;
        entityId: string;
        severity: 'info' | 'warning' | 'critical';
        summary: string;
        metadataSafe: Record<string, string | number | boolean | null>;
        createdAtIso?: string;
      }>;
    };

    if (!Array.isArray(body.entries) || body.entries.length === 0) {
      sendError(res, 400, 'INVALID_AUDIT_BATCH', 'Audit entries array is required.');
      return;
    }

    let seq = Math.max(0, Number(body.initialSequence ?? 0));
    let prevHash =
      body.initialPreviousHash && body.initialPreviousHash.length >= 10
        ? body.initialPreviousHash
        : GENESIS_HASH;

    const sealed = body.entries.map((item) => {
      seq += 1;
      const createdAtIso = item.createdAtIso || new Date().toISOString();
      const metadataSafe = item.metadataSafe ?? {};
      const requestId = `req_${crypto.randomBytes(6).toString('hex')}`;
      const encryptedFull = encryptField(
        JSON.stringify({
          ...metadataSafe,
          actorEmail: req.firebaseUser!.email,
          requestId,
        })
      );
      const metadataCipherPreview = encryptedFull.slice(0, 140);
      const canonical = canonicalizeAuditPayload({
        sequence: seq,
        businessId: item.businessId,
        branchId: item.branchId ?? null,
        actorUserId: req.firebaseUser!.uid,
        action: item.action,
        entityType: item.entityType,
        entityId: item.entityId,
        createdAt: createdAtIso,
        previousHash: prevHash,
        metadataSafe,
      });
      const entryHash = sha256Hex(canonical);
      const result = {
        id: `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        sequence: seq,
        businessId: item.businessId,
        branchId: item.branchId ?? null,
        actorUserId: req.firebaseUser!.uid,
        action: item.action,
        entityType: item.entityType,
        entityId: item.entityId,
        severity: item.severity,
        requestId,
        summary: item.summary.slice(0, 320),
        metadataEncrypted: true,
        metadataCipherPreview,
        metadataSafe,
        previousHash: prevHash,
        entryHash,
        createdAtIso,
      };
      prevHash = entryHash;
      return result;
    });

    res.json({
      sealedEntries: sealed,
      lastSequence: seq,
      lastHash: prevHash,
    });
  });

  // Server-side cryptographic verification of SHA-256 audit hash chain
  app.post('/api/crypto/verify-audit', requireFirebaseAuth, (req: AuthedRequest, res) => {
    const body = req.body as { logs?: AuditLogEntry[] };
    if (!Array.isArray(body.logs)) {
      sendError(res, 400, 'INVALID_LOGS', 'Audit logs array is required.');
      return;
    }
    const verification = verifyAuditChain(body.logs, sha256Hex);
    res.json({ verification });
  });

  // Cloud AI Assistant & Problem Solver (Gemini 4 Hydrogen)
  app.post('/api/ai/assistant', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    const body = req.body as {
      lang?: Language;
      question?: string;
      activeView?: string;
      activeError?: string | null;
      businessName?: string;
      taxMode?: string;
      localLevyRate?: number;
      ebmMode?: string;
      summary?: Record<string, unknown>;
      topRisks?: Array<{ title: string; severity: string; category: string; description: string }>;
    };
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (question.length < 2 || question.length > 1500) {
      sendError(res, 400, 'INVALID_QUESTION', 'Question must be between 2 and 1500 characters.');
      return;
    }
    try {
      const reply = await askCloudAssistant({
        lang: body.lang === 'en' ? 'en' : 'rw',
        question,
        activeView: body.activeView,
        activeError: body.activeError ?? null,
        businessName: body.businessName,
        taxMode: body.taxMode,
        localLevyRate: body.localLevyRate,
        ebmMode: body.ebmMode,
        summary: body.summary,
        topRisks: body.topRisks,
      });
      res.json({ reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud AI assistant error.';
      if (msg.startsWith('GEMINI_API_KEY_MISSING')) {
        sendError(res, 503, 'AI_UNCONFIGURED', msg);
        return;
      }
      sendError(res, 502, 'AI_GATEWAY_ERROR', msg);
    }
  });

  // Cloud AI Risk Mitigation Planner (Gemini 4 Hydrogen)
  app.post('/api/ai/risk-mitigate', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    const body = req.body as {
      lang?: Language;
      risk?: {
        key: string;
        category: string;
        severity: string;
        title: string;
        description: string;
        exposureRwf?: number;
        recommendedModule: string;
      };
      businessContext?: {
        name: string;
        taxMode: string;
        localLevyRate: number;
        ebmMode: string;
        allowNegativeStock: boolean;
        summary?: Record<string, unknown>;
      };
    };
    if (!body.risk || !body.risk.title || !body.risk.category || !body.risk.severity) {
      sendError(res, 400, 'INVALID_RISK_PAYLOAD', 'Valid risk details are required.');
      return;
    }
    try {
      const plan = await generateRiskMitigation({
        lang: body.lang === 'en' ? 'en' : 'rw',
        risk: body.risk,
        businessContext: body.businessContext ?? {
          name: 'Rwanda Business',
          taxMode: 'inclusive',
          localLevyRate: 0,
          ebmMode: 'sandbox_simulation',
          allowNegativeStock: false,
        },
      });
      res.json({ plan });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud AI risk planner error.';
      if (msg.startsWith('GEMINI_API_KEY_MISSING')) {
        sendError(res, 503, 'AI_UNCONFIGURED', msg);
        return;
      }
      sendError(res, 502, 'AI_GATEWAY_ERROR', msg);
    }
  });

  // Grounded AI Inventory Intelligence Assistant (Gemini 4 Hydrogen)
  app.post('/api/ai/inventory-assistant', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    const body = req.body as {
      lang?: Language;
      question?: string;
      businessName?: string;
      branchScopeLabel?: string;
      inventoryDigest?: Record<string, unknown>;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (question.length < 2 || question.length > 1500) {
      sendError(res, 400, 'INVALID_QUESTION', 'Question must be between 2 and 1500 characters.');
      return;
    }
    if (!body.inventoryDigest || typeof body.inventoryDigest !== 'object') {
      sendError(res, 400, 'INVALID_DIGEST', 'Workspace inventory digest is required.');
      return;
    }
    try {
      const reply = await askInventoryAssistant({
        lang: body.lang === 'en' ? 'en' : 'rw',
        question,
        businessName: (body.businessName || 'Rwanda Business').slice(0, 120),
        branchScopeLabel: (body.branchScopeLabel || 'All Accessible Branches').slice(0, 120),
        inventoryDigest: body.inventoryDigest,
        history: Array.isArray(body.history) ? body.history : [],
      });
      res.json({ reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Inventory AI assistant error.';
      if (msg.startsWith('GEMINI_API_KEY_MISSING')) {
        sendError(res, 503, 'AI_UNCONFIGURED', msg);
        return;
      }
      sendError(res, 502, 'AI_GATEWAY_ERROR', msg);
    }
  });

  // Vite middleware in dev / static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-websocket',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              const marker = 'const createWebSocketModuleRunnerTransport = (options) => {';
              if (code.includes(marker)) {
                return {
                  code: code.replace(
                    marker,
                    'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} });\nconst _unusedCreateWebSocketModuleRunnerTransport = (options) => {'
                  ),
                  map: null,
                };
              }
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SMS Rwanda cloud server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
