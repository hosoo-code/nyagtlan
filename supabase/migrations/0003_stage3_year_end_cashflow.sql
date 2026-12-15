-- Stage 3: draft editing, cash-account flag, cash-flow report, fiscal-year closing.
-- Management-report level only: NOT a certified statutory implementation.
begin;

-- ---------- Cash accounts ----------
alter table public.chart_of_accounts add column if not exists is_cash boolean not null default false;
update public.chart_of_accounts set is_cash = true
 where code in ('1010','1020','1030') and account_type = 'asset' and not is_header;
alter table public.chart_of_accounts drop constraint if exists chart_cash_only_postable_asset;
alter table public.chart_of_accounts add constraint chart_cash_only_postable_asset
  check (not is_cash or (account_type = 'asset' and not is_header));

-- Accounts seeded from the starter chart (codes 1010/1020/1030) are cash accounts automatically.
create or replace function public._flag_starter_cash_account()
returns trigger language plpgsql as $$
begin
  if new.code in ('1010','1020','1030') and new.account_type = 'asset' and not new.is_header then
    new.is_cash := true;
  end if;
  return new;
end $$;
drop trigger if exists chart_of_accounts_cash_flag on public.chart_of_accounts;
create trigger chart_of_accounts_cash_flag before insert on public.chart_of_accounts
  for each row execute function public._flag_starter_cash_account();

-- ---------- Edit a draft journal ----------
create or replace function public.update_journal_draft(
  p_entry uuid, p_period uuid, p_entry_date date, p_description text,
  p_currency char(3), p_exchange_rate numeric, p_lines jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_org uuid; v_status public.journal_status; v_el jsonb; v_n int;
  v_d numeric(20,2); v_c numeric(20,2); v_bd numeric(20,2); v_bc numeric(20,2);
  v_base char(3); v_rate numeric;
begin
  select organization_id, status into v_org, v_status from public.journal_entries where id = p_entry for update;
  if not found then raise exception 'Journal entry not found'; end if;
  if not public.has_org_role(v_org, array['owner','admin','accountant','operator']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if v_status <> 'draft' then raise exception 'Only draft entries can be edited'; end if;
  if length(trim(coalesce(p_description,''))) = 0 then raise exception 'Description is required'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 2 then
    raise exception 'A journal entry must contain at least two lines';
  end if;
  select base_currency into v_base from public.organizations where id = v_org;
  v_rate := case when upper(p_currency) = v_base then 1 else coalesce(p_exchange_rate, 0) end;
  if v_rate <= 0 then raise exception 'Exchange rate must be positive'; end if;
  if not exists (select 1 from public.accounting_periods
                 where id = p_period and organization_id = v_org and p_entry_date between starts_on and ends_on) then
    raise exception 'Entry date is outside the selected accounting period';
  end if;

  delete from public.journal_lines where journal_entry_id = p_entry;
  update public.journal_entries
     set period_id = p_period, entry_date = p_entry_date, description = trim(p_description),
         currency = upper(p_currency), exchange_rate = v_rate, updated_at = now()
   where id = p_entry;

  v_n := 0;
  for v_el in select * from jsonb_array_elements(p_lines) loop
    v_n := v_n + 1;
    v_d := coalesce(nullif(v_el->>'debit','')::numeric, 0);
    v_c := coalesce(nullif(v_el->>'credit','')::numeric, 0);
    v_bd := coalesce(nullif(v_el->>'base_debit','')::numeric, round(v_d * v_rate, 2));
    v_bc := coalesce(nullif(v_el->>'base_credit','')::numeric, round(v_c * v_rate, 2));
    insert into public.journal_lines
      (organization_id, journal_entry_id, line_number, account_id, party_id, cost_center_id,
       description, debit, credit, base_debit, base_credit)
    values (v_org, p_entry, v_n, (v_el->>'account_id')::uuid,
            nullif(v_el->>'party_id','')::uuid, nullif(v_el->>'cost_center_id','')::uuid,
            nullif(v_el->>'description',''), v_d, v_c, v_bd, v_bc);
  end loop;

  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values (v_org, auth.uid(), 'update_draft', 'journal_entries', p_entry, jsonb_build_object('lines', v_n));
end $$;

-- ---------- Income statement must ignore year-end closing entries (and their reversals) ----------
create or replace function public.income_statement(p_org uuid, p_from date, p_to date)
returns table (account_id uuid, account_code text, account_name text, account_type public.account_type, amount numeric)
language sql stable security invoker set search_path = public as $$
  select a.id, a.code, a.name, a.account_type,
    sum(case when a.account_type = 'revenue' then jl.base_credit - jl.base_debit
             else jl.base_debit - jl.base_credit end)
  from public.journal_lines jl
  join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
  join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
  where jl.organization_id = p_org and je.status in ('posted','reversed')
    and je.entry_date between p_from and p_to and a.account_type in ('revenue','expense')
    and je.source_module <> 'year_end_close'
    and not exists (select 1 from public.journal_entries o
                    where o.id = je.reverses_entry_id and o.source_module = 'year_end_close')
  group by a.id, a.code, a.name, a.account_type
  having sum(jl.base_debit - jl.base_credit) <> 0
  order by a.account_type, a.code
$$;

-- ---------- Cash-flow (direct method, from the ledger) ----------
-- Every posted entry that touches a cash account is balanced, so the cash effect of each
-- non-cash line is exactly (credit - debit): positive = inflow. Cash-to-cash transfers net out.
-- Sections use the starter chart's code ranges: 2xxx assets = investing; 4xxx liabilities and equity = financing;
-- everything else = operating. Custom charts may need a statement-line mapping (not implemented).
create or replace function public.cash_flow(p_org uuid, p_from date, p_to date)
returns table (section text, account_code text, account_name text, amount numeric)
language sql stable security invoker set search_path = public as $$
  select case when a.account_type = 'asset' and a.code like '2%' then 'investing'
              when (a.account_type = 'liability' and a.code like '4%') or a.account_type = 'equity' then 'financing'
              else 'operating' end,
         a.code, a.name, sum(jl.base_credit - jl.base_debit)
  from public.journal_entries je
  join public.journal_lines jl on jl.journal_entry_id = je.id and jl.organization_id = je.organization_id
  join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
  where je.organization_id = p_org and je.status in ('posted','reversed')
    and je.entry_date between p_from and p_to and not a.is_cash
    and exists (select 1 from public.journal_lines cl
                join public.chart_of_accounts ca on ca.id = cl.account_id and ca.organization_id = cl.organization_id
                where cl.journal_entry_id = je.id and ca.is_cash)
  group by 1, a.code, a.name
  having sum(jl.base_credit - jl.base_debit) <> 0
  order by 1, a.code
$$;

create or replace function public.cash_balance(p_org uuid, p_as_of date)
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce(sum(jl.base_debit - jl.base_credit), 0)
  from public.journal_lines jl
  join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
  join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
  where jl.organization_id = p_org and je.status in ('posted','reversed')
    and je.entry_date <= p_as_of and a.is_cash
$$;

-- ---------- Fiscal-year closing ----------
create or replace function public.close_fiscal_year(p_fiscal_year uuid, p_retained_account uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_fy public.fiscal_years%rowtype; v_re uuid; v_period uuid; v_entry uuid;
  v_lines jsonb; v_total numeric(20,2); v_base char(3);
begin
  select * into v_fy from public.fiscal_years where id = p_fiscal_year for update;
  if not found then raise exception 'Fiscal year not found'; end if;
  if not public.has_org_role(v_fy.organization_id, array['owner','admin']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if v_fy.is_closed then raise exception 'Fiscal year is already closed'; end if;
  if exists (select 1 from public.journal_entries je join public.accounting_periods p on p.id = je.period_id
             where p.fiscal_year_id = p_fiscal_year and je.status = 'draft') then
    raise exception 'Fiscal year still has draft journal entries; post or delete them first';
  end if;

  v_re := coalesce(p_retained_account,
    (select id from public.chart_of_accounts where organization_id = v_fy.organization_id and code = '5020'));
  if v_re is null or not exists (
      select 1 from public.chart_of_accounts
      where id = v_re and organization_id = v_fy.organization_id and account_type = 'equity'
        and is_active and allow_posting and not is_header) then
    raise exception 'A postable, active equity account is required for retained earnings';
  end if;

  select p.id into v_period from public.accounting_periods p
   where p.fiscal_year_id = p_fiscal_year and v_fy.ends_on between p.starts_on and p.ends_on and p.status = 'open';
  if v_period is null then raise exception 'The last period of the year must exist and be open to post the closing entry'; end if;

  select base_currency into v_base from public.organizations where id = v_fy.organization_id;

  with n as (
    select a.id, sum(jl.base_debit - jl.base_credit) as net
    from public.journal_lines jl
    join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
    join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
    where jl.organization_id = v_fy.organization_id and je.status in ('posted','reversed')
      and je.entry_date between v_fy.starts_on and v_fy.ends_on and a.account_type in ('revenue','expense')
    group by a.id having sum(jl.base_debit - jl.base_credit) <> 0)
  select jsonb_agg(case when net > 0 then jsonb_build_object('account_id', id, 'credit', net::text)
                        else jsonb_build_object('account_id', id, 'debit', (-net)::text) end),
         coalesce(sum(net), 0)
    into v_lines, v_total from n;
  if v_lines is null then raise exception 'No revenue or expense activity to close'; end if;

  -- net > 0 means debit-balance accounts were credited; the difference goes to retained earnings
  if v_total > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', v_re, 'debit', v_total::text));
  elsif v_total < 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', v_re, 'credit', (-v_total)::text));
  end if;

  v_entry := public.create_journal_draft(v_fy.organization_id, v_period, v_fy.ends_on,
    'Жилийн эцсийн хаалт ' || v_fy.name, v_base, 1, v_lines, 'year_end_close');
  perform public._post_entry(v_entry);

  update public.accounting_periods set status = 'closed', closed_at = now(), closed_by = auth.uid()
   where fiscal_year_id = p_fiscal_year and status = 'open';
  update public.fiscal_years set is_closed = true where id = p_fiscal_year;

  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values (v_fy.organization_id, auth.uid(), 'close_fiscal_year', 'fiscal_years', p_fiscal_year,
          jsonb_build_object('closing_entry_id', v_entry, 'result_to_retained_earnings', -v_total));
  return v_entry;
end $$;

create or replace function public.reopen_fiscal_year(p_fiscal_year uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_fy public.fiscal_years%rowtype; v_close uuid; v_period uuid;
begin
  select * into v_fy from public.fiscal_years where id = p_fiscal_year for update;
  if not found then raise exception 'Fiscal year not found'; end if;
  if not public.has_org_role(v_fy.organization_id, array['owner','admin']::public.membership_role[]) then
    raise exception 'Only an owner or admin can reopen a fiscal year';
  end if;
  if not v_fy.is_closed then raise exception 'Fiscal year is not closed'; end if;
  if exists (select 1 from public.fiscal_years where organization_id = v_fy.organization_id
             and is_closed and starts_on > v_fy.starts_on) then
    raise exception 'A later fiscal year is closed; reopen it first';
  end if;

  update public.fiscal_years set is_closed = false where id = p_fiscal_year;
  update public.accounting_periods set status = 'open', closed_at = null, closed_by = null
   where fiscal_year_id = p_fiscal_year and status = 'closed';

  select je.id into v_close from public.journal_entries je
   where je.organization_id = v_fy.organization_id and je.source_module = 'year_end_close' and je.status = 'posted'
     and je.entry_date between v_fy.starts_on and v_fy.ends_on
   order by je.created_at desc limit 1;
  if v_close is not null then
    select p.id into v_period from public.accounting_periods p
     where p.fiscal_year_id = p_fiscal_year and v_fy.ends_on between p.starts_on and p.ends_on;
    perform public.reverse_journal_entry(v_close, v_fy.ends_on, v_period, 'Жилийн хаалтыг цуцлав');
  end if;

  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values (v_fy.organization_id, auth.uid(), 'reopen_fiscal_year', 'fiscal_years', p_fiscal_year,
          jsonb_build_object('closing_entry_id', v_close));
end $$;

-- ---------- Grants ----------
revoke all on function public._flag_starter_cash_account() from public, anon, authenticated;
revoke all on function
  public.update_journal_draft(uuid,uuid,date,text,char,numeric,jsonb),
  public.cash_flow(uuid,date,date), public.cash_balance(uuid,date),
  public.close_fiscal_year(uuid,uuid), public.reopen_fiscal_year(uuid) from public, anon;
grant execute on function
  public.update_journal_draft(uuid,uuid,date,text,char,numeric,jsonb),
  public.cash_flow(uuid,date,date), public.cash_balance(uuid,date),
  public.close_fiscal_year(uuid,uuid), public.reopen_fiscal_year(uuid) to authenticated;

commit;
