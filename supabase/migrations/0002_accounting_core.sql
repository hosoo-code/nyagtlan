-- ARHAT ACCOUNTING — Accounting core (stage 2)
-- Adds: signup profile trigger, secure organization bootstrap, fiscal calendar generator,
-- starter chart of accounts, atomic draft/post/reverse journal RPCs, period close/reopen,
-- immutability guards, audit triggers, member management, and report functions.
-- All journal writes go through RPCs; direct table writes on journals/audit are revoked.

begin;

-- ---------- Profiles are created automatically for every auth user ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name)
select u.id, u.email from auth.users u
on conflict (id) do nothing;

-- ---------- Journal numbering ----------
create table public.journal_counters (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  last_number bigint not null default 0
);
alter table public.journal_counters enable row level security; -- no policies: definer functions only

create or replace function public._next_journal_number(p_org uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_n bigint;
begin
  insert into public.journal_counters (organization_id, last_number) values (p_org, 1)
  on conflict (organization_id) do update set last_number = journal_counters.last_number + 1
  returning last_number into v_n;
  return 'JE-' || lpad(v_n::text, 6, '0');
end $$;

-- ---------- Lock down direct writes ----------
do $$
declare t text;
begin
  foreach t in array array['journal_entries','journal_lines','audit_logs'] loop
    execute format('drop policy if exists %I on public.%I', t || '_staff_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_accounting_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated, anon', t);
  end loop;
end $$;

create policy organizations_admin_update on public.organizations for update
  using (public.has_org_role(id, array['owner','admin']::public.membership_role[]))
  with check (public.has_org_role(id, array['owner','admin']::public.membership_role[]));
revoke insert, delete, truncate on public.organizations from authenticated, anon;
revoke insert, update, delete, truncate on public.organization_members from authenticated, anon;

-- ---------- Immutability guards (apply to every role, including service role) ----------
create or replace function public._guard_journal_entries()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Posted journal entries cannot be deleted; use a reversal';
    end if;
    return old;
  end if;
  if old.status <> 'draft' then
    -- the only permitted change: posted -> reversed (status/updated_at only), and only if a reversal exists
    if old.status = 'posted' and new.status = 'reversed'
       and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at')
       and exists (select 1 from public.journal_entries r
                   where r.reverses_entry_id = old.id and r.status = 'posted') then
      return new;
    end if;
    raise exception 'Posted journal entries are immutable; use a reversal';
  end if;
  return new;
end $$;
create trigger journal_entries_guard before update or delete on public.journal_entries
  for each row execute function public._guard_journal_entries();

create or replace function public._guard_journal_lines()
returns trigger language plpgsql as $$
declare v_status public.journal_status; v_entry uuid;
begin
  v_entry := case when tg_op = 'DELETE' then old.journal_entry_id else new.journal_entry_id end;
  select status into v_status from public.journal_entries where id = v_entry;
  if found and v_status <> 'draft' then
    raise exception 'Lines of a non-draft journal entry are immutable';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger journal_lines_guard before insert or update or delete on public.journal_lines
  for each row execute function public._guard_journal_lines();

create or replace function public._guard_audit_logs()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then raise exception 'Audit log is append-only'; end if;
  if exists (select 1 from public.organizations where id = old.organization_id) then
    raise exception 'Audit log is append-only';
  end if;
  return old;
end $$;
create trigger audit_logs_guard before update or delete on public.audit_logs
  for each row execute function public._guard_audit_logs();

create or replace function public._guard_account_change()
returns trigger language plpgsql as $$
begin
  if (new.account_type <> old.account_type or new.normal_balance <> old.normal_balance)
     and exists (select 1 from public.journal_lines where account_id = old.id) then
    raise exception 'Cannot change type/normal balance of an account that has journal lines';
  end if;
  if new.is_header and exists (select 1 from public.journal_lines where account_id = old.id) then
    raise exception 'Cannot turn an account with journal lines into a header';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger chart_of_accounts_guard before update on public.chart_of_accounts
  for each row execute function public._guard_account_change();

-- ---------- Generic audit trigger ----------
create or replace function public._audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_row jsonb; v_org uuid; v_id uuid;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_org := coalesce((v_row->>'organization_id')::uuid,
                    case when tg_table_name = 'organizations' then (v_row->>'id')::uuid end);
  v_id := (v_row->>'id')::uuid;
  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, old_data, new_data)
  values (v_org, auth.uid(), lower(tg_op), tg_table_name, v_id,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','organization_members','fiscal_years','accounting_periods',
    'chart_of_accounts','parties','cost_centers','journal_entries','cash_bank_accounts','tax_codes']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function public._audit_row_change()', 'audit_' || t, t);
  end loop;
end $$;

-- ---------- Fiscal calendar ----------
create or replace function public._create_fiscal_year(p_org uuid, p_name text, p_start date, p_end date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_fy uuid; v_cur date := p_start; v_next date; v_i int := 1;
begin
  if p_end < p_start then raise exception 'Fiscal year end must not precede its start'; end if;
  if exists (select 1 from public.fiscal_years f where f.organization_id = p_org
             and daterange(f.starts_on, f.ends_on, '[]') && daterange(p_start, p_end, '[]')) then
    raise exception 'Fiscal year overlaps an existing fiscal year';
  end if;
  insert into public.fiscal_years (organization_id, name, starts_on, ends_on)
  values (p_org, p_name, p_start, p_end) returning id into v_fy;
  while v_cur <= p_end loop
    v_next := least((date_trunc('month', v_cur) + interval '1 month - 1 day')::date, p_end);
    insert into public.accounting_periods (organization_id, fiscal_year_id, name, starts_on, ends_on)
    values (p_org, v_fy, to_char(v_cur, 'YYYY-MM'), v_cur, v_next);
    v_cur := v_next + 1; v_i := v_i + 1;
  end loop;
  return v_fy;
end $$;

create or replace function public.create_fiscal_year(p_org uuid, p_name text, p_start date, p_end date)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not public.has_org_role(p_org, array['owner','admin','accountant']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  return public._create_fiscal_year(p_org, p_name, p_start, p_end);
end $$;

-- ---------- Starter chart of accounts (NOT an official statutory chart) ----------
-- Must be reviewed/replaced by a qualified Mongolian accountant before real use.
create or replace function public._seed_starter_chart(p_org uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record; v_parent uuid; v_cat uuid;
begin
  insert into public.account_categories (organization_id, code, name, account_type, normal_balance, sort_order) values
    (p_org,'ASSET','Хөрөнгө','asset','debit',1),
    (p_org,'LIAB','Өр төлбөр','liability','credit',2),
    (p_org,'EQUITY','Эздийн өмч','equity','credit',3),
    (p_org,'REV','Орлого','revenue','credit',4),
    (p_org,'EXP','Зардал','expense','debit',5);

  for r in select * from (values
    -- code, name, type, normal, is_header, parent_code, requires_party
    ('1000','Эргэлтийн хөрөнгө','asset','debit',true,null,false),
    ('1010','Касс','asset','debit',false,'1000',false),
    ('1020','Харилцах данс (төгрөг)','asset','debit',false,'1000',false),
    ('1030','Харилцах данс (валют)','asset','debit',false,'1000',false),
    ('1110','Дансны авлага','asset','debit',false,'1000',true),
    ('1120','Бусад авлага','asset','debit',false,'1000',false),
    ('1210','Бараа материал','asset','debit',false,'1000',false),
    ('1220','Түүхий эд, материал','asset','debit',false,'1000',false),
    ('1310','Урьдчилж төлсөн зардал','asset','debit',false,'1000',false),
    ('1320','НӨАТ-ын авлага (суутгах)','asset','debit',false,'1000',false),
    ('2000','Эргэлтийн бус хөрөнгө','asset','debit',true,null,false),
    ('2010','Үндсэн хөрөнгө','asset','debit',false,'2000',false),
    ('2011','Хуримтлагдсан элэгдэл','asset','credit',false,'2000',false),
    ('2020','Биет бус хөрөнгө','asset','debit',false,'2000',false),
    ('2021','Хуримтлагдсан хорогдол','asset','credit',false,'2000',false),
    ('3000','Богино хугацаат өр төлбөр','liability','credit',true,null,false),
    ('3010','Дансны өглөг','liability','credit',false,'3000',true),
    ('3020','Цалингийн өглөг','liability','credit',false,'3000',false),
    ('3030','НДШ-ийн өглөг','liability','credit',false,'3000',false),
    ('3040','ХХОАТ-ын өглөг','liability','credit',false,'3000',false),
    ('3050','НӨАТ-ын өглөг','liability','credit',false,'3000',false),
    ('3060','ААНОАТ-ын өглөг','liability','credit',false,'3000',false),
    ('3070','Бусад богино хугацаат өр','liability','credit',false,'3000',false),
    ('3080','Авсан урьдчилгаа','liability','credit',false,'3000',false),
    ('4000','Урт хугацаат өр төлбөр','liability','credit',true,null,false),
    ('4010','Урт хугацаат зээл','liability','credit',false,'4000',false),
    ('5000','Эздийн өмч','equity','credit',true,null,false),
    ('5010','Хувь нийлүүлсэн хөрөнгө','equity','credit',false,'5000',false),
    ('5020','Хуримтлагдсан ашиг (алдагдал)','equity','credit',false,'5000',false),
    ('6000','Орлого','revenue','credit',true,null,false),
    ('6010','Борлуулалтын орлого','revenue','credit',false,'6000',false),
    ('6020','Үйлчилгээний орлого','revenue','credit',false,'6000',false),
    ('6090','Бусад орлого','revenue','credit',false,'6000',false),
    ('6100','Ханшийн зөрүүгийн олз','revenue','credit',false,'6000',false),
    ('7000','Зардал','expense','debit',true,null,false),
    ('7010','Борлуулсан бүтээгдэхүүний өртөг','expense','debit',false,'7000',false),
    ('7110','Цалин хөлс','expense','debit',false,'7000',false),
    ('7120','НДШ-ийн зардал (ажил олгогч)','expense','debit',false,'7000',false),
    ('7130','Түрээсийн зардал','expense','debit',false,'7000',false),
    ('7140','Элэгдэл, хорогдлын зардал','expense','debit',false,'7000',false),
    ('7150','Хангамж, шатахуун, бусад','expense','debit',false,'7000',false),
    ('7160','Үйл ажиллагааны бусад зардал','expense','debit',false,'7000',false),
    ('7170','Банкны шимтгэл','expense','debit',false,'7000',false),
    ('7180','Ханшийн зөрүүгийн гарз','expense','debit',false,'7000',false),
    ('7190','ААНОАТ-ын зардал','expense','debit',false,'7000',false)
  ) as x(code, name, atype, nb, is_header, parent_code, req_party)
  loop
    select id into v_parent from public.chart_of_accounts where organization_id = p_org and code = r.parent_code;
    select id into v_cat from public.account_categories
      where organization_id = p_org and account_type = r.atype::public.account_type;
    insert into public.chart_of_accounts
      (organization_id, category_id, parent_account_id, code, name, account_type, normal_balance,
       is_header, allow_posting, requires_party)
    values (p_org, v_cat, v_parent, r.code, r.name, r.atype::public.account_type, r.nb::public.normal_balance,
            r.is_header, not r.is_header, r.req_party);
  end loop;
end $$;

-- ---------- Organization bootstrap ----------
create or replace function public.create_organization(
  p_legal_name text, p_display_name text,
  p_registration_number text default null, p_tax_registration_number text default null,
  p_base_currency char(3) default 'MNT', p_fiscal_year int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_year int := coalesce(p_fiscal_year, extract(year from now())::int);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if length(trim(coalesce(p_legal_name,''))) = 0 or length(trim(coalesce(p_display_name,''))) = 0 then
    raise exception 'Organization name is required';
  end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  insert into public.organizations (legal_name, display_name, registration_number, tax_registration_number, base_currency)
  values (trim(p_legal_name), trim(p_display_name), p_registration_number, p_tax_registration_number, upper(p_base_currency))
  returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role, invited_by)
  values (v_org, auth.uid(), 'owner', auth.uid());
  insert into public.journal_counters (organization_id) values (v_org);
  perform public._create_fiscal_year(v_org, v_year::text, make_date(v_year,1,1), make_date(v_year,12,31));
  perform public._seed_starter_chart(v_org);
  return v_org;
end $$;

-- ---------- Members ----------
create or replace function public.add_member(p_org uuid, p_email text, p_role public.membership_role)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not public.has_org_role(p_org, array['owner','admin']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if p_role = 'owner' and not public.has_org_role(p_org, array['owner']::public.membership_role[]) then
    raise exception 'Only an owner can grant the owner role';
  end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'No registered user with that email; ask them to sign up first'; end if;
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  insert into public.organization_members (organization_id, user_id, role, invited_by)
  values (p_org, v_uid, p_role, auth.uid())
  on conflict (organization_id, user_id) do update set role = excluded.role, is_active = true;
  return v_uid;
end $$;

create or replace function public.set_member(p_org uuid, p_user uuid, p_role public.membership_role, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_target public.membership_role;
begin
  if not public.has_org_role(p_org, array['owner','admin']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  select role into v_target from public.organization_members where organization_id = p_org and user_id = p_user;
  if not found then raise exception 'Member not found'; end if;
  if (v_target = 'owner' or p_role = 'owner')
     and not public.has_org_role(p_org, array['owner']::public.membership_role[]) then
    raise exception 'Only an owner can change owner memberships';
  end if;
  update public.organization_members set role = p_role, is_active = p_active
  where organization_id = p_org and user_id = p_user;
  if not exists (select 1 from public.organization_members
                 where organization_id = p_org and role = 'owner' and is_active) then
    raise exception 'An organization must keep at least one active owner';
  end if;
end $$;

-- ---------- Journal: create / delete draft ----------
create or replace function public.create_journal_draft(
  p_org uuid, p_period uuid, p_entry_date date, p_description text,
  p_currency char(3), p_exchange_rate numeric, p_lines jsonb,
  p_source_module text default 'manual')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_entry uuid; v_el jsonb; v_n int; v_d numeric(20,2); v_c numeric(20,2); v_bd numeric(20,2); v_bc numeric(20,2);
  v_base char(3); v_rate numeric;
begin
  if not public.has_org_role(p_org, array['owner','admin','accountant','operator']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if length(trim(coalesce(p_description,''))) = 0 then raise exception 'Description is required'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 2 then
    raise exception 'A journal entry must contain at least two lines';
  end if;
  select base_currency into v_base from public.organizations where id = p_org;
  v_rate := case when upper(p_currency) = v_base then 1 else coalesce(p_exchange_rate, 0) end;
  if v_rate <= 0 then raise exception 'Exchange rate must be positive'; end if;
  if not exists (select 1 from public.accounting_periods
                 where id = p_period and organization_id = p_org and p_entry_date between starts_on and ends_on) then
    raise exception 'Entry date is outside the selected accounting period';
  end if;

  insert into public.journal_entries
    (organization_id, period_id, journal_number, entry_date, description, source_module, currency, exchange_rate, created_by)
  values (p_org, p_period, public._next_journal_number(p_org), p_entry_date, trim(p_description),
          p_source_module, upper(p_currency), v_rate, auth.uid())
  returning id into v_entry;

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
    values (p_org, v_entry, v_n, (v_el->>'account_id')::uuid,
            nullif(v_el->>'party_id','')::uuid, nullif(v_el->>'cost_center_id','')::uuid,
            nullif(v_el->>'description',''), v_d, v_c, v_bd, v_bc);
  end loop;
  return v_entry;
end $$;

create or replace function public.delete_journal_draft(p_entry uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_status public.journal_status;
begin
  select organization_id, status into v_org, v_status from public.journal_entries where id = p_entry for update;
  if not found then raise exception 'Journal entry not found'; end if;
  if not public.has_org_role(v_org, array['owner','admin','accountant','operator']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if v_status <> 'draft' then raise exception 'Only draft entries can be deleted'; end if;
  delete from public.journal_entries where id = p_entry;
end $$;

-- ---------- Posting (replaces the stage-1 function) ----------
create or replace function public._post_entry(p_entry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_entry public.journal_entries%rowtype; v_cnt int;
  v_d numeric(20,2); v_c numeric(20,2); v_bd numeric(20,2); v_bc numeric(20,2);
begin
  select * into v_entry from public.journal_entries where id = p_entry_id for update;
  if not found then raise exception 'Journal entry not found'; end if;
  if v_entry.status <> 'draft' then raise exception 'Only draft journal entries can be posted'; end if;

  if not exists (
    select 1 from public.accounting_periods p join public.fiscal_years f on f.id = p.fiscal_year_id
    where p.id = v_entry.period_id and p.organization_id = v_entry.organization_id
      and p.status = 'open' and not f.is_closed
      and v_entry.entry_date between p.starts_on and p.ends_on) then
    raise exception 'Accounting period is closed or entry date is outside the period';
  end if;

  select count(*), coalesce(sum(debit),0), coalesce(sum(credit),0), coalesce(sum(base_debit),0), coalesce(sum(base_credit),0)
    into v_cnt, v_d, v_c, v_bd, v_bc
  from public.journal_lines where journal_entry_id = p_entry_id;

  if v_cnt < 2 then raise exception 'A journal entry must contain at least two lines'; end if;
  if v_d <= 0 or v_d <> v_c then
    raise exception 'Journal entry is not balanced in transaction currency: debit %, credit %', v_d, v_c;
  end if;
  if v_bd <> v_bc then
    raise exception 'Journal entry is not balanced in base currency: debit %, credit %', v_bd, v_bc;
  end if;

  if exists (select 1 from public.journal_lines jl join public.chart_of_accounts a
               on a.id = jl.account_id and a.organization_id = jl.organization_id
             where jl.journal_entry_id = p_entry_id
               and (not a.is_active or not a.allow_posting or a.is_header)) then
    raise exception 'Journal entry contains an inactive or non-postable account';
  end if;
  if exists (select 1 from public.journal_lines jl join public.chart_of_accounts a
               on a.id = jl.account_id and a.organization_id = jl.organization_id
             where jl.journal_entry_id = p_entry_id and a.requires_party and jl.party_id is null) then
    raise exception 'A counterparty is required for one of the accounts used';
  end if;

  update public.journal_entries
  set status = 'posted', posted_by = auth.uid(), posted_at = now(), updated_at = now()
  where id = p_entry_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values (v_entry.organization_id, auth.uid(), 'post', 'journal_entries', p_entry_id,
          jsonb_build_object('status','posted','debit_total',v_d,'credit_total',v_c,'base_total',v_bd));
end $$;

create or replace function public.post_journal_entry(p_entry_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.journal_entries where id = p_entry_id;
  if not found then raise exception 'Journal entry not found'; end if;
  if not public.has_org_role(v_org, array['owner','admin','accountant']::public.membership_role[]) then
    raise exception 'Insufficient permission to post journal entry';
  end if;
  perform public._post_entry(p_entry_id);
  return p_entry_id;
end $$;

-- ---------- Reversal ----------
create or replace function public.reverse_journal_entry(
  p_entry_id uuid, p_reversal_date date, p_period_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_orig public.journal_entries%rowtype; v_new uuid;
begin
  select * into v_orig from public.journal_entries where id = p_entry_id for update;
  if not found then raise exception 'Journal entry not found'; end if;
  if not public.has_org_role(v_orig.organization_id, array['owner','admin','accountant']::public.membership_role[]) then
    raise exception 'Insufficient permission to reverse journal entry';
  end if;
  if v_orig.status <> 'posted' then raise exception 'Only posted entries can be reversed'; end if;
  if exists (select 1 from public.journal_entries where reverses_entry_id = p_entry_id) then
    raise exception 'Entry has already been reversed';
  end if;
  if not exists (select 1 from public.accounting_periods
                 where id = p_period_id and organization_id = v_orig.organization_id
                   and p_reversal_date between starts_on and ends_on) then
    raise exception 'Reversal date is outside the selected accounting period';
  end if;

  insert into public.journal_entries
    (organization_id, period_id, journal_number, entry_date, description, source_module, source_id,
     currency, exchange_rate, created_by, reverses_entry_id)
  values (v_orig.organization_id, p_period_id, public._next_journal_number(v_orig.organization_id),
          p_reversal_date,
          'Буцаалт ' || v_orig.journal_number || coalesce(': ' || nullif(trim(p_reason),''), ''),
          'reversal', v_orig.id, v_orig.currency, v_orig.exchange_rate, auth.uid(), v_orig.id)
  returning id into v_new;

  insert into public.journal_lines
    (organization_id, journal_entry_id, line_number, account_id, party_id, cost_center_id, description,
     debit, credit, base_debit, base_credit)
  select organization_id, v_new, line_number, account_id, party_id, cost_center_id, description,
         credit, debit, base_credit, base_debit
  from public.journal_lines where journal_entry_id = p_entry_id;

  perform public._post_entry(v_new);
  update public.journal_entries set status = 'reversed', updated_at = now() where id = p_entry_id;

  insert into public.audit_logs (organization_id, actor_user_id, action, table_name, record_id, new_data)
  values (v_orig.organization_id, auth.uid(), 'reverse', 'journal_entries', p_entry_id,
          jsonb_build_object('reversal_entry_id', v_new, 'reason', p_reason));
  return v_new;
end $$;

-- ---------- Period control ----------
create or replace function public.close_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.accounting_periods where id = p_period_id for update;
  if not found then raise exception 'Period not found'; end if;
  if not public.has_org_role(v_org, array['owner','admin','accountant']::public.membership_role[]) then
    raise exception 'Insufficient permission';
  end if;
  if exists (select 1 from public.journal_entries where period_id = p_period_id and status = 'draft') then
    raise exception 'Period still has draft journal entries; post or delete them first';
  end if;
  update public.accounting_periods set status = 'closed', closed_at = now(), closed_by = auth.uid()
  where id = p_period_id;
end $$;

create or replace function public.reopen_period(p_period_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_closed boolean;
begin
  select p.organization_id, f.is_closed into v_org, v_closed
  from public.accounting_periods p join public.fiscal_years f on f.id = p.fiscal_year_id
  where p.id = p_period_id for update of p;
  if not found then raise exception 'Period not found'; end if;
  if not public.has_org_role(v_org, array['owner','admin']::public.membership_role[]) then
    raise exception 'Only an owner or admin can reopen a period';
  end if;
  if v_closed then raise exception 'Fiscal year is closed'; end if;
  update public.accounting_periods set status = 'open', closed_at = null, closed_by = null where id = p_period_id;
end $$;

-- ---------- Ledger view: posted AND reversed originals (they net to zero with their reversal) ----------
create or replace view public.v_general_ledger with (security_invoker = true) as
select
  jl.organization_id, je.id as journal_entry_id, je.journal_number, je.entry_date,
  je.description as journal_description, jl.line_number,
  a.id as account_id, a.code as account_code, a.name as account_name, a.account_type,
  jl.party_id, p.name as party_name, jl.cost_center_id, jl.description as line_description,
  je.currency, jl.debit, jl.credit, jl.base_debit, jl.base_credit
from public.journal_lines jl
join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
left join public.parties p on p.id = jl.party_id and p.organization_id = jl.organization_id
where je.status in ('posted','reversed');

-- ---------- Reports (management reports from the ledger; NOT statutory forms) ----------
create or replace function public.trial_balance(p_org uuid, p_from date, p_to date)
returns table (account_id uuid, account_code text, account_name text, account_type public.account_type,
  normal_balance public.normal_balance,
  opening_debit numeric, opening_credit numeric, period_debit numeric, period_credit numeric,
  closing_debit numeric, closing_credit numeric)
language sql stable security invoker set search_path = public as $$
  with fy as (
    select coalesce((select f.starts_on from public.fiscal_years f
                     where f.organization_id = p_org and p_from between f.starts_on and f.ends_on limit 1), p_from) as starts_on
  ), l as (
    select a.id, a.code, a.name, a.account_type, a.normal_balance,
      sum(case when je.entry_date < p_from
                and (a.account_type in ('asset','liability','equity') or je.entry_date >= fy.starts_on)
               then jl.base_debit - jl.base_credit else 0 end) as open_net,
      sum(case when je.entry_date between p_from and p_to then jl.base_debit else 0 end) as pd,
      sum(case when je.entry_date between p_from and p_to then jl.base_credit else 0 end) as pc
    from public.journal_lines jl
    join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
    join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
    cross join fy
    where jl.organization_id = p_org and je.status in ('posted','reversed') and je.entry_date <= p_to
    group by a.id, a.code, a.name, a.account_type, a.normal_balance
  )
  select id, code, name, account_type, normal_balance,
    greatest(open_net, 0), greatest(-open_net, 0), pd, pc,
    greatest(open_net + pd - pc, 0), greatest(-(open_net + pd - pc), 0)
  from l where open_net <> 0 or pd <> 0 or pc <> 0
  order by code
$$;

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
  group by a.id, a.code, a.name, a.account_type
  having sum(jl.base_debit - jl.base_credit) <> 0
  order by a.account_type, a.code
$$;

create or replace function public.balance_sheet(p_org uuid, p_as_of date)
returns table (account_id uuid, account_code text, account_name text, account_type public.account_type, amount numeric)
language sql stable security invoker set search_path = public as $$
  select a.id, a.code, a.name, a.account_type,
    sum(case when a.account_type = 'asset' then jl.base_debit - jl.base_credit
             else jl.base_credit - jl.base_debit end)
  from public.journal_lines jl
  join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
  join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
  where jl.organization_id = p_org and je.status in ('posted','reversed')
    and je.entry_date <= p_as_of and a.account_type in ('asset','liability','equity')
  group by a.id, a.code, a.name, a.account_type
  having sum(jl.base_debit - jl.base_credit) <> 0
  union all
  -- result of revenue/expense accounts not yet closed into equity
  select null::uuid, '', 'Тайлант үеийн хаагдаагүй ашиг (алдагдал)', 'equity'::public.account_type,
    sum(jl.base_credit - jl.base_debit)
  from public.journal_lines jl
  join public.journal_entries je on je.id = jl.journal_entry_id and je.organization_id = jl.organization_id
  join public.chart_of_accounts a on a.id = jl.account_id and a.organization_id = jl.organization_id
  where jl.organization_id = p_org and je.status in ('posted','reversed')
    and je.entry_date <= p_as_of and a.account_type in ('revenue','expense')
  having coalesce(sum(jl.base_credit - jl.base_debit), 0) <> 0
  order by 2
$$;

-- ---------- Grants ----------
revoke all on function public._next_journal_number(uuid), public._create_fiscal_year(uuid,text,date,date),
  public._seed_starter_chart(uuid), public._post_entry(uuid), public.handle_new_user(),
  public._audit_row_change() from public, anon, authenticated;

revoke all on function
  public.create_fiscal_year(uuid,text,date,date), public.create_organization(text,text,text,text,char,int),
  public.add_member(uuid,text,public.membership_role), public.set_member(uuid,uuid,public.membership_role,boolean),
  public.create_journal_draft(uuid,uuid,date,text,char,numeric,jsonb,text), public.delete_journal_draft(uuid),
  public.post_journal_entry(uuid), public.reverse_journal_entry(uuid,date,uuid,text),
  public.close_period(uuid), public.reopen_period(uuid),
  public.trial_balance(uuid,date,date), public.income_statement(uuid,date,date), public.balance_sheet(uuid,date)
  from public, anon;

grant execute on function
  public.create_fiscal_year(uuid,text,date,date), public.create_organization(text,text,text,text,char,int),
  public.add_member(uuid,text,public.membership_role), public.set_member(uuid,uuid,public.membership_role,boolean),
  public.create_journal_draft(uuid,uuid,date,text,char,numeric,jsonb,text), public.delete_journal_draft(uuid),
  public.post_journal_entry(uuid), public.reverse_journal_entry(uuid,date,uuid,text),
  public.close_period(uuid), public.reopen_period(uuid),
  public.trial_balance(uuid,date,date), public.income_statement(uuid,date,date), public.balance_sheet(uuid,date)
  to authenticated;

commit;
