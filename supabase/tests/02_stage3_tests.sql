-- Stage 3 tests: draft editing, cash flow, fiscal-year closing. Runs after 01_core_tests.sql.
\set ON_ERROR_STOP on
create or replace function pg_temp.expect_fail(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm like '%' || p_msg || '%' then return; end if;
    raise exception 'Expected error containing [%], got [%]', p_msg, sqlerrm;
  end;
  raise exception 'Expected failure containing [%] but statement succeeded: %', p_msg, p_sql;
end $$;

reset role;
insert into auth.users(id,email) values
  ('00000000-0000-0000-0000-0000000000d4','dana@c.mn'),
  ('00000000-0000-0000-0000-0000000000e5','erin@c.mn');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d4',false);
select public.create_organization('В ХХК','В') as org \gset
select public.add_member(:'org','erin@c.mn','viewer');

select id as per from public.accounting_periods where organization_id = :'org' and name = to_char(current_date,'YYYY-MM') \gset
select id as fy from public.fiscal_years where organization_id = :'org' \gset
select id as cash from public.chart_of_accounts where organization_id = :'org' and code='1010' \gset
select id as bank from public.chart_of_accounts where organization_id = :'org' and code='1020' \gset
select id as cap from public.chart_of_accounts where organization_id = :'org' and code='5010' \gset
select id as rev from public.chart_of_accounts where organization_id = :'org' and code='6010' \gset
select id as exp from public.chart_of_accounts where organization_id = :'org' and code='7160' \gset
select id as fa from public.chart_of_accounts where organization_id = :'org' and code='2010' \gset

-- starter cash accounts are flagged; a header or non-asset cannot be
do $$ begin
  assert (select count(*) from public.chart_of_accounts where organization_id = (select id from public.organizations) and is_cash) = 3, 'three starter cash accounts';
end $$;
select pg_temp.expect_fail(format('update public.chart_of_accounts set is_cash = true where id = %L', :'rev'), 'chart_cash_only_postable_asset');

-- draft editing
select public.create_journal_draft(:'org',:'per',current_date,'draft v1','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','10'),
                    jsonb_build_object('account_id',:'cap','credit','10'))) as d1 \gset
select public.update_journal_draft(:'d1',:'per',current_date,'draft v2','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','1000000'),
                    jsonb_build_object('account_id',:'cap','credit','1000000')));
do $$ begin
  assert (select description from public.journal_entries where id = (select id from public.journal_entries where description='draft v2')) = 'draft v2';
  assert (select count(*) from public.journal_lines jl join public.journal_entries je on je.id=jl.journal_entry_id where je.description='draft v2') = 2, 'lines replaced, not appended';
  assert (select sum(debit) from public.journal_lines jl join public.journal_entries je on je.id=jl.journal_entry_id where je.description='draft v2') = 1000000;
  assert (select journal_number from public.journal_entries where description='draft v2') like 'JE-%', 'number kept';
end $$;
select pg_temp.expect_fail(format('select public.update_journal_draft(%L,%L,current_date,%L,%L,1,%L::jsonb)',:'d1',:'per','x','MNT','[]'), 'at least two lines');
select public.post_journal_entry(:'d1');
select pg_temp.expect_fail(format($f$select public.update_journal_draft(%L,%L,current_date,'x','MNT',1,'[{"account_id":"%s","debit":"1"},{"account_id":"%s","credit":"1"}]'::jsonb)$f$,:'d1',:'per',:'cash',:'cap'), 'Only draft entries');

-- cash movements: sale 500 to bank, expense 200 from cash, transfer cash->bank 50, equipment purchase 300 from bank
select public.post_journal_entry(public.create_journal_draft(:'org',:'per',current_date,'sale','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'bank','debit','500'), jsonb_build_object('account_id',:'rev','credit','500'))));
select public.post_journal_entry(public.create_journal_draft(:'org',:'per',current_date,'expense','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'exp','debit','200'), jsonb_build_object('account_id',:'cash','credit','200'))));
select public.post_journal_entry(public.create_journal_draft(:'org',:'per',current_date,'transfer','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'bank','debit','50'), jsonb_build_object('account_id',:'cash','credit','50'))));
select public.post_journal_entry(public.create_journal_draft(:'org',:'per',current_date,'equipment','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'fa','debit','300'), jsonb_build_object('account_id',:'bank','credit','300'))));
-- non-cash entry must not appear in the cash flow
select public.post_journal_entry(public.create_journal_draft(:'org',:'per',current_date,'accrual','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'exp','debit','77'), jsonb_build_object('account_id',:'cap','credit','77'))));

do $$
declare o uuid := (select id from public.organizations);
begin
  assert (select amount from public.cash_flow(o, date_trunc('year', current_date)::date, current_date) where account_code='5010' and section='financing') = 1000000, 'financing capital';
  assert (select amount from public.cash_flow(o, date_trunc('year', current_date)::date, current_date) where account_code='6010' and section='operating') = 500, 'operating revenue';
  assert (select amount from public.cash_flow(o, date_trunc('year', current_date)::date, current_date) where account_code='7160' and section='operating') = -200, 'operating expense (accrual excluded)';
  assert (select amount from public.cash_flow(o, date_trunc('year', current_date)::date, current_date) where account_code='2010' and section='investing') = -300, 'investing';
  assert (select count(*) from public.cash_flow(o, date_trunc('year', current_date)::date, current_date)) = 4, 'transfer and accrual absent';
  -- opening + net flow = closing
  assert public.cash_balance(o, current_date) = 1000000 + 500 - 200 - 300, 'closing cash';
  assert public.cash_balance(o, current_date) - public.cash_balance(o, date_trunc('year', current_date)::date - 1)
       = (select sum(amount) from public.cash_flow(o, date_trunc('year', current_date)::date, current_date)), 'cash flow reconciles to cash balance';
end $$;

-- fiscal-year closing
select public.create_journal_draft(:'org',:'per',current_date,'left draft','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','1'), jsonb_build_object('account_id',:'cap','credit','1'))) as ld \gset
select pg_temp.expect_fail(format('select public.close_fiscal_year(%L)', :'fy'), 'draft journal entries');
select public.delete_journal_draft(:'ld');

-- a viewer cannot close
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e5',false);
select pg_temp.expect_fail(format('select public.close_fiscal_year(%L)', :'fy'), 'Insufficient permission');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000d4',false);

select public.close_fiscal_year(:'fy') as ce \gset
do $$
declare o uuid := (select id from public.organizations); fyid uuid := (select id from public.fiscal_years where organization_id = (select id from public.organizations));
begin
  assert (select is_closed from public.fiscal_years where id = fyid), 'year closed';
  assert (select count(*) from public.accounting_periods where fiscal_year_id = fyid and status <> 'closed') = 0, 'all periods closed';
  assert (select status from public.journal_entries where source_module='year_end_close') = 'posted';
  -- profit = 500 revenue - 200 - 77 expenses = 223 credited to retained earnings
  assert (select sum(credit) - sum(debit) from public.journal_lines jl join public.chart_of_accounts a on a.id = jl.account_id
          join public.journal_entries je on je.id = jl.journal_entry_id
          where je.source_module='year_end_close' and a.code='5020') = 223, 'retained earnings 223';
  -- P&L accounts are zero after the closing entry across all postings
  assert (select coalesce(sum(jl.base_debit - jl.base_credit),0) from public.journal_lines jl join public.chart_of_accounts a on a.id = jl.account_id
          where a.account_type in ('revenue','expense')) = 0, 'P&L accounts closed';
  -- but the income statement still shows the year result
  assert (select sum(amount) from public.income_statement(o, date_trunc('year', current_date)::date, make_date(extract(year from current_date)::int,12,31)) where account_type='revenue') = 500, 'IS revenue unaffected';
  assert (select sum(amount) from public.income_statement(o, date_trunc('year', current_date)::date, make_date(extract(year from current_date)::int,12,31)) where account_type='expense') = 277, 'IS expense unaffected';
  -- balance sheet still balances (assets = liabilities + equity) after closing
  assert (select sum(amount) filter (where account_type='asset') from public.balance_sheet(o, make_date(extract(year from current_date)::int,12,31)))
       = (select sum(amount) filter (where account_type in ('liability','equity')) from public.balance_sheet(o, make_date(extract(year from current_date)::int,12,31))), 'balance sheet balances after close';
end $$;
select pg_temp.expect_fail(format('select public.close_fiscal_year(%L)', :'fy'), 'already closed');
select public.create_journal_draft(:'org',:'per',current_date,'into closed year','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','5'), jsonb_build_object('account_id',:'cap','credit','5'))) as cy \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)', :'cy'), 'closed');
select public.delete_journal_draft(:'cy');

-- reopen restores the year; income statement unchanged; can close again
select public.reopen_fiscal_year(:'fy');
do $$
declare o uuid := (select id from public.organizations);
begin
  assert not (select is_closed from public.fiscal_years where organization_id = o), 'year reopened';
  assert (select coalesce(sum(jl.base_debit - jl.base_credit),0) from public.journal_lines jl join public.chart_of_accounts a on a.id = jl.account_id
          where a.account_type in ('revenue','expense')
            and jl.journal_entry_id not in (select id from public.journal_entries where source_module='year_end_close' or reverses_entry_id in (select id from public.journal_entries where source_module='year_end_close'))) = -223, 'P&L result intact';
  assert (select sum(amount) from public.income_statement(o, date_trunc('year', current_date)::date, make_date(extract(year from current_date)::int,12,31)) where account_type='revenue') = 500, 'IS revenue after reopen';
end $$;
select public.close_fiscal_year(:'fy');
do $$ begin
  assert (select retained from (select sum(credit) - sum(debit) as retained from public.journal_lines jl join public.chart_of_accounts a on a.id = jl.account_id where a.code='5020') x) = 223, 'retained earnings 223 after re-close';
end $$;

select 'STAGE 3 TESTS PASSED' as result;
