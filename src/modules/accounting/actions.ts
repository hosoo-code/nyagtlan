"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";
import { accountSchema, journalDraftSchema, partySchema } from "./schemas";

const back = (path: string, error: string): never => redirect(`${path}?error=${encodeURIComponent(error)}`);
const flag = (v: FormDataEntryValue | null) => v === "on" || v === "true";

export async function createAccountAction(orgId: string, formData: FormData) {
  const path = `/o/${orgId}/accounts`;
  const parsed = accountSchema.safeParse({
    code: formData.get("code"), name: formData.get("name"),
    accountType: formData.get("accountType"), normalBalance: formData.get("normalBalance"),
    parentId: formData.get("parentId") ?? "", isHeader: flag(formData.get("isHeader")),
    requiresParty: flag(formData.get("requiresParty"))
  });
  if (!parsed.success) return back(path, parsed.error.issues[0].message);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("chart_of_accounts").insert({
    organization_id: orgId, code: d.code, name: d.name, account_type: d.accountType,
    normal_balance: d.normalBalance, parent_account_id: d.parentId || null,
    is_header: d.isHeader, allow_posting: !d.isHeader, requires_party: d.requiresParty,
    is_cash: flag(formData.get("isCash")) && d.accountType === "asset" && !d.isHeader
  });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}

export async function toggleAccountAction(orgId: string, accountId: string, active: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("chart_of_accounts").update({ is_active: active })
    .eq("id", accountId).eq("organization_id", orgId);
  if (error) return back(`/o/${orgId}/accounts`, friendlyError(error.message));
  revalidatePath(`/o/${orgId}/accounts`);
}

export async function createPartyAction(orgId: string, formData: FormData) {
  const path = `/o/${orgId}/parties`;
  const parsed = partySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return back(path, parsed.error.issues[0].message);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("parties").insert({
    organization_id: orgId, party_code: d.partyCode, party_type: d.partyType, name: d.name,
    registration_number: d.registrationNumber || null, tax_number: d.taxNumber || null,
    phone: d.phone || null, email: d.email || null
  });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}

export type JournalResult = { ok: true; id: string } | { ok: false; error: string };

export async function createJournalDraftAction(input: unknown): Promise<JournalResult> {
  const parsed = journalDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_journal_draft", {
    p_org: d.organizationId, p_period: d.periodId, p_entry_date: d.entryDate,
    p_description: d.description, p_currency: d.currency, p_exchange_rate: Number(d.exchangeRate),
    p_lines: d.lines.map(l => ({
      account_id: l.accountId, party_id: l.partyId || null, description: l.description || null,
      debit: l.debit, credit: l.credit
    }))
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/o/${d.organizationId}/journal`);
  return { ok: true, id: data as string };
}

export async function updateJournalDraftAction(entryId: string, input: unknown): Promise<JournalResult> {
  const parsed = journalDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_journal_draft", {
    p_entry: entryId, p_period: d.periodId, p_entry_date: d.entryDate,
    p_description: d.description, p_currency: d.currency, p_exchange_rate: Number(d.exchangeRate),
    p_lines: d.lines.map(l => ({
      account_id: l.accountId, party_id: l.partyId || null, description: l.description || null,
      debit: l.debit, credit: l.credit
    }))
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  revalidatePath(`/o/${d.organizationId}/journal`);
  return { ok: true, id: entryId };
}

export async function postJournalAction(orgId: string, entryId: string) {
  const path = `/o/${orgId}/journal/${entryId}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("post_journal_entry", { p_entry_id: entryId });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(`/o/${orgId}`, "layout");
  redirect(path);
}

export async function deleteDraftAction(orgId: string, entryId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_journal_draft", { p_entry: entryId });
  if (error) return back(`/o/${orgId}/journal/${entryId}`, friendlyError(error.message));
  revalidatePath(`/o/${orgId}/journal`);
  redirect(`/o/${orgId}/journal`);
}

export async function reverseJournalAction(orgId: string, entryId: string, formData: FormData) {
  const path = `/o/${orgId}/journal/${entryId}`;
  const date = String(formData.get("date") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const supabase = await createClient();
  const { data: period } = await supabase.from("accounting_periods").select("id")
    .eq("organization_id", orgId).lte("starts_on", date).gte("ends_on", date).maybeSingle();
  if (!period) return back(path, "Буцаалтын огноонд тохирох мөчлөг олдсонгүй.");
  const { data, error } = await supabase.rpc("reverse_journal_entry", {
    p_entry_id: entryId, p_reversal_date: date, p_period_id: period.id, p_reason: reason
  });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(`/o/${orgId}`, "layout");
  redirect(`/o/${orgId}/journal/${data}`);
}

export async function setPeriodStatusAction(orgId: string, periodId: string, close: boolean) {
  const path = `/o/${orgId}/periods`;
  const supabase = await createClient();
  const { error } = await supabase.rpc(close ? "close_period" : "reopen_period", { p_period_id: periodId });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}

export async function createFiscalYearAction(orgId: string, formData: FormData) {
  const path = `/o/${orgId}/periods`;
  const year = Number(formData.get("year"));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return back(path, "Он буруу байна.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_fiscal_year", {
    p_org: orgId, p_name: String(year), p_start: `${year}-01-01`, p_end: `${year}-12-31`
  });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}

export async function closeFiscalYearAction(orgId: string, fiscalYearId: string) {
  const path = `/o/${orgId}/periods`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_fiscal_year", { p_fiscal_year: fiscalYearId });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(`/o/${orgId}`, "layout");
}

export async function reopenFiscalYearAction(orgId: string, fiscalYearId: string) {
  const path = `/o/${orgId}/periods`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_fiscal_year", { p_fiscal_year: fiscalYearId });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(`/o/${orgId}`, "layout");
}
