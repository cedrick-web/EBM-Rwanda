# 12 — Google AI Studio Build Plan

## 1. Correct role for Google AI Studio

Use Google AI Studio Build mode as an AI-assisted development environment to scaffold and iteratively edit the application. Use GitHub as the canonical repository and Netlify/Supabase as the production platform selected for this project.

Do not assume an AI-generated project is secure, tested or production-ready. Review every generated change, especially database policies, payment logic, authentication and environment variables.

## 2. Recommended workflow

1. Open Google AI Studio Build mode: https://aistudio.google.com/.
2. Import the existing GitHub repository where supported, or create a new Build app and import the repository through the import-from-GitHub flow.
3. Work on the dedicated rebuild branch, not the live production branch.
4. Add this documentation pack to the project context. If AI Studio accepts a set of files, include all docs and the SQL schema starter; otherwise start with README, PRD, architecture, security and the master prompt.
5. Paste `prompts/GOOGLE_AI_STUDIO_MASTER_PROMPT.md`.
6. First ask it to inspect files and return a plan. Do not allow it to rewrite the entire repository in one generation.
7. Implement one phase from `prompts/PHASE_PROMPTS.md` at a time.
8. Ask the agent to list changed files, explain decisions and give commands/tests to run after every phase.
9. Review the diff, run tests locally and push commits to GitHub.
10. Connect GitHub to Netlify and use deploy previews for QA.

## 3. Build order for the AI coding assistant

- Pass 1: repository audit and migration plan only.
- Pass 2: Vite/React project structure, design system and navigation shell.
- Pass 3: Supabase client, Auth, profiles, businesses, memberships, branches and RLS.
- Pass 4: products/categories and suppliers/customers.
- Pass 5: stock movement ledger and purchase receiving.
- Pass 6: sale finalisation RPC, POS and receipts.
- Pass 7: expenses, payments, reports and audit logs.
- Pass 8: security, integration and E2E tests.
- Pass 9: PWA/offline support.
- Pass 10: integrations and AI features only after core product stability.

## 4. Rules for AI-generated code

- Keep TypeScript strict; avoid `any` unless justified and documented.
- Do not add another database or backend framework without a written ADR.
- Do not reintroduce localStorage as the authoritative business data store.
- Never expose service-role keys, Gemini keys or payment credentials in browser code.
- Never invent an EBM API or claim integration approval.
- Do not trust totals, roles, stock quantities or payment status from the frontend.
- Do not directly mutate posted financial/stock history.
- Never use fake data as if it were a real business record in production.
- Every visible button must work or be clearly disabled/labelled as planned.
- Do not silently remove existing features; map each existing feature to keep, rebuild, defer or remove with a reason.
- Update docs and tests when a requirement changes.

## 5. Useful reference documentation

- Google AI Studio: https://aistudio.google.com/
- Supabase React quickstart: https://supabase.com/docs/guides/getting-started/quickstarts/reactjs
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Edge Functions: https://supabase.com/docs/guides/functions
- Netlify Vite: https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/
- Netlify environment variables: https://docs.netlify.com/build/environment-variables/get-started/
- MTN MoMo: https://momodeveloper.mtn.co.rw/
- Airtel developer portal: https://developers.airtel.co.rw/home
- RRA EBM installation guidance: https://www.rra.gov.rw/fileadmin/user_upload/ebm_requirements_eng.pdf

## 6. Final rule

The coding assistant must not claim a phase is complete until it provides: changed-file summary, test commands, test results (or clearly stated unrun tests), known limitations and the next acceptance criteria.
