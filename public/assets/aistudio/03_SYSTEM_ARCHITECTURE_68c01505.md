# 03 — System Architecture and Technology Decisions

## 1. Architecture decision

Use a managed, serverless-first architecture for the first product release:

```text
User browser / installable PWA
        |
        | React + TypeScript + Vite
        | Supabase publishable key + user session
        v
Supabase Auth  ---- issues authenticated identity/JWT
        |
        v
Supabase Data API + PostgreSQL + RLS
        |                 |
        |                 +-- Storage (private files, logos, receipts/attachments)
        |                 +-- Realtime (only selected live screens)
        |                 +-- SQL functions/RPC (atomic data operations)
        |
        +---- Supabase Edge Functions (secrets, webhooks, external APIs, AI proxy)

GitHub: source control and review
Netlify: build and host the Vite frontend, preview deploys and SPA rewrites
Google AI Studio: AI-assisted app generation and iterative coding, not runtime database
```

## 2. Technology choices

| Technology | Use | Reason |
|---|---|---|
| React | UI library | Existing project uses React; reusable component ecosystem |
| TypeScript | Application language | Safer refactoring and typed domain models |
| Vite | Build tool | Simple fast frontend build; Netlify supports it directly |
| Tailwind CSS | Styling | Consistent responsive UI without a large custom CSS system |
| Supabase PostgreSQL | Primary database | Relational data, transactions, constraints, generated API |
| Supabase Auth | Identity/session | Managed user identity and JWT integration |
| Supabase RLS | Tenant isolation | Enforces row access at the database boundary |
| Supabase Storage | Files | Private object storage with policy control |
| Supabase Edge Functions | Trusted server logic | Secret-bearing integrations and webhooks |
| Netlify | Frontend hosting/CI | Git-connected builds, previews, SPA routes and environment variables |
| GitHub | Version control | Source of truth and change review |
| Gemini API | Optional AI | Business report explanations and recommendations after data quality is proven |

## 3. What happens to the current Express/MySQL code?

The current project has an Express/MySQL backend, but the chosen rebuild uses Supabase Postgres. Do not run both as competing primary databases. That creates duplicated auth, validation, deployment, migrations and data consistency problems.

Recommended migration:
1. Preserve the old code on `main` or a tagged legacy branch.
2. Create `rebuild/supabase-v2`.
3. Inventory existing tables and export real data if any exists.
4. Create the Supabase schema and test migrations in a development project.
5. Import cleaned data into Postgres, mapping old IDs to new UUIDs where needed.
6. Rebuild frontend data access against typed Supabase clients.
7. Remove the old Express server only after all required behaviours have been replaced and tested.

Keep a separate Node/Express service only if a later requirement genuinely needs a long-running process, protocol, library or workload that Supabase Edge Functions cannot support. Do not keep it merely because it already exists.

## 4. Where business logic belongs

- **React client:** presentation, navigation, form state, optimistic UX and safe read operations.
- **PostgreSQL constraints/triggers/functions:** data invariants, atomic sale finalisation, stock updates, sequence generation and ledger operations.
- **RLS:** which business/branch rows a signed-in user can access.
- **Supabase Edge Functions:** external payment calls, EBM calls, provider callbacks, email/SMS, AI model calls and privileged onboarding actions.
- **Netlify:** static frontend build/hosting, deploy previews and redirects/headers. Do not copy all CRUD endpoints into Netlify Functions.

Never trust a price, tax amount, cashier name, stock balance or payment-success state supplied by the browser.

## 5. Multi-tenant model

- `businesses` is the tenant root.
- `business_memberships` maps Supabase Auth users to businesses and roles.
- `branches` belongs to a business.
- Business-owned records carry `business_id`; branch-specific records also carry `branch_id`.
- RLS limits every query to active memberships and allowed branch scope.
- Business IDs sent from the client are only selectors, never proof of permission.

## 6. Data flow: completing a sale

1. Cashier signs in with Supabase Auth and selects a permitted branch.
2. UI loads products and prices visible under RLS.
3. Cashier builds a cart. Client totals are estimates for display only.
4. Client sends the cart, branch and unique idempotency key to a trusted `finalize-sale` database RPC or Edge Function.
5. Server/database verifies session, membership, role, branch, product status, price, discount, tax policy and stock.
6. One database transaction creates the sale, sale lines, payment records and stock movements and updates any maintained balance.
7. Transaction commits or fully rolls back.
8. Client receives the saved sale ID, server-calculated totals and receipt number.
9. Audit event is retained. Duplicate idempotency requests return the original result rather than creating another sale.

## 7. Realtime and caching

Use Realtime selectively for active POS stock notifications or a manager dashboard if a live update is demonstrably useful. Do not subscribe to every table by default. Use query invalidation and controlled refresh for most screens.

Use browser memory for temporary UI state. Use IndexedDB only for the planned offline cache/outbox. Supabase remains authoritative.

## 8. Scalability principles

- Index tenant and branch keys on all large tables.
- Paginate historical tables.
- Keep transactions short and avoid external HTTP requests inside database transactions.
- Process payment/EBM calls asynchronously through idempotent Edge Function workflows.
- Store large files in Storage, not byte arrays in Postgres.
- Use database query plans and observability before adding caching infrastructure.
- Start with one production Supabase project and separate development/production environments; add staging as the team and risk level justify it.

## 9. Architecture decision records

- ADR-001: Supabase Postgres replaces MySQL as the only primary production database.
- ADR-002: Netlify hosts the Vite frontend; it is not the main business API.
- ADR-003: Google AI Studio assists development; GitHub remains the canonical code repository.
- ADR-004: Business isolation is enforced by Postgres RLS, not frontend filtering.
- ADR-005: Payments and tax integrations remain disabled until real provider approval and end-to-end verification.
