# Controlled prompts for Google AI Studio

Use these one at a time. Do not paste all phases into one request.

## Phase 0 — Audit only

Inspect the entire `cedrick-web/sms` repository. Do not edit files. Compare the actual repository against the SMS Rwanda documents. Return the architecture, feature inventory, risks, current scripts, migration/data concerns, proposed folder structure and exact first implementation plan. Map every existing feature to KEEP, REBUILD, DEFER or REMOVE.

## Phase 1 — Frontend foundation

Implement the application shell only: React + TypeScript + Vite, strict TypeScript, Tailwind, reusable accessible components, responsive sidebar/navigation, top business/branch selector, route structure, loading/empty/error states, English translation keys and Kinyarwanda locale scaffolding. Do not use fake business data as production data. Keep Supabase integration for the next phase unless a minimal client setup is needed. Run lint, typecheck, tests and build.

## Phase 2 — Supabase foundation and security

Integrate Supabase using environment variables. Implement sign-up, sign-in, sign-out, password reset, user profile, business onboarding, business memberships, branch selection and initial roles. Review and adapt the migration SQL. Enable RLS on every exposed table. Add tenant-isolation tests for two businesses and role tests. Never expose the service-role key. Do not proceed if RLS cannot be demonstrated.

## Phase 3 — Product catalogue

Implement categories and products with business-scoped SKU/barcode uniqueness, exact prices/costs, search, filters, pagination, validation, archive instead of destructive deletion, CSV import preview and export. Include branch-independent shared catalogue rules. Test that another business cannot access these records.

## Phase 4 — Inventory and receiving

Implement stock movement ledger, branch stock balance, suppliers and goods receiving. Every stock change must create an auditable movement. Draft purchases do not change stock. Posting a receipt is atomic and idempotent. Block negative stock by default. Add concurrency and reconciliation tests.

## Phase 5 — POS and sales

Implement cashier-first POS. Build trusted atomic sale finalisation in Postgres RPC or a carefully validated Edge Function. Server recalculates totals, validates price/discount/tax/stock and takes cashier identity from the authenticated session. Sale, lines, payments and stock movement commit together. Add idempotency, receipt number, sale history and negative/tampered input tests.

## Phase 6 — Customers, expenses and finance

Implement customers, supplier balances as ledger-derived values, customer credit/repayment ledger, expenses, payment states and cash tracking where specified. Separate revenue, discounts, tax, refunds, cost of goods sold, gross profit and operating expenses. Add reconciliation tests; do not use client totals.

## Phase 7 — Reporting, audit and exports

Implement date/branch filters, sales reports, product performance, gross margin, expenses, stock valuation, low stock and audit history. Secure views/functions against RLS bypass. Add CSV export. Reconcile every dashboard KPI with database test fixtures.

## Phase 8 — PWA and offline support

Implement installable PWA and then offline behaviour. Cache only necessary app shell/catalogue data. Use IndexedDB for a transaction outbox and idempotency IDs. Define conflict/rejection UX. Do not store auth secrets or use localStorage as the authoritative database. Test duplicate sync, revoked users, price changes and stale stock.

## Phase 9 — Rwanda payment and EBM integrations

Implement MTN MoMo and Airtel Money only after sandbox credentials and official onboarding. Implement signed/verified callbacks, idempotency and reconciliation. For EBM, wait for the correct official RRA technical documentation, taxpayer onboarding, testing and explicit production approval. Do not invent endpoints or claim certification. Use Edge Functions and secrets.

## Phase 10 — AI assistant

Add a read-only Gemini-powered business assistant behind a server-side Edge Function. It may answer questions from permitted aggregate reports and suggest reorder actions with supporting figures. It cannot write sales, stock, payments, refunds, user permissions or tax records. Add rate limits, usage tracking, structured output validation and clear AI disclaimers.

## Phase 11 — Pilot and launch readiness

Run the complete acceptance checklist. Prepare onboarding guide, admin guide, backup/restore runbook, support process and pilot feedback form. Test with 5–10 shops before broad release. Fix critical data/security defects before adding new features.
