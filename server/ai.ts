import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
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
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED')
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
      const delayMs = 500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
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

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: JSON.stringify(promptPayload),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Direct, clear answer addressing the user question or system problem.',
            },
            diagnosis: {
              type: Type.STRING,
              description: 'Root cause or operational explanation based on the current workspace state.',
            },
            recommendedSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 concrete, ordered action steps the user can perform right now.',
            },
            suggestedView: {
              type: Type.STRING,
              enum: [
                'overview',
                'pos',
                'sales',
                'products',
                'inventory',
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
      },
    })
  );

  const parsed = JSON.parse(response.text || '{}') as Partial<AssistantReply>;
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
    model: GEMINI_MODEL,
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

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: JSON.stringify(params),
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rootCause: {
              type: Type.STRING,
              description: 'Concise diagnosis of why this risk occurred in the business.',
            },
            immediateSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 exact steps to mitigate the risk immediately in SMS Rwanda.',
            },
            preventiveControl: {
              type: Type.STRING,
              description: 'Ongoing operational or policy control to prevent recurrence.',
            },
            impactEstimate: {
              type: Type.STRING,
              description: 'Expected fiscal, margin, or security benefit after mitigation.',
            },
          },
          required: ['rootCause', 'immediateSteps', 'preventiveControl', 'impactEstimate'],
        },
      },
    })
  );

  const parsed = JSON.parse(response.text || '{}') as Partial<AiMitigationPlan>;
  return {
    rootCause: parsed.rootCause || '',
    immediateSteps: Array.isArray(parsed.immediateSteps) ? parsed.immediateSteps : [],
    preventiveControl: parsed.preventiveControl || '',
    impactEstimate: parsed.impactEstimate || '',
    targetTab: params.risk.recommendedModule || 'riskAi',
    generatedAt: new Date().toISOString(),
    model: GEMINI_MODEL,
  };
}
