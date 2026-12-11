# SMS Rwanda Cloud Firestore Security Specification

## 1. Data Invariants
1. **Verified Cloud Identity**: Every read/write requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Tenant Isolation (Master Gate)**: Every document under `/businesses/{businessId}/...` is accessible ONLY if the caller holds an active membership doc in `/businesses/{businessId}/members/{uid}` (or is the business `ownerUid` or bootstrapped admin `iramuzijohn@gmail.com`).
3. **Immutable Ledgers**: `stockMovements`, `customerLedger`, and `auditLogs` are strictly append-only (`allow update, delete: if false;`).
4. **Terminal Sale Locking**: `sales` documents cannot be modified after creation except for a single state transition from `paid`/`posted` to `voided` by an `owner` or `manager`.
5. **PII Isolation**: `/users/{userId}/private/{docId}` is readable/writable ONLY by `request.auth.uid == userId` or the verified bootstrap admin.
6. **Temporal & Key Strictness**: All writes enforce `createdAt == request.time` on create, `updatedAt == request.time` on update, immutable `businessId`/`createdAt`/`ownerUid`, and strict field allowlisting (`hasAll` / `hasOnly` / `affectedKeys().hasOnly(...)`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/businesses/biz_1/sales/sale_1`.
2. Unverified email user (`email_verified: false`) attempting to create a business.
3. Cross-tenant access: authenticated user of `biz_1` attempting to list `/businesses/biz_2/products`.
4. Shadow field injection on `/businesses/biz_1/products/p1` adding `"isVerified": true`.
5. Privilege escalation: cashier updating `/businesses/biz_1/members/{uid}` to set `role: "owner"`.
6. Timestamp spoofing: creating a sale with client-backdated `createdAt` instead of `request.time`.
7. Audit tampering: attempting `update` or `delete` on `/businesses/biz_1/auditLogs/aud_1`.
8. Stock ledger rewrite: attempting `update` on `/businesses/biz_1/stockMovements/mov_1`.
9. Path variable poisoning: creating `/businesses/biz_1/products/bad..id` or 200-char ID.
10. Double-void or price-tampering on a `voided` sale document.
11. Cashier attempting to void a sale (only `owner` or `manager` allowed).
12. Non-owner reading `/users/other_uid/private/info`.
