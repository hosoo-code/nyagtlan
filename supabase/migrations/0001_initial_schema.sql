-- ARHAT ACCOUNTING — Foundation schema
-- PostgreSQL / Supabase migration
-- Apply to a NEW Supabase project after reviewing the README.
-- Monetary values use NUMERIC, never FLOAT/REAL.
-- General ledger is derived from POSTED journal_lines; it is not duplicated.

begin;

create extension if not exists pgcrypto;

create type public.membership_role as enum ('owner', 'admin', 'accountant', 'operator', 'viewer');
create type public.account_type as enum ('asset', 'liability', 'equity', 'revenue', 'expense');
create type public.normal_balance as enum ('debit', 'credit');
create type public.journal_status as enum ('draft', 'posted', 'reversed', 'void');
create type public.period_status as enum ('open', 'closed');
create type public.party_type as enum ('customer', 'supplier', 'both');
create type public.document_status as enum ('draft', 'issued', 'partially_paid', 'paid', 'cancelled');
create type public.cash_flow_type as enum ('operating', 'investing', 'financing', 'non_cash');

-- ---------- Tenant / identity ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  display_name text not null,
  registration_number text,
  tax_registration_number text,
  base_currency char(3) not null default 'MNT',
  country_code char(2) not null default 'MN',
  timezone text not null default 'Asia/Ulaanbaatar',
  address text,
  phone text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.membership_role not null default 'viewer',
  is_active boolean not null default true,
  invited_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  unique (id, organization_id)
);

-- ---------- Accounting calendar ----------
create table public.fiscal_years (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  unique (id, organization_id),
  unique (organization_id, name)
);

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  fiscal_year_id uuid not null,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  status public.period_status not null default 'open',
  closed_at timestamptz,
  closed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (fiscal_year_id, organization_id)
    references public.fiscal_years(id, organization_id),
  check (ends_on >= starts_on),
  unique (id, organization_id),
  unique (organization_id, fiscal_year_id, name)
);

-- ---------- Chart of accounts ----------
create table public.account_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  account_type public.account_type not null,
  normal_balance public.normal_balance not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, code)
);

create table public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid,
  parent_account_id uuid,
  code text not null,
  name text not null,
  account_type public.account_type not null,
  normal_balance public.normal_balance not null,
  is_header boolean not null default false,
  allow_posting boolean not null default true,
  is_active boolean not null default true,
  requires_party boolean not null default false,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, organization_id)
    references public.account_categories(id, organization_id),
  foreign key (parent_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  unique (id, organization_id),
  unique (organization_id, code),
  check (not (is_header and allow_posting))
);

-- ---------- Parties / dimensions ----------
create table public.parties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  party_code text not null,
  party_type public.party_type not null,
  name text not null,
  registration_number text,
  tax_number text,
  phone text,
  email text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, party_code)
);

create table public.cost_centers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  is_active boolean not null default true,
  unique (id, organization_id),
  unique (organization_id, code)
);

-- ---------- Journals / double-entry ledger ----------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_id uuid not null,
  journal_number text not null,
  entry_date date not null,
  description text not null,
  source_module text not null default 'manual',
  source_id uuid,
  status public.journal_status not null default 'draft',
  currency char(3) not null default 'MNT',
  exchange_rate numeric(20,8) not null default 1,
  created_by uuid references public.profiles(id),
  posted_by uuid references public.profiles(id),
  posted_at timestamptz,
  reverses_entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (period_id, organization_id)
    references public.accounting_periods(id, organization_id),
  foreign key (reverses_entry_id) references public.journal_entries(id),
  unique (id, organization_id),
  unique (organization_id, journal_number),
  check (exchange_rate > 0)
);

create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  journal_entry_id uuid not null,
  line_number integer not null,
  account_id uuid not null,
  party_id uuid,
  cost_center_id uuid,
  description text,
  debit numeric(20,2) not null default 0,
  credit numeric(20,2) not null default 0,
  base_debit numeric(20,2) not null default 0,
  base_credit numeric(20,2) not null default 0,
  created_at timestamptz not null default now(),
  foreign key (journal_entry_id, organization_id)
    references public.journal_entries(id, organization_id) on delete cascade,
  foreign key (account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  foreign key (party_id, organization_id)
    references public.parties(id, organization_id),
  foreign key (cost_center_id, organization_id)
    references public.cost_centers(id, organization_id),
  unique (journal_entry_id, line_number),
  check (debit >= 0 and credit >= 0 and base_debit >= 0 and base_credit >= 0),
  check ((debit = 0 and credit > 0) or (credit = 0 and debit > 0)),
  check ((base_debit = 0 and base_credit > 0) or (base_credit = 0 and base_debit > 0))
);

create index journal_entries_org_date_idx
  on public.journal_entries (organization_id, entry_date, status);
create index journal_lines_account_idx
  on public.journal_lines (organization_id, account_id);
create index journal_lines_entry_idx
  on public.journal_lines (journal_entry_id, line_number);

-- ---------- Cash / bank ----------
create table public.cash_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid not null,
  name text not null,
  account_kind text not null check (account_kind in ('cash', 'bank')),
  bank_name text,
  bank_account_number text,
  currency char(3) not null default 'MNT',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  unique (id, organization_id)
);

-- ---------- Sales / purchases / inventory ----------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_number text not null,
  party_id uuid not null,
  document_kind text not null check (document_kind in ('sales', 'purchase')),
  status public.document_status not null default 'draft',
  issue_date date not null,
  due_date date,
  currency char(3) not null default 'MNT',
  subtotal numeric(20,2) not null default 0,
  tax_total numeric(20,2) not null default 0,
  total numeric(20,2) not null default 0,
  paid_total numeric(20,2) not null default 0,
  journal_entry_id uuid,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (party_id, organization_id)
    references public.parties(id, organization_id),
  foreign key (journal_entry_id, organization_id)
    references public.journal_entries(id, organization_id),
  unique (organization_id, invoice_number),
  check (subtotal >= 0 and tax_total >= 0 and total >= 0 and paid_total >= 0)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sku text,
  name text not null,
  unit_name text not null default 'ш',
  item_type text not null default 'stock' check (item_type in ('stock', 'service')),
  inventory_account_id uuid,
  revenue_account_id uuid,
  expense_account_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (inventory_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  foreign key (revenue_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  foreign key (expense_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  unique (id, organization_id),
  unique (organization_id, sku)
);

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  address text,
  is_active boolean not null default true,
  unique (id, organization_id),
  unique (organization_id, code)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null,
  warehouse_id uuid not null,
  movement_date date not null,
  movement_type text not null check (movement_type in ('opening', 'receipt', 'issue', 'transfer_in', 'transfer_out', 'adjustment')),
  quantity numeric(20,4) not null,
  unit_cost numeric(20,4) not null default 0,
  source_reference text,
  journal_entry_id uuid,
  created_at timestamptz not null default now(),
  foreign key (product_id, organization_id)
    references public.products(id, organization_id),
  foreign key (warehouse_id, organization_id)
    references public.warehouses(id, organization_id),
  foreign key (journal_entry_id, organization_id)
    references public.journal_entries(id, organization_id),
  check (quantity > 0 and unit_cost >= 0)
);

-- ---------- Tax / fixed assets / payroll foundations ----------
create table public.tax_codes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  rate numeric(9,6) not null default 0,
  tax_kind text not null,
  is_active boolean not null default true,
  unique (id, organization_id),
  unique (organization_id, code),
  check (rate >= 0)
);

create table public.fixed_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  asset_code text not null,
  name text not null,
  acquisition_date date not null,
  acquisition_cost numeric(20,2) not null,
  residual_value numeric(20,2) not null default 0,
  useful_life_months integer not null,
  asset_account_id uuid not null,
  accumulated_depreciation_account_id uuid not null,
  depreciation_expense_account_id uuid not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (asset_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  foreign key (accumulated_depreciation_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  foreign key (depreciation_expense_account_id, organization_id)
    references public.chart_of_accounts(id, organization_id),
  unique (organization_id, asset_code),
  check (acquisition_cost >= 0 and residual_value >= 0 and useful_life_months > 0)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_code text not null,
  full_name text not null,
  hired_on date,
  terminated_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, organization_id),
  unique (organization_id, employee_code)
);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_id uuid not null,
  run_number text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'posted', 'cancelled')),
  total_gross numeric(20,2) not null default 0,
  total_deductions numeric(20,2) not null default 0,
  total_net numeric(20,2) not null default 0,
  journal_entry_id uuid,
  created_at timestamptz not null default now(),
  foreign key (period_id, organization_id)
    references public.accounting_periods(id, organization_id),
  foreign key (journal_entry_id, organization_id)
    references public.journal_entries(id, organization_id),
  unique (organization_id, run_number)
);

-- ---------- Audit ----------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references public.profiles(id),
  action text not null,
  table_name text not null,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

-- ---------- Helpers / RLS ----------
create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = auth.uid()
      and m.is_active = true
  );
$$;

create or replace function public.has_org_role(p_org_id uuid, p_roles public.membership_role[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = auth.uid()
      and m.is_active = true
      and m.role = any(p_roles)
  );
$$;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;

create policy "members can read their organizations"
on public.organizations for select
using (public.is_org_member(id));

create policy "users can read own profile"
on public.profiles for select
using (id = auth.uid());

create policy "users can update own profile"
on public.profiles for update
using (id = auth.uid())
with check (id = auth.uid());

create policy "members can read organization members"
on public.organization_members for select
using (public.is_org_member(organization_id));

-- Enable tenant-scoped RLS on all business tables.
do $$
declare t text;
begin
  foreach t in array array[
    'fiscal_years','accounting_periods','account_categories','chart_of_accounts',
    'parties','cost_centers','journal_entries','journal_lines','cash_bank_accounts',
    'invoices','products','warehouses','inventory_movements','tax_codes',
    'fixed_assets','employees','payroll_runs','audit_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select using (public.is_org_member(organization_id))',
      t || '_member_select', t
    );
    execute format(
      'create policy %I on public.%I for insert with check (public.has_org_role(organization_id, array[''owner'',''admin'',''accountant'',''operator'']::public.membership_role[]))',
      t || '_staff_insert', t
    );
    execute format(
      'create policy %I on public.%I for update using (public.has_org_role(organization_id, array[''owner'',''admin'',''accountant'']::public.membership_role[])) with check (public.has_org_role(organization_id, array[''owner'',''admin'',''accountant'']::public.membership_role[]))',
      t || '_accounting_update', t
    );
    execute format(
      'create policy %I on public.%I for delete using (public.has_org_role(organization_id, array[''owner'',''admin'']::public.membership_role[]))',
      t || '_admin_delete', t
    );
  end loop;
end $$;

-- ---------- Safe posting function ----------
-- Call from a trusted server-side action/RPC after creating a draft and its lines.
-- This validates period, accounts, and balanced totals before posting.
create or replace function public.post_journal_entry(p_entry_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.journal_entries%rowtype;
  v_line_count integer;
  v_debit numeric(20,2);
  v_credit numeric(20,2);
begin
  select * into v_entry
  from public.journal_entries
  where id = p_entry_id
  for update;

  if not found then
    raise exception 'Journal entry not found';
  end if;

  if not public.has_org_role(v_entry.organization_id,
      array['owner','admin','accountant']::public.membership_role[]) then
    raise exception 'Insufficient permission to post journal entry';
  end if;

  if v_entry.status <> 'draft' then
    raise exception 'Only draft journal entries can be posted';
  end if;

  if not exists (
    select 1 from public.accounting_periods p
    where p.id = v_entry.period_id
      and p.organization_id = v_entry.organization_id
      and p.status = 'open'
      and v_entry.entry_date between p.starts_on and p.ends_on
  ) then
    raise exception 'Accounting period is closed or entry date is outside the period';
  end if;

  select count(*), coalesce(sum(debit),0), coalesce(sum(credit),0)
    into v_line_count, v_debit, v_credit
  from public.journal_lines
  where journal_entry_id = p_entry_id
    and organization_id = v_entry.organization_id;

  if v_line_count < 2 then
    raise exception 'A journal entry must contain at least two lines';
  end if;

  if v_debit <= 0 or v_credit <= 0 or v_debit <> v_credit then
    raise exception 'Journal entry is not balanced: debit %, credit %', v_debit, v_credit;
  end if;

  if exists (
    select 1
    from public.journal_lines jl
    join public.chart_of_accounts a
      on a.id = jl.account_id and a.organization_id = jl.organization_id
    where jl.journal_entry_id = p_entry_id
      and (a.is_active = false or a.allow_posting = false or a.is_header = true)
  ) then
    raise exception 'Journal entry contains an inactive or non-postable account';
  end if;

  update public.journal_entries
  set status = 'posted',
      posted_by = auth.uid(),
      posted_at = now(),
      updated_at = now()
  where id = p_entry_id;

  insert into public.audit_logs
    (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values
    (v_entry.organization_id, auth.uid(), 'post', 'journal_entries', p_entry_id,
     jsonb_build_object('status','posted','debit_total',v_debit,'credit_total',v_credit));

  return p_entry_id;
end;
$$;

revoke all on function public.post_journal_entry(uuid) from public;
grant execute on function public.post_journal_entry(uuid) to authenticated;

-- ---------- Read-only general ledger view ----------
create or replace view public.v_general_ledger
with (security_invoker = true)
as
select
  jl.organization_id,
  je.id as journal_entry_id,
  je.journal_number,
  je.entry_date,
  je.description as journal_description,
  jl.line_number,
  a.id as account_id,
  a.code as account_code,
  a.name as account_name,
  a.account_type,
  jl.party_id,
  p.name as party_name,
  jl.cost_center_id,
  jl.description as line_description,
  je.currency,
  jl.debit,
  jl.credit,
  jl.base_debit,
  jl.base_credit
from public.journal_lines jl
join public.journal_entries je
  on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
join public.chart_of_accounts a
  on a.id = jl.account_id and a.organization_id = jl.organization_id
left join public.parties p
  on p.id = jl.party_id and p.organization_id = jl.organization_id
where je.status = 'posted';

commit;
