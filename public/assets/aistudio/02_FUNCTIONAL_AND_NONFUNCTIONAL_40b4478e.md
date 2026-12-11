# 02 — Functional and Non-Functional Specification

## 1. Functional module map

| Module | MVP capability | Later capability |
|---|---|---|
| Dashboard | Sales, margin, expenses, low stock, recent activity | Forecasts, cross-branch trends |
| POS | Cart, search, barcode input, discount, payment, receipt | Offline checkout, customer loyalty |
| Products | Catalogue, categories, SKU/barcode, price and cost | Variants, bundles, serial/lot tracking |
| Inventory | Balances, movements, receiving and adjustments | Transfers, stock counts, reorder suggestions |
| Procurement | Suppliers and goods received | Purchase orders, supplier invoice matching |
| Customers | Profiles and sale history | Credit ledger, loyalty and messaging |
| Finance | Expenses and payment records | Cash sessions, reconciliations, supplier settlement |
| Users | Memberships and fixed roles | Custom permission sets and shift management |
| Reports | Sales, margin, expenses, stock and exports | Forecasts, custom reports and scheduled reports |
| Settings | Business, branch, currency, locale and tax settings | Per-branch policy and advanced tax mappings |
| Integrations | Manual payment recording | MoMo, Airtel Money, EBM and notifications |
| AI assistant | Not required for MVP | Read-only explanations, recommendations and forecasts |

## 2. Roles and initial permissions

| Capability | Owner | Manager | Accountant | Cashier | Stock manager |
|---|---:|---:|---:|---:|---:|
| View dashboard | All | Branch/business scope | Financial scope | Own shift/basic | Stock scope |
| Manage business settings | Yes | Limited | No | No | No |
| Invite/manage staff | Yes | Limited, owner-approved policy | No | No | No |
| Create/edit products | Yes | Yes | Read | Search only | Yes |
| Adjust stock | Yes | Yes | No | No | Yes |
| Receive purchases | Yes | Yes | Read | No | Yes |
| Process sale | Yes | Yes | No | Yes | No |
| Apply standard discount | Yes | Yes | No | Configured limit | No |
| Approve refund/void | Yes | Yes, configured | No | No | No |
| View financial reports | Yes | Yes | Yes | No | Limited stock report |
| Record expenses | Yes | Yes | Yes | No | No |
| Export sensitive reports | Yes | Yes | Yes | No | Limited |

This role matrix is a starting default. Implement explicit permission checks and document the role-to-permission mapping in code. Do not rely only on frontend route guards.

## 3. Non-functional requirements

### Security
- RLS enabled on every exposed table.
- No service-role/secret key in frontend, source control, screenshots or logs.
- All privileged server operations validate the authenticated user and business membership.
- Rate limit authentication and public webhook endpoints where supported.
- Validate all inputs on the server/DB boundary.
- Use least privilege for storage buckets, database grants and integration credentials.
- Audit privileged changes.

### Reliability and data integrity
- Sales, payments and stock updates are atomic.
- Use idempotency keys for sale finalisation and provider callbacks.
- Preserve historical sale cost, price, discount and tax snapshots.
- Financial records use exact numeric or integer minor-unit representation.
- Never hard-delete posted sales, payments or stock movements; use void/reversal records.

### Performance
- Paginate tables and search large datasets server-side.
- Add indexes for tenant IDs, branch IDs, dates, product IDs, SKUs and foreign keys.
- Keep dashboards query-efficient; use views/materialised summaries only with reviewed RLS behaviour.
- Avoid polling for live data. Use Realtime only where it adds clear value.

### Usability
- Responsive for desktop, tablet and mobile.
- POS is keyboard-friendly and scanner-friendly.
- Common tasks have short flows and visible feedback.
- Forms explain validation errors and preserve safe user input after errors.
- Use loading, empty, error and success states; never leave dead buttons.
- Use accessible contrast, labels, focus states and keyboard navigation.

### Maintainability
- TypeScript strict mode.
- Reusable domain services and typed data access.
- Shared validation schemas.
- Migrations committed to Git.
- Automated lint, typecheck, test and production build.
- No duplicated source of truth between local state, Supabase and a custom API.

### Portability and localisation
- English default with Kinyarwanda translation keys.
- RWF default; currency is configurable per business only after multi-currency requirements are defined.
- Store canonical timestamps in UTC; render in `Africa/Kigali`.
- CSV exports use explicit column labels, dates, currency and UTF-8.

### Availability and recovery
- Define backup and restore procedures before real financial data is entered.
- Test restore, not just backup creation.
- Explain which backup capabilities are included in the chosen Supabase plan; paid-plan recovery features may differ.
- Target 99.5% availability after production configuration is validated; do not promise this from a free-tier prototype.

## 4. Data and money rules

- Never use JavaScript `number` as the canonical representation of money for calculations that must be exact.
- Prefer integer cents/minor units or PostgreSQL `NUMERIC(14,2)` with explicit rounding rules.
- Capture `unit_price`, `unit_cost`, tax rate/category and discount snapshot on each sale line.
- Keep gross sales, discounts, tax, refunds, net sales, cost of goods sold, gross profit and operating expenses distinct.
- A payment attempt is not a confirmed payment. Provider status must be verified server-to-server.
- A manually recorded MoMo payment must be labelled manual and must not pretend to be provider-confirmed.

## 5. Offline requirement (post-MVP)

The PWA may cache catalogue and selected read-only data. Offline sales must be an explicit, tested feature with:
- IndexedDB for a local transaction outbox, not localStorage.
- Client-generated UUID/idempotency key per sale.
- Clear pending/synced/rejected status.
- Conflict policy for price changes, insufficient stock, revoked user access and duplicate submissions.
- Server-side revalidation at sync time.
- No offline refund, stock adjustment or privileged admin action by default.
- Visible last-sync time and unresolved sync queue.

Offline support is not complete merely because the service worker caches `index.html`.
