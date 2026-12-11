import type { AuditLogEntry, AuditVerificationResult, MembershipRole, Permission } from './types';

export const ROLE_PERMISSIONS: Record<MembershipRole, Permission[]> = {
  owner: [
    'view_dashboard',
    'pos_sell',
    'pos_discount_high',
    'void_sale',
    'manage_products',
    'adjust_stock',
    'receive_purchase',
    'manage_customers',
    'manage_suppliers',
    'manage_expenses',
    'manage_cash_sessions',
    'view_financial_reports',
    'view_ebm',
    'view_audit_logs',
    'verify_security',
    'manage_team',
    'manage_settings',
    'manage_risks',
    'use_ai_assistant',
  ],
  manager: [
    'view_dashboard',
    'pos_sell',
    'pos_discount_high',
    'void_sale',
    'manage_products',
    'adjust_stock',
    'receive_purchase',
    'manage_customers',
    'manage_suppliers',
    'manage_expenses',
    'manage_cash_sessions',
    'view_financial_reports',
    'view_ebm',
    'view_audit_logs',
    'verify_security',
    'manage_risks',
    'use_ai_assistant',
  ],
  accountant: [
    'view_dashboard',
    'manage_suppliers',
    'manage_expenses',
    'manage_cash_sessions',
    'view_financial_reports',
    'view_ebm',
    'view_audit_logs',
    'manage_risks',
    'use_ai_assistant',
  ],
  cashier: [
    'view_dashboard',
    'pos_sell',
    'manage_customers',
    'manage_cash_sessions',
    'view_ebm',
    'use_ai_assistant',
  ],
  stock_manager: [
    'view_dashboard',
    'manage_products',
    'adjust_stock',
    'receive_purchase',
    'manage_suppliers',
    'manage_risks',
    'use_ai_assistant',
  ],
  auditor: [
    'view_dashboard',
    'view_financial_reports',
    'view_ebm',
    'view_audit_logs',
    'verify_security',
    'manage_risks',
    'use_ai_assistant',
  ],
};

export function hasPermission(role: MembershipRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canonicalizeAuditPayload(input: {
  sequence: number;
  businessId: string;
  branchId: string | null;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  previousHash: string;
  metadataSafe: Record<string, string | number | boolean | null>;
}): string {
  const orderedMeta: Record<string, string | number | boolean | null> = {};
  for (const key of Object.keys(input.metadataSafe).sort()) {
    orderedMeta[key] = input.metadataSafe[key];
  }
  return JSON.stringify({
    sequence: input.sequence,
    businessId: input.businessId,
    branchId: input.branchId,
    actorUserId: input.actorUserId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    createdAt: input.createdAt,
    previousHash: input.previousHash,
    metadataSafe: orderedMeta,
  });
}

export function verifyAuditChain(
  entries: AuditLogEntry[],
  hashFn: (payload: string) => string
): AuditVerificationResult {
  const sorted = [...entries].sort((a, b) => a.sequence - b.sequence);
  let expectedPrev = 'GENESIS_000000000000000000000000000000000000000000000000000000000000';
  let verifiedCount = 0;

  for (const entry of sorted) {
    if (entry.previousHash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: sorted.length,
        verifiedCount,
        brokenSequence: entry.sequence,
        checkedAt: new Date().toISOString(),
      };
    }
    const payload = canonicalizeAuditPayload({
      sequence: entry.sequence,
      businessId: entry.businessId,
      branchId: entry.branchId,
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      createdAt: entry.createdAt,
      previousHash: entry.previousHash,
      metadataSafe: entry.metadataSafe,
    });
    const recomputed = hashFn(payload);
    if (recomputed !== entry.entryHash) {
      return {
        valid: false,
        totalEntries: sorted.length,
        verifiedCount,
        brokenSequence: entry.sequence,
        checkedAt: new Date().toISOString(),
      };
    }
    expectedPrev = entry.entryHash;
    verifiedCount += 1;
  }

  return {
    valid: true,
    totalEntries: sorted.length,
    verifiedCount,
    brokenSequence: null,
    checkedAt: new Date().toISOString(),
  };
}
