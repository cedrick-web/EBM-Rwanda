# 10 — Roadmap, Delivery and Commercial Model

## 1. Delivery phases

| Phase | Focus | Definition of done |
|---|---|---|
| 0 | Repository and requirements | Legacy branch preserved, requirements approved, feature branch created |
| 1 | Foundation and design system | Vite/React structure, navigation, responsive shell, lint/typecheck/build |
| 2 | Supabase foundation | Auth, profile, business, membership, branch, migrations and RLS tests |
| 3 | Product catalogue | Categories, products, barcode/SKU, import and export |
| 4 | Inventory and suppliers | Stock ledger, movements, supplier records and receiving |
| 5 | POS and sales | Atomic sale, receipt, payments, idempotency and sale history |
| 6 | Finance and customers | Expenses, customer records, credit ledger and reports |
| 7 | Team and reporting | Role matrix, audit log, dashboards and exports |
| 8 | Offline PWA | IndexedDB outbox, sync, duplicate prevention and conflict UI |
| 9 | Rwanda integrations | MTN/Airtel sandbox and approved EBM workflow |
| 10 | AI intelligence | Read-only Gemini insights with permission and usage control |
| 11 | Pilot and commercial launch | 5–10 pilot shops, training, support, metrics and pricing validation |

## 2. MVP order

Build in this order: auth/multi-tenancy → products → inventory ledger → purchases → POS/sale finalisation → customers/suppliers → expenses → reports → audit. This order creates the data foundation before dashboards and AI.

## 3. Initial commercial hypothesis

Possible monthly tiers to validate through interviews and pilot willingness-to-pay:

| Plan | Initial price hypothesis | Intended customer |
|---|---:|---|
| Free | 0 RWF | Very small shop / evaluation |
| Starter | 10,000 RWF | One small shop with core POS and stock |
| Business | 20,000 RWF | Growing shop with more users and reporting |
| Professional | 40,000 RWF | Larger shop or multiple branches |
| Enterprise | Custom | Multi-branch and integration needs |

These figures are hypotheses, not validated prices. Validate willingness to pay, onboarding cost, support burden, retention and competitor pricing before commercial launch.

## 4. Possible revenue streams

- Monthly or annual SaaS subscriptions.
- Paid onboarding and data migration.
- Additional branch/user tiers.
- Premium reports and integrations.
- Training and support packages.

Do not charge transaction fees until payment-provider contracts and settlement responsibilities are understood.

## 5. First customer acquisition

- Interview at least 10 retail shop owners in the target area.
- Observe how they record sales, purchases, debts, returns and stock counts.
- Recruit 5–10 pilot shops with different shop sizes.
- Offer onboarding in exchange for structured feedback and permission to measure usability.
- Track weekly active shops, completed sales, stock adjustments, support tickets and retention.
- Ask why a shop stops using the product; do not assume feature requests explain churn.

## 6. Product metrics

- Activation: percentage of new shops adding products and completing first sale.
- Time to first value: time from signup to first successful sale.
- Weekly active businesses.
- Sales processed per active business.
- Inventory discrepancy rate.
- Failed/duplicate transaction rate.
- Support tickets per active business.
- 30-day and 90-day retention.
- Paid conversion and monthly recurring revenue after charging begins.

## 7. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Incorrect profit/tax calculations | Critical | Accountant review, test cases, exact money and historical snapshots |
| Tenant data leakage | Critical | RLS, membership policies, penetration-style tests |
| Duplicate/lost sales | Critical | Atomic DB transactions, idempotency and offline sync tests |
| Integration approvals take time | Medium/high | Manual payment workflow first; keep integrations gated |
| Scope creep into full ERP | High | Protect MVP boundaries and use evidence-based prioritisation |
| Poor network conditions | High | Offline roadmap with explicit safe sync policy |
| Free tier limitations | Medium | Monitor limits and cost; budget before production scale |
| Low willingness to pay | High | Interview and pilot before pricing/marketing investment |
