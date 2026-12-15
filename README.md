# ARHAT ACCOUNTING — Foundation

This starter package establishes the database foundation and architecture for a new
Next.js + Supabase accounting application.

## Included
- **Stage 2:** `supabase/migrations/0002_accounting_core.sql`, working journal/ledger/report UI and DB tests — see `docs/NEXT_STEPS.md` for exactly what is and is not implemented.
- `supabase/migrations/0001_initial_schema.sql`: initial multi-tenant schema,
  core double-entry journal, tenant-scoped RLS, journal posting validation,
  and a general-ledger view.
- `docs/ARCHITECTURE.md`: module boundaries, accounting invariants, and build order.
- `src/modules/README.md`: module implementation convention.
- `.env.example`: environment variable names only.

## Start a new project
1. Create a new Supabase project.
2. Create a new Next.js app with TypeScript and App Router.
3. Copy this `supabase/` directory into the project.
4. Review the migration with a PostgreSQL/Supabase developer and a qualified accountant.
5. Apply the migration to the new Supabase database using Supabase CLI:
   - `supabase init` (if this is a fresh local project)
   - link the project using the Supabase CLI
   - `supabase db push`
6. Generate TypeScript database types after the migration.
7. Add organization onboarding and chart-of-accounts seed data before entering transactions.

## Important security and accounting caveats
- Never expose the Supabase service-role key in browser code.
- Keep all posting operations server-side; call `post_journal_entry` only after creating
  a draft and its lines through an authenticated server-side workflow.
- The migration is a foundation, not a complete statutory accounting implementation.
- The schema contains starter tables for inventory, fixed assets, payroll and tax, but their
  business workflows and country-specific calculations still need to be implemented and tested.
- The initial RLS policies are tenant-scoped baseline policies. Review write permissions,
  invitation flows, ownership transfer, and deletion policies before production.
- A reversal workflow, statement mapping, bank reconciliation, payment allocation,
  inventory costing, payroll calculations, and Mongolian tax/statutory reporting remain
  planned modules and must not be represented as finished features.

## Environment
See `.env.example`. Use separate local, staging, and production Supabase projects.

## Next.js application scaffold
The package also includes a Next.js App Router shell, Supabase SSR clients, login page, protected dashboard, middleware, and initial journal input types/validation. See `docs/NEXT_STEPS.md`.
