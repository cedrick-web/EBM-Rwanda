# 01 — Product Requirements Document (PRD)

**Status:** Proposed baseline for MVP planning  
**Product:** SMS Rwanda  
**Audience:** Product owner, developer, designer, QA and AI coding assistant.

## 1. Product goal

Deliver a secure multi-tenant retail management web application that lets a Rwandan shop operate its core daily workflows from one interface. MVP success is measured by correct sales, correct inventory movements, reliable financial records and staff accountability.

## 2. MVP scope

### Must have for MVP

1. Business registration and onboarding.
2. Authentication, profiles, business membership and role permissions.
3. Branch setup (a single default branch is created during onboarding).
4. Product categories and product catalogue.
5. Supplier and customer records.
6. Inventory balance and immutable stock movement history.
7. POS: cart, sale, item quantity, discount policy, tax configuration, payment method, receipt and sale history.
8. Purchase receiving: supplier, received items, cost and stock increase.
9. Expenses.
10. Daily dashboard and reports for sales, gross margin, expenses, low stock and payment totals.
11. Activity/audit history for consequential operations.
12. CSV export for products, sales and reports.
13. Secure deployment, database migrations and automated build/test pipeline.

### Should have shortly after MVP

- Customer credit and repayments.
- Supplier balances and purchase payment tracking.
- Returns, refunds and void approvals.
- Cash sessions and opening/closing reconciliation.
- Barcode label generation and scanner input.
- Branch transfers and consolidated reporting.
- Installable PWA and robust offline sales queue.
- English/Kinyarwanda UI translations.

### Later / gated by partner access

- MTN MoMo collection API.
- Airtel Money merchant integration.
- RRA EBM/e-invoicing integration.
- Subscription billing for SMS SaaS plans.
- Gemini-powered business assistant, forecasts and anomaly explanations.
- Advanced accounting and payroll.

## 3. Out of scope for first release

- Full general ledger/accounting ERP.
- Payroll compliance and HR suite.
- Pharmacy, restaurant, manufacturing or school-specific modules.
- Autonomous AI actions that change money, stock, payment state or tax records.
- Cryptocurrency or blockchain payments.
- Public marketplace/e-commerce storefront.
- Native Android/iOS applications before the responsive PWA is validated.

## 4. Functional requirements

### FR-01 Business onboarding
- A user can create an account and verify their email.
- A new owner can create a business and its first branch.
- The business receives a default currency of RWF and timezone `Africa/Kigali`.
- The creator is assigned the `owner` role.
- Business creation must be atomic and must not allow a user to assign themselves elevated roles for an existing business.

### FR-02 Authentication and membership
- Users sign in through Supabase Auth.
- Users can belong to more than one business.
- A user selects an active business/branch when applicable.
- Deactivated memberships cannot access business data.
- There is no shared/default password and no hardcoded login bypass.

### FR-03 Roles
- Initial roles: owner, manager, accountant, cashier, stock_manager.
- All operations are checked server-side/database-side, not just hidden in the UI.
- The UI displays only actions the current user is permitted to perform.
- Sensitive actions require an appropriate role and are written to the audit log.

### FR-04 Products
- Create, edit, archive and search products.
- Product fields include name, SKU, barcode, category, unit, cost, selling price, reorder threshold and active state.
- SKU/barcode uniqueness is enforced within a business where present.
- Product prices use exact numeric/integer representation, not JavaScript floating point as the authoritative value.

### FR-05 Inventory
- All stock changes create a stock movement record with type, quantity, reason, branch, source reference, actor and timestamp.
- Sale, purchase receipt, return, damage, adjustment and branch transfer have distinct movement types.
- Stock cannot become negative unless a business owner explicitly enables a controlled policy; default is to prevent negative stock.
- Inventory balance is derived from, or transactionally maintained with, the stock movement ledger. Never update a display-only quantity without a corresponding movement record.

### FR-06 POS and sales
- Search by name, SKU or barcode.
- Add/remove items and adjust quantity.
- Show subtotal, approved discount, tax and total.
- Server/database validates product status, current price, quantity, stock and discount permission.
- Finalise the sale atomically: sale header, sale lines, payments and stock movements either all succeed or all roll back.
- Repeated requests with the same idempotency key must not create duplicate sales.
- Store the cashier identity from the authenticated session, not from a client-supplied name.
- Print or download a receipt; receipt numbering must be unique per business/branch as configured.

### FR-07 Purchases
- Create a purchase order or record a direct goods receipt.
- Receiving stock requires supplier, branch, products, received quantities and unit costs.
- Receiving creates stock movements and updates weighted/defined cost basis consistently.
- Do not increase stock merely because a draft purchase is saved.

### FR-08 Customers and suppliers
- Store useful contact information and transaction history.
- Customer credit must be represented as a ledger of charges and repayments, not only an editable balance field.
- Supplier balances must reconcile to received purchases and recorded payments.

### FR-09 Expenses and cash
- Record expense category, amount, date, payee, payment method, reference and attachment when needed.
- Cash movements are traceable to a user, branch and cash session where enabled.
- Expense totals must not be mixed with cost of goods sold in ways that distort gross profit.

### FR-10 Reporting
- Dashboard filters by today, date range, branch and business.
- Sales report separates gross sales, discounts, tax, refunds and net sales.
- Gross profit uses sale line revenue less the cost basis captured for each sold item.
- Expense report is separate from cost of goods sold.
- All reports use server-side queries/aggregations for authoritative totals.

### FR-11 Audit trail
- Record actor, business, branch, action, entity, entity ID, timestamp, request/correlation ID and safe metadata.
- Audit records are append-only for application users.
- Never put passwords, access tokens, API secrets or full payment credentials in audit metadata.

### FR-12 Settings and localisation
- Business name, contact information, logo, currency, timezone, receipt settings and configured tax settings.
- English default; Kinyarwanda translation support.
- Display date/time in `Africa/Kigali`; store timestamps as UTC.

## 5. Business rules requiring owner approval

These are configuration decisions, not assumptions to hardcode:
- Whether prices are tax-inclusive or tax-exclusive.
- Which tax rates and product tax categories apply.
- Whether negative stock is ever permitted.
- Discount limits by role.
- Whether a completed sale can be voided, refunded or corrected, and who approves it.
- Costing method: weighted average is the recommended MVP default; FIFO may be added if validated as necessary.
- Receipt number format and branch numbering rules.
- Customer credit limits, due dates and repayment treatment.

Tax settings must be reviewed with a qualified local accountant and relevant RRA guidance. Do not invent a tax rate or describe the product as EBM-certified without approval.

## 6. User stories and acceptance summaries

- As an owner, I can view business-wide sales, expenses, stock value and gross profit so I can understand the business.
- As a cashier, I can scan/search products, take payment and issue a receipt quickly.
- As a stock manager, I can receive stock and see who changed stock and why.
- As an accountant, I can export accurate date-range reports and reconcile payments.
- As a manager, I can invite staff and grant only the permissions they need.
- As a branch manager, I can see my branch without accessing another branch's restricted operational data.

## 7. MVP release gate

Do not call the MVP ready until authentication, RLS, permissions, product CRUD, purchases, atomic sales, stock ledger, calculations, audit trail, backups/export, responsive UI and the automated test suite pass. Partner integrations can remain disabled, clearly labelled as not connected, without blocking the core MVP.
