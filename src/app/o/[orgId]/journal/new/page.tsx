import { redirect } from "next/navigation";
import { requireOrg, CAN_DRAFT } from "@/lib/auth/org";
import { PageTitle } from "@/components/ui";
import { JournalForm } from "./journal-form";

export default async function NewJournal({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { supabase, role, org } = await requireOrg(orgId);
  if (!CAN_DRAFT.includes(role)) redirect(`/o/${orgId}/journal`);
  const [{ data: accounts }, { data: parties }, { data: periods }] = await Promise.all([
    supabase.from("chart_of_accounts").select("id,code,name").eq("organization_id", orgId).eq("is_active", true).eq("allow_posting", true).order("code"),
    supabase.from("parties").select("id,party_code,name").eq("organization_id", orgId).eq("is_active", true).order("party_code"),
    supabase.from("accounting_periods").select("id,name,starts_on,ends_on,status").eq("organization_id", orgId).eq("status", "open").order("starts_on")
  ]);
  return (
    <>
      <PageTitle title="Шинэ журнал" sub="Ноорог болгон хадгална; батлахад дэвтэрт шилжинэ." />
      <JournalForm orgId={orgId} baseCurrency={org.base_currency} accounts={accounts ?? []} parties={parties ?? []} periods={periods ?? []} />
    </>
  );
}
