# Status and next steps (stage 2)

## Done in stage 2 (tested)
- **Bug fixes to stage 1:** amount regex matched a literal backslash (every amount was rejected);
  `autoprefixer` was missing so `next build` failed; Supabase cookie callbacks had implicit `any` types.
- **Migration `0002_accounting_core.sql`:** profile-on-signup trigger; `create_organization` (owner membership,
  fiscal year + monthly periods, starter chart); member management RPCs with last-owner protection;
  atomic `create_journal_draft`, `post_journal_entry` (period, balance in transaction *and* base currency,
  postable accounts, required counterparty), `reverse_journal_entry`, `close_period` / `reopen_period`;
  immutability triggers on posted journals/lines and append-only audit log (apply even to the service role);
  audit triggers; direct writes to journals/audit/memberships revoked; report functions
  (`trial_balance`, `income_statement`, `balance_sheet`).
- **App (`src/app/o/[orgId]/…`):** organization onboarding, dashboard, chart of accounts, parties, journal list /
  new / detail (post, delete draft, reverse), general ledger with running balance, trial balance,
  income statement, balance sheet, fiscal periods (close/reopen), members & roles.
- **Tests:** `npm run test:db` spins up a throwaway PostgreSQL, applies all migrations and runs
  `supabase/tests/01_core_tests.sql` (tenant isolation, roles, invariants, immutability, reversal,
  period close, FX base balancing, report balancing). `npm run typecheck` and `npm run build` pass.

## Done in stage 3 (migration `0003`, tested in `supabase/tests/02_stage3_tests.sql`)
- **Draft editing:** `update_journal_draft` + `/journal/[id]/edit` (posted entries stay immutable).
- **Cash accounts:** `chart_of_accounts.is_cash` (starter 1010/1020/1030 flagged automatically).
- **Cash-flow statement (direct method):** `cash_flow`, `cash_balance`, page `/reports/cash-flow`; reconciles to cash balance.
  Sections come from starter-chart code ranges, not a statutory mapping.
- **Fiscal-year closing:** `close_fiscal_year` posts a closing entry (revenue/expense -> retained earnings 5020), closes
  all periods and the year; `reopen_fiscal_year` reverses it. `income_statement` ignores closing entries so year results stay visible.
- **Exports:** CSV (UTF-8 BOM, opens in Excel) for trial balance, income statement, balance sheet, cash flow, journal;
  PDF via the browser's print dialog (print stylesheet hides navigation).

## NOT done — do not represent as finished
- Official Mongolian chart of accounts / statutory forms (the seeded chart is a **starter**, not official).
- Statement-line mapping (statutory forms), indirect-method cash flow, FX revaluation / gain-loss postings.
- Invoicing, receivable/payable allocation and aging, bank/cash vouchers and reconciliation.
- Inventory costing, fixed-asset depreciation runs, payroll calculation, VAT/CIT/PIT/social-insurance reports,
  e-invoice (ebarimt) integration.
- Attachments, native .xlsx/PDF generation, UI tests (Playwright).
- Production hardening: MFA, backups, rate limiting, monitoring, independent security review,
  and sign-off by a qualified Mongolian accountant.

## Run locally
1. `cp .env.example .env.local`, fill Supabase URL + anon key (service-role key stays server-only).
2. Apply `supabase/migrations/*.sql` with the Supabase CLI (`supabase db push`).
3. Enable Email+Password auth, `npm install`, `npm run dev`, sign up, create an organization.
