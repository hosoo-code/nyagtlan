# ARHAT ACCOUNTING — Architecture

## Product boundary
A multi-tenant accounting application. Every business record belongs to an `organization_id`.
The initial accounting source of truth is the posted double-entry journal. General ledger and
financial statements are derived from posted journal lines; do not maintain competing balances
that can drift.

## Stack
- Next.js App Router + TypeScript
- Supabase Auth + PostgreSQL
- Tailwind CSS + Recharts
- Server-side business operations in server-only services / route handlers / server actions
- SQL migrations committed to source control

## Modular monolith
Keep one deployable Next.js application, with strict module boundaries:

```text
src/
  app/                         # routes and page composition only
  modules/
    identity/                  # organizations, members, permissions
    accounting/                # chart of accounts, journals, posting, periods
    ledger/                    # general ledger and trial balance queries
    cash-bank/                 # cash and bank accounts, reconciliations
    parties/                   # customers and suppliers
    receivables-payables/       # balances, allocations, aging
    invoicing/                 # sales/purchase documents
    inventory/                 # products, warehouses, movements, costing
    fixed-assets/               # assets and depreciation
    payroll/                    # employees and payroll
    tax/                        # tax codes and tax reports
    reporting/                  # financial statements and exports
    audit/                      # audit trail
  components/                   # reusable presentation components
  lib/
    supabase/                   # browser and server clients
    auth/                       # session helpers
    money/                      # currency-safe formatting
    validation/                 # shared schemas
  types/                        # shared generated/database types
supabase/
  migrations/
  seed/
docs/
  ARCHITECTURE.md
```

## Module contract
Each module should expose:
- `types.ts`: domain types
- `schemas.ts`: input validation (e.g. Zod)
- `repository.ts`: database access; no UI logic
- `service.ts`: business rules and transactions
- `queries.ts`: read models
- `actions.ts` or `route.ts`: authenticated entry points
- `components/`: module-specific UI

Modules must not directly reach into another module's private repository. Use exported service contracts.

## Accounting invariants
1. A journal entry has at least two lines.
2. Each line is debit OR credit, never both.
3. Total debit equals total credit in transaction currency; base-currency totals must also balance.
4. Only active, postable, non-header accounts can be posted to.
5. The entry date must fall within an open accounting period.
6. Posting is atomic: validate and change status in one database transaction.
7. Posted entries are immutable. Corrections use reversal and replacement entries.
8. Every posting, reversal, period close, and privileged change is auditable.
9. Monetary amounts use PostgreSQL `NUMERIC`, not floating-point types.
10. Tenant isolation is enforced with RLS and server-side authorization, not UI hiding.

## Important implementation notes
- `v_general_ledger` is a read-only projection from posted journal lines.
- Add a proper reversal RPC before enabling reversal workflows.
- Add statement mappings (balance sheet / income statement / cash flow) before presenting statutory reports.
- Implement bank reconciliation, payment allocation, inventory costing, payroll formulas, tax calculations,
  and Mongolian regulatory forms as separate tested modules.
- Do not treat this foundation migration as a certified Mongolian statutory accounting package.
- Before production, add automated tests, backups, monitoring, rate limits, MFA for privileged users,
  and an independent review by a qualified Mongolian accountant.

## Suggested delivery order
1. Project bootstrap, Supabase clients, environment variables.
2. Organization onboarding and role permissions.
3. Chart of accounts and fiscal calendar.
4. Draft journal editor and safe posting.
5. General ledger and trial balance.
6. Balance sheet, income statement, cash flow statement.
7. Cash/bank, receivables/payables, invoicing.
8. Inventory, fixed assets, payroll, tax.
9. Exports, audit views, reconciliation, security review.
