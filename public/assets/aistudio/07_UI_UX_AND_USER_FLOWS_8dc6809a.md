# 07 — UI/UX and User Flows

## 1. UX direction

Build a clean, fast, trustworthy retail dashboard. It should feel professional without looking like a complicated enterprise ERP. Prioritise legibility, simple actions and strong feedback over decorative charts.

### Design principles
- Desktop/tablet POS first, responsive mobile owner dashboard.
- Persistent left navigation on wide screens; compact mobile navigation.
- Clear page title, active business/branch selector and user menu.
- Use consistent spacing, typography, status colours and form patterns.
- Important numbers have labels, date ranges and definitions.
- Tables have search, filters, pagination, empty states and export controls.
- Destructive operations require confirmation and reason.
- Never show a button that does nothing. Hide or disable unavailable features with a clear explanation.
- English first, but use translation keys from day one to support Kinyarwanda.

## 2. Main navigation

1. Overview
2. Point of Sale
3. Sales
4. Products
5. Inventory
6. Purchases
7. Customers
8. Suppliers
9. Expenses
10. Reports
11. Team & access
12. Settings

Only show a nav item when the user's role can access it. However, the underlying data remains protected by RLS regardless of navigation visibility.

## 3. Main screens

### Sign in / onboarding
- Email/password login, password reset and verification.
- Create business, first branch and owner profile.
- Guided setup: shop details, currency/timezone, product import and first user invitations.

### Dashboard
- Date range and branch selector.
- Sales today, net sales, gross profit, expenses and low-stock count.
- Recent sales and activity.
- Clear separation between cash collected, sales revenue and profit.

### POS
- Fast product search and barcode input.
- Product tiles/list with price and availability.
- Cart with quantity, discount (permission controlled), line totals and payment section.
- Customer selection optional for ordinary cash sale.
- Clear pending/payment/complete states.
- Receipt preview, print/download and return path.

### Product catalogue
- Search/filter by category, active status and low stock.
- Product editor: name, SKU, barcode, category, unit, cost, price, reorder level and tax category.
- Import/export with validation and duplicate report.

### Inventory
- Product/branch on-hand view.
- Movement history and source references.
- Receive, adjust, transfer and count workflows as permissions allow.
- Adjustment requires reason and creates audit log.

### Purchases
- Supplier and branch selection.
- Item lines with received quantity and unit cost.
- Draft vs received status.
- Stock is updated only when receipt is posted.

### Customers / suppliers
- Searchable lists, profile pages and transaction history.
- Credit balance is calculated from ledger entries and shown with a breakdown.

### Expenses
- Category, amount, payee, date, payment method, reference and optional attachment.
- Editing posted expenses is audited.

### Reports
- Sales by day/product/cashier/branch.
- Gross margin and cost of goods sold.
- Expenses and operating profit view (where supported by the defined accounting model).
- Stock valuation and low-stock report.
- Date filters, CSV export and report definitions.

### Team & access
- Member list, invite status, role, branch assignment and active/inactive state.
- Show the impact of each role before applying changes.

### Settings
- Business information, branches, receipt template, locale, currency, timezone, tax configuration and integrations.
- Integration status must clearly show `Not connected`, `Sandbox`, `Pending approval` or `Production verified`.

## 4. Critical user flows

### First business setup
Sign up → verify email → create business → create default branch → configure receipt/tax settings → import products → invite staff → open dashboard.

### Cash sale
Open POS → scan/search item → confirm quantity → select payment → submit → server validates and finalises → show receipt.

### Receive stock
Purchases → new receipt → select supplier/branch → add products and quantities/costs → review → post receipt → stock ledger updates.

### Stock adjustment
Inventory → choose product/branch → enter counted change → select reason → show impact → authorised user confirms → movement and audit record created.

### Refund/void
Sales → locate sale → review original receipt → authorised user selects refund/void and reason → server creates reversal records → stock/payment states updated according to policy.

## 5. UI states

Every screen that loads data needs: loading, loaded, empty, error, permission-denied and offline/sync state where relevant. Use skeletons sparingly; keep forms usable and errors specific.

## 6. Accessibility and responsiveness

- Keyboard support for POS and forms.
- Visible focus states and semantic labels.
- Sufficient contrast for text and status badges.
- Do not use colour alone to communicate payment or stock status.
- Tables become usable cards or horizontally scrollable tables on narrow screens.
- Avoid tiny touch targets on cashier tablets.
