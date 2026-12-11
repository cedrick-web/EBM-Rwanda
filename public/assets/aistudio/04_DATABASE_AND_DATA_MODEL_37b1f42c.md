# 04 — Database and Data Model

## 1. Database principles

Supabase provides PostgreSQL. Use Postgres as the only authoritative production database. The SQL starter at `supabase/schema_starter.sql` is a schema template for the core tenant, catalog, inventory and sales entities. Review and test it in a development project before production.

Every tenant-owned table must include `business_id`. Branch-level records also carry `branch_id`. Enforce referential integrity, unique business-scoped identifiers, non-negative quantities where applicable and exact money types.

## 2. Core entities

| Entity | Purpose | Key relationships |
|---|---|---|
| businesses | Tenant/business account | Owns branches and all business records |
| profiles | App profile for an Auth user | `id` matches `auth.users.id` |
| business_memberships | User role and business access | User belongs to one or more businesses |
| branches | Physical shop location | Belongs to a business |
| product_categories | Product grouping | Business-owned |
| products | Catalogue and price/cost defaults | Business-owned; may be shared across branches |
| suppliers | Supplier directory | Business-owned |
| customers | Customer directory | Business-owned |
| stock_movements | Immutable inventory ledger | Product, business, branch, actor and source reference |
| inventory_balances | Optional maintained balance/cache | Product + branch; must reconcile to ledger |
| sales | Posted sale header | Business, branch, cashier, customer |
| sale_items | Immutable sold-item snapshots | Sale and product |
| payments | Recorded/confirmed payment entries | Sale, provider reference, status |
| purchases | Goods receipt/purchase header | Supplier and branch |
| purchase_items | Received product/cost snapshots | Purchase and product |
| expenses | Operating expense records | Business, branch, actor |
| cash_sessions | Opening/closing cash control | Branch and cashier |
| audit_logs | Append-only activity evidence | Business, actor and entity |
| business_settings | Tax, receipt and locale configuration | One row or versioned settings per business |

## 3. Important modelling rules

### Sales

- Draft cart state is not a posted sale.
- Posted sales and sale lines are historical snapshots. Editing today's product price must not rewrite yesterday's receipt.
- Store currency code, quantity, unit price, discount, tax amount/rate/category, line total and unit cost snapshot.
- Void/refund should create a reversal/credit record and corresponding stock/payment events; do not delete posted history.

### Stock

- Stock movement is the source ledger: `purchase_receipt`, `sale`, `sale_return`, `damage`, `adjustment`, `transfer_in`, `transfer_out`.
- Positive quantity increases stock; negative quantity decreases stock. Validate the sign and source type.
- A stock adjustment requires a reason and permission.
- A maintained `inventory_balances` table is a performance projection, not a substitute for the ledger. Update it in the same DB transaction as the movement and reconcile periodically.

### Payments and debt

- Store method and state separately: cash, bank, card, mobile_money; pending, confirmed, failed, reversed, refunded.
- Provider callbacks must be authenticated/verified and idempotent.
- For a partial payment or credit sale, calculate outstanding balance from ledger entries. Avoid an editable `amount_owed` field with no history.

### Purchases and suppliers

- Draft purchase does not change inventory.
- Only goods receipt posts stock.
- Record received quantities and cost snapshots.

### Financial precision

Use `NUMERIC(14,2)` or integer minor units. Do not use floating point for persisted money. Keep tax calculation rules configurable and reviewed by a local accountant.

## 4. Suggested indexing

- `(business_id, created_at desc)` on sales, purchases, expenses and audit logs.
- `(business_id, branch_id, created_at desc)` on branch-scoped activity.
- Unique `(business_id, sku)` and `(business_id, barcode)` where value is not null.
- `(business_id, product_id, branch_id, created_at)` on stock movements.
- `(business_id, status)` on sales, purchases and payment workflows.
- Foreign key columns used in joins and RLS predicates.

## 5. Data retention and deletion

Do not cascade-delete posted financial data when a product, customer or supplier is archived. Use `archived_at` or `is_active` for catalogue records. Define a business data export and account closure policy before launch. Retention obligations must be reviewed locally.

## 6. Migration path from legacy data

1. Export old localStorage records per browser/device if there are real records; export MySQL data separately if populated.
2. Inventory duplicate products, malformed amounts, missing business IDs and conflicting customer/supplier names.
3. Define a mapping sheet from legacy fields to new columns.
4. Normalize product SKU/barcodes and money amounts.
5. Import into a staging Supabase database.
6. Reconcile counts and totals for products, sales, stock and expenses.
7. Obtain owner sign-off before importing production records.
8. Keep a read-only legacy export for audit/recovery.

Do not assume localStorage contains all shop data from all staff devices. It is local to each browser/device, so the records may be fragmented.
