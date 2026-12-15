import { notFound, redirect } from "next/navigation";
import { requireOrg, CAN_DRAFT } from "@/lib/auth/org";
import { PageTitle } from "@/components/ui";
import { JournalForm } from "../../new/journal-form";

export default async function EditJournal({ params }: { params: Promise<{ orgId: string; id: string }> }) {
  const { orgId, id } = await params;
  const { supabase, role, org } = await requireOrg(orgId);
  const back = `/o/${orgId}/journal/${id}`;
  if (!CAN_DRAFT.includes(role)) redirect(back);
  const { data: e } = await supabase.from("journal_entries")
    .select("id,journal_number,entry_date,description,currency,exchange_rate,status").eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (!e) notFound();
  if (e.status !== "draft") redirect(back);
  const [{ data: lines }, { data: accounts }, { data: parties }, { data: periods }] = await Promise.all([
    supabase.from("journal_lines").select("account_id,party_id,description,debit,credit").eq("journal_entry_id", id).order("line_number"),
    supabase.from("chart_of_accounts").select("id,code,name").eq("organization_id", orgId).eq("is_active", true).eq("allow_posting", true).order("code"),
    supabase.from("parties").select("id,party_code,name").eq("organization_id", orgId).eq("is_active", true).order("party_code"),
    supabase.from("accounting_periods").select("id,name,starts_on,ends_on,status").eq("organization_id", orgId).eq("status", "open").order("starts_on")
  ]);
  const num = (v: string | number) => (Number(v) ? String(Number(v)) : "");
  return (
    <>
      <PageTitle title={`Ноорог засах · ${e.journal_number}`} sub="Хадгалахад мөрүүд бүхэлдээ шинэчлэгдэнэ; дугаар хэвээр үлдэнэ." />
      <JournalForm orgId={orgId} baseCurrency={org.base_currency} accounts={accounts ?? []} parties={parties ?? []} periods={periods ?? []}
        initial={{ id, entryDate: e.entry_date, description: e.description, currency: e.currency, rate: String(Number(e.exchange_rate)),
          lines: (lines ?? []).map(l => ({ accountId: l.account_id, partyId: l.party_id ?? "", description: l.description ?? "", debit: num(l.debit), credit: num(l.credit) })) }} />
    </>
  );
}
