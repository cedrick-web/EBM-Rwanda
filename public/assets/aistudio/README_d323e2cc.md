# SMS Rwanda — Rebuild Documentation Pack

**Purpose:** A practical, developer-ready specification for rebuilding `cedrick-web/sms` as a secure, scalable retail Shop Management System for Rwandan businesses.

## Product direction

SMS Rwanda helps small and medium-sized retailers manage sales, inventory, purchasing, expenses, customers, suppliers, staff and business performance from one application. Its first release prioritises fast POS, accurate inventory, trustworthy financial records and staff accountability. Offline operation, local payment/EBM integrations and AI assistance are phased in after the core workflows are reliable.

## Chosen technology stack

| Layer | Decision | Responsibility |
|---|---|---|
| Build assistant | Google AI Studio Build mode | Scaffold, iterate and review the app using the documents in this pack |
| Source of truth | GitHub (`cedrick-web/sms`) | Version control, branches, code review and change history |
| Frontend | React + TypeScript + Vite | Responsive web application and installable PWA |
| UI | Tailwind CSS + accessible component system | Consistent screens and reusable components |
| Backend platform | Supabase | PostgreSQL, Auth, Row Level Security, Storage, Realtime and Edge Functions |
| Database | Supabase PostgreSQL | One primary database; do not keep MySQL as a parallel production database |
| Hosting | Netlify | Frontend deployment, preview deploys, custom domain and headers/rewrites |
| AI | Gemini API through a server-side function | Optional business assistant; never expose model secrets in the browser |
| Integrations | Supabase Edge Functions | Payment provider, EBM, webhooks and other secret-bearing integrations |

**Why this stack:** Supabase already provides a Postgres database and generated Data API, authentication, RLS, storage and server-side Edge Functions. A separate Express server that merely forwards CRUD requests would add complexity without adding much value. Netlify deploys Vite projects using `npm run build` and `dist`. Google AI Studio is the development assistant, not the production database or the only copy of the code.

## Read these files in order

1. `docs/00_PROJECT_OVERVIEW.md` — what we are building and why.
2. `docs/01_PRODUCT_REQUIREMENTS.md` — product requirements and MVP boundaries.
3. `docs/02_FUNCTIONAL_AND_NONFUNCTIONAL.md` — features and quality requirements.
4. `docs/03_SYSTEM_ARCHITECTURE.md` — architecture and technology decisions.
5. `docs/04_DATABASE_AND_DATA_MODEL.md` — entities and database rules.
6. `docs/05_SECURITY_AND_RLS.md` — authentication, roles, RLS and secrets.
7. `docs/06_API_AND_INTEGRATIONS.md` — application operations and external integrations.
8. `docs/07_UI_UX_AND_USER_FLOWS.md` — navigation, screens and workflows.
9. `docs/08_TESTING_AND_ACCEPTANCE.md` — test strategy and release gates.
10. `docs/09_DEPLOYMENT_AND_OPERATIONS.md` — local development, GitHub, Supabase and Netlify.
11. `docs/10_ROADMAP_AND_COMMERCIAL.md` — phased implementation and business model.
12. `docs/11_COMPETITOR_POSITIONING.md` — Rwanda market positioning.
13. `docs/12_AI_STUDIO_BUILD_PLAN.md` — how to build with Google AI Studio.
14. `prompts/GOOGLE_AI_STUDIO_MASTER_PROMPT.md` — paste this into Google AI Studio after importing the repository.
15. `prompts/PHASE_PROMPTS.md` — use one prompt at a time for controlled development.

## Existing project findings to carry into the rebuild

The earlier source review of `cedrick-web/sms` found that the frontend stores important business records in browser `localStorage`, the frontend is not consistently using the Express API, the login flow contains a universal password bypass, the JWT secret has a hardcoded fallback, password validation is not reliably hashed, and the MySQL schema file needs to be rebuilt. Treat the current application as a **legacy prototype**. Do not copy its insecure authentication or localStorage-as-database approach into the new system.

Before migration, preserve a copy of the old branch and export any real business data. Do not destroy the legacy implementation until the new system has passed acceptance tests.

## Start here

1. Create a feature branch: `rebuild/supabase-v2`.
2. Keep the old app intact on `main` or tag the last legacy release.
3. Import/open the GitHub project in Google AI Studio Build mode, or create a new Build app and import the repository.
4. Add this documentation pack to the project context.
5. Paste the master prompt. Ask AI Studio to inspect the repository and propose a file-by-file plan **before** it changes code.
6. Create a Supabase development project, generate a migration with the Supabase CLI, copy in the reviewed SQL starter and apply it to development.
7. Connect Netlify to the GitHub repository after the first verified frontend build.
8. Implement one phase at a time. Run the tests in `docs/08_TESTING_AND_ACCEPTANCE.md` after each phase.

## Important product constraints

- Currency: RWF by default. Store money as integer minor units or exact `NUMERIC`, never floating-point.
- Languages: English first, Kinyarwanda-ready from the start. Use translation keys rather than hardcoded UI strings.
- Time: store timestamps as UTC (`timestamptz`); display in `Africa/Kigali`.
- Businesses: multi-tenant from the first schema version. Every business-owned row must carry `business_id`.
- Branches: branch-aware for sales, stock and cash sessions. Shared catalog records may have no branch.
- Sales: use atomic database transactions/RPCs for sale finalisation. The browser must not be trusted to calculate final prices, tax, totals or available stock.
- Offline: implement after online workflows are correct. Use IndexedDB and an idempotent sync queue; `localStorage` is not the transaction database.
- Payments and EBM: do not claim a live integration until the provider/RRA has authorised the business, credentials and production tests.
- AI: AI may explain reports and suggest actions, but it must never silently post a sale, adjust stock, issue a refund or alter accounting records.

## Current Supabase platform note

As of November 2026, Supabase has changed the default exposure behaviour for new public-schema tables. Do not assume a newly created table is automatically reachable through the Data API. Explicitly expose only the required tables in the Supabase Data API settings, and separately apply SQL grants and RLS policies. See the current [Supabase changelog](https://supabase.com/changelog?types=breaking-change).

## Scope note

This pack is a specification and a starter schema template, not a claim that a production application has already been built, tested, certified or deployed. Review and test all SQL, RLS policies, financial rules and integrations in a non-production Supabase project first.
