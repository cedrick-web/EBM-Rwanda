# 05 — Security, Authentication and Row Level Security

## 1. Threats to prevent

- One shop reading another shop's records.
- Cashiers accessing manager/owner operations.
- Forged prices, discounts, totals, cashier names or payment statuses.
- Duplicate sale creation caused by retries or poor connectivity.
- Leaked API keys or secrets.
- Insecure file access.
- Unlogged stock, refund, expense or user-permission changes.
- Universal/default passwords or hardcoded JWT secrets.

## 2. Authentication

- Supabase Auth handles signup, email verification, login, password reset and session refresh.
- Create a `profiles` row for each user; do not put roles in user-editable metadata.
- Role/membership data is stored in protected database tables.
- No `2025`-style master password, default production credentials or client-side password comparison.
- Enforce reasonable password policy and rate limiting. Consider MFA for owners/managers before production.
- When removing an employee, deactivate the business membership and revoke sessions as appropriate.

## 3. RLS rules

- Enable RLS on every exposed table in `public`.
- A user can see only rows belonging to a business where they have an active membership.
- Branch users can access only permitted branches; business-wide roles may access all branches according to policy.
- `SELECT`, `INSERT`, `UPDATE` and `DELETE` policies must be designed separately where needed. An UPDATE policy needs both `USING` and `WITH CHECK`.
- `TO authenticated` alone is not authorization. Policies must include business/branch membership checks.
- Posted financial, stock and audit records should not be directly updateable/deletable by normal app users.
- Review views: views can bypass RLS by default. Use `security_invoker` where appropriate or keep sensitive views in an unexposed schema.

The SQL migration includes a starter membership helper and base tenant policies. Treat them as a starting point and add operation-specific role policies before enabling real users. RLS must be tested with at least two businesses and several roles.

## 4. Secrets and API keys

Allowed in frontend build environment:
- Supabase project URL.
- Supabase publishable key (or legacy anon key where applicable), provided RLS and grants are correctly configured.

Never in frontend or Git:
- Supabase `service_role` or secret key.
- Database password/connection string.
- Gemini API key.
- MTN MoMo subscription/API credentials.
- Airtel Money credentials.
- EBM credentials/certificates.
- Webhook signing secrets.

Keep these only in Supabase Edge Function secrets or another trusted server-side secret store. A value prefixed with `VITE_` is bundled for browser use and is not secret.

## 5. Authorization design

- UI route guards improve usability but do not secure data.
- RLS is the final row-access boundary.
- Database functions verify the current authenticated user, role and branch before posting transactions.
- Edge Functions validate JWT/session, check membership and validate every input before using privileged credentials.
- Service-role code must explicitly enforce authorization because it bypasses RLS.
- Do not trust `user_metadata` for roles or permissions. It is user-editable.

## 6. Storage security

- Use private buckets for supplier invoices, receipts/attachments and sensitive documents.
- Object paths include the business identifier and a random object ID; storage policies verify membership to that business.
- Never make confidential invoices public.
- Validate MIME type, file size and extension; generate safe filenames.
- Use signed URLs with short expiry for private downloads.
- Storage policies are separate from application table policies and must be tested independently.

## 7. Audit and monitoring

Audit these actions: sale finalisation, sale void/refund, stock adjustment, goods receipt, expense creation/edit, user invite/deactivation, role change, settings change and integration state change.

Record actor, business, branch, entity, action, timestamp, correlation ID and non-sensitive metadata. Do not record secrets or full payment credentials. Alert on repeated failed logins, denied high-risk actions and suspicious refund/stock adjustment patterns.

## 8. Required security tests

- Business A user cannot query Business B rows by guessing UUIDs.
- Branch A cashier cannot read Branch B restricted operational data.
- Cashier cannot adjust stock, change product cost or approve own refund.
- Disabled membership immediately loses data access after token/session refresh policy is applied.
- Anonymous user cannot read business data.
- No frontend bundle or public Git history contains secret keys.
- Storage object from another business cannot be read by changing its path.
- RLS tests cover read, insert, update and delete separately.

## 9. Security release gate

Do not deploy production financial data until every exposed table has RLS, policies have been reviewed, service-role access is confined to trusted server code, secrets are stored correctly and the cross-tenant tests pass. Run Supabase security advisors and review warnings before launch.
