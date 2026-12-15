-- Behavioural tests for migrations 0001+0002. Run with scripts/test-db.sh (uses the Supabase stub).
\set ON_ERROR_STOP on
create or replace function pg_temp.expect_fail(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm like '%' || p_msg || '%' then return; end if;
    raise exception 'Expected error containing [%], got [%]', p_msg, sqlerrm;
  end;
  raise exception 'Expected failure containing [%] but statement succeeded: %', p_msg, p_sql;
end $$;

create or replace function pg_temp.must(p_ok boolean, p_msg text) returns void language plpgsql as $$ begin if not p_ok then raise exception '%', p_msg; end if; end $$;

-- two users, two tenants
insert into auth.users(id,email) values
  ('00000000-0000-0000-0000-0000000000a1','alice@a.mn'),
  ('00000000-0000-0000-0000-0000000000b2','bob@b.mn'),
  ('00000000-0000-0000-0000-0000000000c3','carol@a.mn');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select public.create_organization('А ХХК','А','1111111','2222222') as org_a \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2',false);
select public.create_organization('Б ХХК','Б') as org_b \gset

-- alice: sees only her org, has 12 periods and the seeded chart
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
do $$ begin
  assert (select count(*) from public.organizations) = 1, 'tenant isolation: organizations';
  assert (select count(*) from public.accounting_periods) = 12, 'twelve periods';
  assert (select count(*) from public.chart_of_accounts) > 40, 'chart seeded';
end $$;

-- direct writes are blocked
select pg_temp.expect_fail($$insert into public.journal_entries(organization_id,period_id,journal_number,entry_date,description) select organization_id,id,'X','2026-01-05','x' from public.accounting_periods limit 1$$, 'permission denied');
select pg_temp.expect_fail($$update public.audit_logs set action='x'$$, 'permission denied');
select pg_temp.expect_fail($$insert into public.organizations(legal_name,display_name) values ('x','x')$$, 'permission denied');

-- draft -> post
select id as per from public.accounting_periods where organization_id = :'org_a' and name = to_char(current_date,'YYYY-MM') \gset
select id as cash from public.chart_of_accounts where organization_id = :'org_a' and code='1010' \gset
select id as cap from public.chart_of_accounts where organization_id = :'org_a' and code='5010' \gset
select id as ar from public.chart_of_accounts where organization_id = :'org_a' and code='1110' \gset
select id as rev from public.chart_of_accounts where organization_id = :'org_a' and code='6010' \gset
select id as hdr from public.chart_of_accounts where organization_id = :'org_a' and code='1000' \gset

select public.create_journal_draft(:'org_a', :'per', current_date, 'Эхний хөрөнгө оруулалт', 'MNT', 1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','1000000'),
                    jsonb_build_object('account_id',:'cap','credit','1000000'))) as je1 \gset
select public.post_journal_entry(:'je1');
do $$ begin assert (select status from public.journal_entries where journal_number='JE-000001')='posted'; end $$;

-- invariants: unbalanced draft can exist but cannot post
select public.create_journal_draft(:'org_a',:'per',current_date,'bad','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','100'),
                    jsonb_build_object('account_id',:'cap','credit','90'))) as bad \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)', :'bad'), 'not balanced');
select public.delete_journal_draft(:'bad');

-- header account is not postable
select public.create_journal_draft(:'org_a',:'per',current_date,'hdr','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'hdr','debit','10'),
                    jsonb_build_object('account_id',:'cap','credit','10'))) as h \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)', :'h'), 'non-postable');
select public.delete_journal_draft(:'h');

-- requires_party enforced
select public.create_journal_draft(:'org_a',:'per',current_date,'sale','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'ar','debit','500'),
                    jsonb_build_object('account_id',:'rev','credit','500'))) as noparty \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)', :'noparty'), 'counterparty');
select public.delete_journal_draft(:'noparty');

insert into public.parties(organization_id,party_code,party_type,name) values (:'org_a','C1','customer','Харилцагч 1') returning id as cust \gset
select public.create_journal_draft(:'org_a',:'per',current_date,'sale','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'ar','party_id',:'cust','debit','500'),
                    jsonb_build_object('account_id',:'rev','credit','500'))) as sale \gset
select public.post_journal_entry(:'sale');

-- FX entry: 100 USD @ 3400 => base 340000
select public.create_journal_draft(:'org_a',:'per',current_date,'usd','USD',3400,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','100'),
                    jsonb_build_object('account_id',:'cap','credit','100'))) as fx \gset
select public.post_journal_entry(:'fx');
do $$ begin assert (select sum(base_debit) from public.v_general_ledger where currency='USD')=340000,'fx base'; end $$;

-- reports balance
do $$
declare td numeric; tc numeric; a numeric; le numeric; rev numeric;
begin
  select sum(closing_debit), sum(closing_credit) into td, tc from public.trial_balance(
    (select id from public.organizations), date_trunc('year',current_date)::date, current_date);
  assert td = tc and td > 0, format('trial balance must balance: %s vs %s', td, tc);
  select sum(amount) filter (where account_type='asset'), sum(amount) filter (where account_type in ('liability','equity'))
    into a, le from public.balance_sheet((select id from public.organizations), current_date);
  assert a = le, format('balance sheet must balance: %s vs %s', a, le);
  select amount into rev from public.income_statement((select id from public.organizations), date_trunc('year',current_date)::date, current_date) where account_code='6010';
  assert rev = 500, 'income statement revenue';
end $$;

-- immutability for every role (even superuser)
reset role;
select pg_temp.expect_fail(format('update public.journal_entries set description=%L where id=%L','x',:'je1'), 'immutable');
select pg_temp.expect_fail(format('delete from public.journal_entries where id=%L',:'je1'), 'cannot be deleted');
select pg_temp.expect_fail(format('update public.journal_lines set description=%L where journal_entry_id=%L','x',:'je1'), 'immutable');
select pg_temp.expect_fail(format('insert into public.journal_lines(organization_id,journal_entry_id,line_number,account_id,debit,base_debit) values (%L,%L,99,%L,1,1)',:'org_a',:'je1',:'cash'), 'immutable');
select pg_temp.expect_fail($$delete from public.audit_logs$$, 'append-only');
set role authenticated;

-- reversal
select public.reverse_journal_entry(:'je1', current_date, :'per', 'тест') as rev1 \gset
do $$ begin
  assert (select status from public.journal_entries where journal_number='JE-000001')='reversed';
  assert (select count(*) from public.trial_balance((select id from public.organizations), date_trunc('year',current_date)::date, current_date) where account_code='5010' and closing_credit = 340000) = 1, 'capital only from fx entry after reversal';
end $$;
select pg_temp.expect_fail(format('select public.reverse_journal_entry(%L,current_date,%L,%L)',:'je1',:'per','again'), 'Only posted');
-- reversing a reversal re-instates the original effect and is allowed
select public.reverse_journal_entry(:'rev1', current_date, :'per', 'reinstate') as reinst \gset
select pg_temp.must(count(*)=1, 'reinstatement must be posted') from public.journal_entries where id = :'reinst' and status='posted';

-- period close
select public.create_journal_draft(:'org_a',:'per',current_date,'late','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','5'),
                    jsonb_build_object('account_id',:'cap','credit','5'))) as late \gset
select pg_temp.expect_fail(format('select public.close_period(%L)',:'per'), 'draft journal entries');
select public.post_journal_entry(:'late');
select public.close_period(:'per');
select public.create_journal_draft(:'org_a',:'per',current_date,'after close','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','5'),
                    jsonb_build_object('account_id',:'cap','credit','5'))) as ac \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)',:'ac'), 'closed');
select public.reopen_period(:'per');
select public.post_journal_entry(:'ac');

-- roles & members
select public.add_member(:'org_a','carol@a.mn','operator');
select pg_temp.expect_fail($$select public.add_member((select id from public.organizations),'nobody@x.mn','viewer')$$, 'No registered user');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c3',false);
select public.create_journal_draft(:'org_a',:'per',current_date,'op draft','MNT',1,
  jsonb_build_array(jsonb_build_object('account_id',:'cash','debit','7'),
                    jsonb_build_object('account_id',:'cap','credit','7'))) as opd \gset
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)',:'opd'), 'Insufficient permission');
select pg_temp.expect_fail(format('select public.close_period(%L)',:'per'), 'Insufficient permission');

-- cross-tenant
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000b2',false);
do $$ begin
  assert (select count(*) from public.journal_entries) = 0, 'bob sees no journals of org A';
  assert (select count(*) from public.v_general_ledger) = 0, 'bob sees no ledger of org A';
  assert (select count(*) from public.trial_balance((select id from public.organizations), '2000-01-01', current_date)) = 0;
end $$;
select pg_temp.expect_fail(format('select public.post_journal_entry(%L)',:'opd'), 'Insufficient permission');
select pg_temp.expect_fail(format('select public.create_journal_draft(%L,%L,current_date,%L,%L,1,%L::jsonb)',:'org_a',:'per','x','MNT','[]'), 'Insufficient permission');

-- last owner protection
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',false);
select pg_temp.expect_fail(format('select public.set_member(%L,%L,%L,true)',:'org_a','00000000-0000-0000-0000-0000000000a1','viewer'), 'at least one active owner');

select 'ALL TESTS PASSED' as result;
