import { GoogleGenAI } from '@google/genai';
import type { AiMitigationPlan, Language } from '../src/domain/types';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY_MISSING: Server GEMINI_API_KEY is not configured in environment.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getAiStatus(): { model: string; configured: boolean } {
  return {
    model: GEMINI_MODEL,
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

function isTransientError(err: unknown): boolean {
  const rec = err as { statusCode?: number; status?: number; message?: string; cause?: unknown };
  if (rec?.statusCode === 503 || rec?.statusCode === 429 || rec?.status === 503 || rec?.status === 429) {
    return true;
  }
  const causeRec = rec?.cause as { statusCode?: number; status?: number } | undefined;
  if (causeRec?.statusCode === 503 || causeRec?.statusCode === 429 || causeRec?.status === 503 || causeRec?.status === 429) {
    return true;
  }
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientError(err)) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT_${timeoutMs}MS`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function createJsonInteraction(
  ai: GoogleGenAI,
  params: {
    input: string;
    systemInstruction: string;
    schema: Record<string, unknown>;
  }
): Promise<{ outputText: string; modelUsed: string }> {
  try {
    const interaction = await withRetry(
      () =>
        withTimeout(
          ai.interactions.create({
            model: GEMINI_MODEL,
            input: params.input,
            system_instruction: params.systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.schema,
            },
          }),
          14000,
          'GEMINI_PRIMARY'
        ),
      1
    );
    return {
      outputText: interaction.output_text?.trim() || '{}',
      modelUsed: GEMINI_MODEL,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    if (!isTransientError(err) && !msg.includes('_TIMEOUT_')) throw err;
    const fallbackModel = 'gemini-3.5-flash-lite';
    const interaction = await withTimeout(
      ai.interactions.create({
        model: fallbackModel,
        input: params.input,
        system_instruction: params.systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      }),
      12000,
      'GEMINI_FALLBACK'
    );
    return {
      outputText: interaction.output_text?.trim() || '{}',
      modelUsed: fallbackModel,
    };
  }
}

export interface AssistantReply {
  answer: string;
  diagnosis: string;
  recommendedSteps: string[];
  suggestedView: string;
  model: string;
}

export async function askCloudAssistant(params: {
  lang: Language;
  question: string;
  activeView?: string;
  activeError?: string | null;
  businessName?: string;
  taxMode?: string;
  localLevyRate?: number;
  ebmMode?: string;
  summary?: Record<string, unknown>;
  topRisks?: Array<{ title: string; severity: string; category: string; description: string }>;
}): Promise<AssistantReply> {
  const ai = getAiClient();
  const languageDirective =
    params.lang === 'rw'
      ? 'Respond in clear, natural, business-friendly Kinyarwanda (with accurate RRA EBM / Rwanda VAT terms).'
      : 'Respond in clear, concise, business-friendly English (with accurate RRA EBM / Rwanda VAT terms).';

  const systemInstruction = [
    'You are the cloud operations, Rwanda RRA EBM v2.1 tax compliance, and retail problem-solver advisor for SMS Rwanda POS.',
    languageDirective,
    'Help users troubleshoot system errors, understand Rwanda VAT (18% standard B-18%, A-EX exempt, C-0% zero-rated) and local district levies, protect margins, and manage cash/credit/stock risks.',
    'Always give concrete, immediately actionable steps grounded in the provided workspace context. Do not invent fake API keys or offline workarounds.',
  ].join(' ');

  const promptPayload = {
    activeView: params.activeView ?? 'overview',
    activeError: params.activeError ?? null,
    business: {
      name: params.businessName ?? 'Rwanda Business',
      taxMode: params.taxMode ?? 'inclusive',
      localLevyRatePercent: Number(((params.localLevyRate ?? 0) * 100).toFixed(2)),
      ebmMode: params.ebmMode ?? 'sandbox_simulation',
    },
    summary: params.summary ?? {},
    topRisks: params.topRisks ?? [],
    userQuestion: params.question.trim(),
  };

  const { outputText, modelUsed } = await createJsonInteraction(ai, {
    input: JSON.stringify(promptPayload),
    systemInstruction,
    schema: {
      type: 'object',
      properties: {
        answer: {
          type: 'string',
          description: 'Direct, clear answer addressing the user question or system problem.',
        },
        diagnosis: {
          type: 'string',
          description: 'Root cause or operational explanation based on the current workspace state.',
        },
        recommendedSteps: {
          type: 'array',
          items: { type: 'string' },
          description: '2 to 4 concrete, ordered action steps the user can perform right now.',
        },
        suggestedView: {
          type: 'string',
          enum: [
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
          ],
          description: 'Most relevant module tab in the app for resolving this issue.',
        },
      },
      required: ['answer', 'diagnosis', 'recommendedSteps', 'suggestedView'],
    },
  });

  const parsed = JSON.parse(outputText) as Partial<AssistantReply>;
  const legacyMap: Record<string, string> = {
    expenses: 'finance',
    reports: 'ebm',
    audit: 'auditSecurity',
    team: 'teamSettings',
  };
  const rawView = parsed.suggestedView || 'riskAi';
  return {
    answer: parsed.answer || '',
    diagnosis: parsed.diagnosis || '',
    recommendedSteps: Array.isArray(parsed.recommendedSteps) ? parsed.recommendedSteps : [],
    suggestedView: legacyMap[rawView] ?? rawView,
    model: modelUsed,
  };
}

export async function generateRiskMitigation(params: {
  lang: Language;
  risk: {
    key: string;
    category: string;
    severity: string;
    title: string;
    description: string;
    exposureRwf?: number;
    recommendedModule: string;
  };
  businessContext: {
    name: string;
    taxMode: string;
    localLevyRate: number;
    ebmMode: string;
    allowNegativeStock: boolean;
    summary?: Record<string, unknown>;
  };
}): Promise<AiMitigationPlan> {
  const ai = getAiClient();
  const languageDirective =
    params.lang === 'rw'
      ? 'Write every field in clear, practical Kinyarwanda suitable for a Rwanda shop owner or manager.'
      : 'Write every field in clear, practical English suitable for a Rwanda shop owner or manager.';

  const systemInstruction = [
    'You are an enterprise retail risk mitigation specialist for Rwanda RRA EBM v2.1 commerce.',
    languageDirective,
    'Analyze the detected operational, fiscal, inventory, pricing, cash, or credit risk and return a practical mitigation plan.',
  ].join(' ');

  const { outputText, modelUsed } = await createJsonInteraction(ai, {
    input: JSON.stringify(params),
    systemInstruction,
    schema: {
      type: 'object',
      properties: {
        rootCause: {
          type: 'string',
          description: 'Concise diagnosis of why this risk occurred in the business.',
        },
        immediateSteps: {
          type: 'array',
          items: { type: 'string' },
          description: '3 exact steps to mitigate the risk immediately in SMS Rwanda.',
        },
        preventiveControl: {
          type: 'string',
          description: 'Ongoing operational or policy control to prevent recurrence.',
        },
        impactEstimate: {
          type: 'string',
          description: 'Expected fiscal, margin, or security benefit after mitigation.',
        },
      },
      required: ['rootCause', 'immediateSteps', 'preventiveControl', 'impactEstimate'],
    },
  });

  const parsed = JSON.parse(outputText) as Partial<AiMitigationPlan>;
  return {
    rootCause: parsed.rootCause || '',
    immediateSteps: Array.isArray(parsed.immediateSteps) ? parsed.immediateSteps : [],
    preventiveControl: parsed.preventiveControl || '',
    impactEstimate: parsed.impactEstimate || '',
    targetTab: params.risk.recommendedModule || 'riskAi',
    generatedAt: new Date().toISOString(),
    model: modelUsed,
  };
}

export interface InventoryAssistantReply {
  answer: string;
  highlights: string[];
  recommendedActions: string[];
  suggestedSection:
    | 'alerts'
    | 'predictions'
    | 'performance'
    | 'expiry'
    | 'warehouses'
    | 'suppliers'
    | 'purchasing'
    | 'simulator';
  dataCaveat: string;
  model: string;
}

export async function askInventoryAssistant(params: {
  lang: Language;
  question: string;
  businessName: string;
  branchScopeLabel: string;
  inventoryDigest: Record<string, unknown>;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<InventoryAssistantReply> {
  const ai = getAiClient();
  const languageDirective =
    params.lang === 'rw'
      ? 'Respond in clear, natural, business-friendly Kinyarwanda with accurate Rwanda retail and RWF inventory terms.'
      : 'Respond in clear, concise, business-friendly English with accurate retail and RWF inventory terms.';

  const systemInstruction = [
    'You are the AI Inventory Intelligence advisor for a Rwanda retail & wholesale business.',
    languageDirective,
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using facts, quantities, SKUs, suppliers, branches, batches, and RWF figures explicitly present in the provided inventoryDigest JSON for this single business.',
    '2. NEVER invent product names, sales numbers, expiry dates, suppliers, or data from any other business.',
    '3. If the user asks about something with insufficient historical data (e.g., confidence="insufficient_data" or empty arrays), state honestly what data is still needed instead of fabricating estimates.',
    '4. Always emphasize that purchase orders and stock transfers require human review and approval—nothing executes automatically.',
  ].join(' ');

  const promptPayload = {
    businessName: params.businessName,
    branchScope: params.branchScopeLabel,
    conversationHistory: (params.history ?? []).slice(-6),
    inventoryDigest: params.inventoryDigest,
    userQuestion: params.question.trim(),
  };

  const { outputText, modelUsed } = await createJsonInteraction(ai, {
    input: JSON.stringify(promptPayload),
    systemInstruction,
    schema: {
      type: 'object',
      properties: {
        answer: {
          type: 'string',
          description: 'Clear, direct answer referencing real SKUs, quantities, RWF amounts, suppliers, or branches.',
        },
        highlights: {
          type: 'array',
          items: { type: 'string' },
          description: '2 to 5 concise factual bullets citing exact figures from inventoryDigest.',
        },
        recommendedActions: {
          type: 'array',
          items: { type: 'string' },
          description: '1 to 3 practical human-reviewed next actions.',
        },
        suggestedSection: {
          type: 'string',
          enum: [
            'alerts',
            'predictions',
            'performance',
            'expiry',
            'warehouses',
            'suppliers',
            'purchasing',
            'simulator',
          ],
          description: 'Best matching sub-section in Inventory Intelligence for the user to inspect.',
        },
        dataCaveat: {
          type: 'string',
          description: 'Honest note if any predictions have partial or insufficient sales/batch history, otherwise empty string.',
        },
      },
      required: ['answer', 'highlights', 'recommendedActions', 'suggestedSection', 'dataCaveat'],
    },
  });

  const parsed = JSON.parse(outputText) as Partial<InventoryAssistantReply>;
  return {
    answer: parsed.answer || '',
    highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
    recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions : [],
    suggestedSection: parsed.suggestedSection ?? 'alerts',
    dataCaveat: parsed.dataCaveat || '',
    model: modelUsed,
  };
}

