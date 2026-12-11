# 06 — API Contracts and Integrations

## 1. Application data access

Use the Supabase TypeScript client from the frontend for ordinary RLS-protected reads and simple permitted writes. Generate TypeScript database types from the Supabase schema and keep them committed. Do not build an Express endpoint for every table CRUD operation; Supabase already provides a generated Data API.

Use Postgres functions/RPC for atomic, data-centric transactions. Use Supabase Edge Functions for third-party calls and any operation requiring secrets.

## 2. Core operations (logical contract)

These are application operations, not promises that the functions already exist. Implement and test them phase by phase.

| Operation | Input | Output | Boundary |
|---|---|---|---|
| `create-business` | name, address/contact, initial branch | business and owner membership IDs | Edge Function or trusted onboarding workflow |
| `invite-member` | business, email, role, optional branch | invitation status | Edge Function; owner/manager permission required |
| `finalize-sale` | business, branch, cart lines, payment instructions, idempotency key | sale ID, receipt, server totals | Atomic Postgres function/RPC; no client-calculated totals trusted |
| `void-sale` | sale ID, reason, idempotency key | reversal record | Trusted RPC; approval permission required |
| `receive-purchase` | supplier, branch, received lines, source reference | purchase ID and stock movements | Atomic Postgres function/RPC |
| `adjust-stock` | product, branch, delta, reason | movement ID and new balance | Trusted RPC; stock permission required |
| `record-expense` | branch, category, amount, method, date | expense ID | RLS-protected insert or validated RPC |
| `report-sales` | date range, branch | grouped totals | RLS-protected view/function with pagination |
| `momo-create-payment` | sale ID, phone/account token, provider | pending payment reference | Edge Function; credentials server-side |
| `momo-webhook` | provider callback payload/signature | accepted/rejected callback | Edge Function; signature verification + idempotency |
| `ebm-submit` | approved invoice payload | provider response/reference | Edge Function; only after RRA onboarding |
| `ai-business-insight` | approved report query/period | sourced summary and suggested actions | Edge Function; read-only and permission-scoped |

## 3. Error format

Return consistent application errors:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "The requested quantity is not available.",
    "requestId": "correlation-id"
  }
}
```

Never return raw SQL errors, stack traces, secret values or provider credentials to a browser.

## 4. Idempotency

Every sale finalisation, payment initiation and provider callback uses an idempotency key or stable provider transaction reference. Store the key under a unique constraint scoped to the business/operation. A retry returns the original result. This is mandatory for offline sync and webhook reliability.

## 5. MTN Mobile Money

- Start with manual payment recording in the MVP.
- When ready, register with MTN MoMo developer portal, subscribe to the relevant Collections product, provision sandbox credentials and implement request-to-pay/callback flows.
- Confirm amount, currency, transaction reference and final status server-to-server.
- Store credentials as Edge Function secrets.
- Do not mark a sale paid just because the client returned from a payment prompt.
- Test pending, successful, failed, timed-out, duplicate callback and reversed states.

Official starting points:
- https://momodeveloper.mtn.co.rw/
- https://momoapi.mtn.co.rw/

## 6. Airtel Money

- Register the application in the Airtel Africa developer portal.
- Choose the merchant/till/collection product applicable to the intended use case.
- Complete the required compliance and production onboarding.
- Implement sandbox first, then production access after approval.
- Verify callbacks and payment status server-to-server. Never store provider secrets in React.

Official starting point: https://developers.airtel.co.rw/home

## 7. RRA / EBM

EBM integration is a compliance-sensitive workstream, not a visual feature. Confirm the business's taxpayer status, the applicable RRA EBM product/version, onboarding and technical interface directly with RRA. Do not scrape private endpoints or claim certification based on another vendor's marketing.

RRA's public installation guidance describes registration and required installation steps for VAT-registered taxpayers: https://www.rra.gov.rw/fileadmin/user_upload/ebm_requirements_eng.pdf

Before implementation, obtain the current official technical documentation, sandbox/test process, credentials and explicit production approval. Keep invoice sequencing and tax mapping configurable and auditable.

## 8. AI / Gemini integration

- Use Gemini from an Edge Function or other trusted server-side runtime.
- Frontend sends a constrained task and allowed date range, not unrestricted database access.
- Edge Function checks identity and permission, fetches aggregated data under a safe policy, and sends only the minimum data required to the model.
- Treat model output as untrusted text; validate JSON schemas where structured output is requested.
- The AI assistant is read-only in early releases. It may suggest a reorder or explain a margin decline, but cannot post stock adjustments, payments, refunds or tax invoices.
- Add usage quotas, request limits, cost monitoring and clear disclosure when AI-generated insights may be incomplete.

## 9. Notifications

Email/SMS notifications are optional integrations. Use a provider only after checking Rwanda delivery coverage, pricing, sender-ID approval and consent requirements. Do not block core sales if a notification provider is unavailable.
