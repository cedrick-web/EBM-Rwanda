# 09 — Deployment and Operations

## 1. Environments

Use separate Supabase projects for development and production. Add staging when there are regular pilot releases or multiple contributors. Never point local development or preview deploys at the production database by accident.

## 2. Local development

Prerequisites: supported Node.js LTS, Git, npm, and optionally Supabase CLI/Docker for local Supabase development.

```bash
# Clone the repository
 git clone https://github.com/cedrick-web/sms.git
 cd sms

# Create and switch to the rebuild branch
 git switch -c rebuild/supabase-v2

# Install dependencies
 npm ci

# Copy environment template
 # Windows PowerShell:
 Copy-Item .env.example .env.local

# Add Supabase development URL and publishable key to .env.local
# Then run the development server
 npm run dev
```

Use the package scripts actually present in the repo; add `lint`, `typecheck`, `test` and `build` scripts as part of the rebuild. On Windows PowerShell systems where `npm.ps1` execution is blocked, `npm.cmd` can be used.

## 3. Supabase setup

1. Create a new development project in Supabase.
2. Record project URL and publishable key.
3. Configure Auth site URL and allowed redirect URLs for local and preview environments.
4. Review `supabase/schema_starter.sql`.
5. Create a CLI migration using `supabase migration new sms_rwanda_core`, copy the reviewed starter SQL into the generated migration and apply it to development.
6. Confirm tables, indexes, constraints, grants and RLS policies.
7. Check Supabase Project Settings → API/Data API settings: new public-schema tables are not automatically exposed to the Data API by default under the current rollout. Explicitly expose only the tables the browser needs, and keep sensitive/internal schemas unexposed. SQL grants and RLS are still required; exposure is not authorization.
8. Add Storage buckets and policies when those workflows are implemented.
9. Configure Edge Function secrets only when each integration is ready.
10. Run cross-tenant/role tests before using any real records.

The SQL file in this pack is a schema starter, not a CLI-generated migration. Check the installed CLI with `supabase --help` first because CLI v3 changed command behaviour. Commit generated migration files and database types; do not make production schema edits only through the dashboard without recording a migration.

## 4. Netlify setup

1. Sign in to Netlify and choose **Add new site → Import an existing project**.
2. Connect the GitHub repository `cedrick-web/sms`.
3. Select the rebuild branch for initial preview.
4. Build command: `npm run build`.
5. Publish directory: `dist`.
6. Add environment variables in Netlify site settings, using the public Supabase URL/key only.
7. Set the production branch after preview tests pass.
8. Add a custom domain and verify HTTPS.

`netlify.toml` in this pack provides Vite build settings, SPA fallback and baseline headers. Review compatibility with the actual app before production.

## 5. Environment variables

Frontend variables in `.env.example`:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

These are public client configuration values. They are not a substitute for RLS.

Server-side secrets are configured in Supabase Edge Function secrets, not in Vite variables:
- `SUPABASE_SERVICE_ROLE_KEY` (only in trusted functions if needed)
- `GEMINI_API_KEY`
- payment credentials and webhook secrets
- EBM credentials when approved

Never set a secret with a `VITE_` prefix. Never commit `.env.local`.

## 6. Git workflow

- `main`: stable production code.
- `rebuild/supabase-v2`: main rebuild integration branch until migration is complete.
- Short-lived feature branches: `feat/products`, `feat/pos`, `fix/rls-sales`, etc.
- Pull request for every significant change.
- Require successful lint/typecheck/tests/build before merge.
- Keep small commits and review AI-generated changes before merging.

## 7. Deployment lifecycle

Feature branch → Netlify deploy preview → QA → pull request → merge to main → Netlify production deploy. Database migrations are applied deliberately and in order; do not let a frontend deploy silently mutate production schema.

## 8. Operations

- Monitor Netlify build/deploy status and Supabase database/auth/function logs.
- Review Supabase security advisors before release.
- Record application errors with a request/correlation ID.
- Monitor database size, query latency, function errors and external provider failure rates.
- Test restore and export procedures.
- Keep a rollback plan for frontend releases and database migrations.
- Document who can access production credentials.

## 9. Costs and free tiers

Use free tiers for prototyping and a small pilot where their limits are acceptable, but do not assume free tiers provide production-grade uptime, backup retention, high usage or unlimited AI. Check current pricing and limits before launch. Budget for database, storage, egress, email/SMS, domain, mobile money integration and AI inference as usage grows.
