# 00 — Project Overview

## 1. Product identity

**Working name:** SMS Rwanda  
**Category:** Retail Shop Management System / POS SaaS  
**Primary market:** Rwanda  
**Primary users:** Small and medium retail businesses, shop owners, managers, cashiers and stock controllers.

**Product promise:** Know what you sell, what stock you own, what you owe, what you earn and what your team does — from one easy-to-use system.

## 2. Problem statement

Many small retailers manage sales, stock, supplier purchases, expenses and customer debts using notebooks, spreadsheets or disconnected applications. This makes it difficult to know whether stock is correct, whether a shop is profitable, who made a change, or how the business is performing when the owner is away.

SMS Rwanda will centralise these workflows and make the information dependable. It must make routine work faster, not bury shop staff under enterprise software complexity.

## 3. Vision

Build a simple, affordable, reliable and extensible business operations platform designed around the real daily workflows of Rwandan retailers, with a path to serve multiple branches and additional African markets.

## 4. Mission

Give local retailers practical tools to digitise operations, reduce stock and cash errors, improve accountability and make evidence-based decisions.

## 5. Main objective

Help small and medium-sized businesses in Rwanda manage daily retail operations from one secure system: sales, inventory, procurement, expenses, customers, suppliers, employees and business performance.

## 6. Specific objectives

1. Digitise shop operations and reduce dependence on notebooks and disconnected spreadsheets.
2. Track stock received, sold, returned, damaged, adjusted and transferred.
3. Make checkout fast through barcode search/scanning, receipts, discounts and payment recording.
4. Improve visibility into sales, cost of goods, gross profit, expenses, cash and outstanding debts.
5. Give employees individual accounts and least-privilege permissions.
6. Maintain useful customer and supplier histories.
7. Support multiple branches under one business account.
8. Fit Rwanda's operating context: RWF, English and Kinyarwanda, local time, mobile money workflows and an approved EBM path.
9. Turn operational data into useful, explainable reports and recommendations.
10. Build a maintainable foundation that one small development team can operate.

## 7. Product principles

- **Simple before clever:** the cashier should not need training in accounting to sell a product.
- **Correctness before features:** stock, money and audit records must be dependable.
- **Secure by default:** every tenant-owned table is protected with RLS.
- **One source of truth:** Supabase Postgres is the main production database.
- **Offline gracefully:** offline mode is a planned capability, not a reason to keep unsynchronised localStorage records forever.
- **Progressive complexity:** start with one shop and add branches, integrations and AI in controlled phases.
- **Transparent AI:** suggestions include supporting facts and require human approval for consequential actions.

## 8. Target users and jobs to be done

| Persona | Main job | Needs |
|---|---|---|
| Owner | Understand and control the business | Profit, stock value, cash, debts, reports, staff activity, branches |
| Manager | Run daily shop operations | Sales oversight, stock, purchases, shift/cash control, staff permissions |
| Cashier | Serve customers quickly | Simple POS, product lookup, payment capture, receipt, return workflow |
| Stock controller | Keep inventory accurate | Receive stock, adjustments, transfers, count sheets, reorder alerts |
| Accountant | Reconcile financial activity | Expense records, payments, tax configuration, exports and audit trail |

## 9. Initial target segments

Start with small and medium retail businesses:
- Grocery shops and mini-supermarkets.
- Boutiques, clothing and cosmetics shops.
- Hardware and building-material shops.

Do not initially build specialist workflows for pharmacies, restaurants, manufacturing, schools or hotels. Extend only after the core retail product has real users and validated demand.

## 10. Success measures

Initial pilot targets to validate, not current performance claims:
- Typical cash sale can be completed in under 30 seconds after products are loaded.
- At least 98% inventory accuracy in pilot stock counts.
- No lost or duplicated transactions in offline/sync tests.
- All privileged actions are permission-checked and audited.
- A small shop can complete guided onboarding in under 20 minutes.
- 5–10 pilot shops use the system for real workflows before broad launch.
- Target 99.5% availability after production stabilisation and appropriate hosting configuration.

## 11. Competitive position

Basic POS, stock, expenses and dashboards already exist in Rwanda-focused products. SMS should compete on dependable financial and stock accuracy, approachable UX, transparent staff accountability and carefully implemented offline support — not on the longest feature list.

See `11_COMPETITOR_POSITIONING.md` for the comparison and opportunity analysis.
