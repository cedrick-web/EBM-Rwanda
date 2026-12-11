# 08 — Testing and Acceptance Plan

## 1. Test layers

- Unit tests: money calculations, tax helpers, permissions mapping, formatting and validation.
- Database tests: constraints, RPC transactions, RLS and tenant isolation.
- Integration tests: Supabase Auth, product queries, sale workflow, purchase receipt and Edge Function contracts.
- End-to-end tests: owner onboarding, cashier sale, stock receipt, report and refund approval.
- Security tests: RLS, secret exposure, storage access and role bypass attempts.
- Manual usability tests: cashier workflow on desktop/tablet and owner dashboard on mobile.

## 2. Critical acceptance tests

### Authentication and tenancy
- User A from Business A cannot read, update or delete Business B records even when they know a UUID.
- An unauthenticated visitor cannot read private business data.
- A removed/deactivated member loses access after the defined session revocation/refresh process.
- A user in two businesses sees only the selected/authorised business data.

### Roles
- Cashier cannot change product costs, adjust stock, invite staff or approve refunds.
- Stock manager cannot view restricted financial reports.
- Accountant can view permitted financial records but cannot post stock adjustments.
- Owner can manage business settings and members.

### Inventory and procurement
- Draft purchase does not increase stock.
- Posted goods receipt increases stock exactly once.
- Sale decreases stock exactly once.
- Return/restock creates a reversal movement with a reason.
- Stock adjustment records actor, branch and reason.
- Two concurrent sales cannot oversell the same remaining stock when negative stock is disabled.

### Sales and financial accuracy
- Server recalculates totals and rejects client-tampered prices/taxes/discounts.
- Sale header, lines, payments and stock movements commit atomically.
- A failed transaction leaves no partial records.
- Retrying an idempotency key does not create a duplicate sale.
- Gross sales, discount, tax, refund, net sales, cost of goods sold and gross profit reconcile.
- Partial payment and credit balances reconcile to their ledger.

### Files and integrations
- Another business cannot read a private file by changing object path.
- Payment callback with invalid signature is rejected.
- Duplicate callback does not duplicate payment.
- Pending payment is not treated as confirmed.
- EBM integration cannot be labelled production until approval and a successful official test are recorded.

## 3. Performance and resilience tests

- Paginated product/sales tables remain responsive with a representative pilot dataset.
- Dashboard totals match a database reconciliation query.
- Network timeout and duplicate submission are handled safely.
- PWA cache does not expose data after sign-out on a shared device.
- Offline outbox handles retry, duplicate sync, revoked access and server-side rejection.

## 4. CI pipeline

Every pull request should run:
1. Install from lockfile (`npm ci`).
2. Lint.
3. Typecheck.
4. Unit tests.
5. Database/migration checks where practical.
6. Production build.
7. Optional end-to-end smoke tests against a disposable test environment.

Block merges when required checks fail.

## 5. Release checklist

- [ ] All production tables have reviewed RLS policies.
- [ ] Tenant-isolation tests pass.
- [ ] No secrets are present in browser bundle or Git.
- [ ] Sale and stock operations are atomic and idempotent.
- [ ] Totals reconcile for sample datasets.
- [ ] Errors and audit logs are usable without exposing private data.
- [ ] Mobile/tablet flows are tested with real users.
- [ ] Backup/export and restore process is tested.
- [ ] Production domain, HTTPS, redirects and security headers are set.
- [ ] Payment/EBM statuses accurately reflect actual integration readiness.
- [ ] Support/contact and data-handling policies are published.
- [ ] Pilot owner has signed off on workflows and reports.
