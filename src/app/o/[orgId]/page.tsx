import Link from "next/link";
import { requireOrg } from "@/lib/auth/org";
import { Card, PageTitle, Badge } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, yearStart } from "@/lib/dates";

export default async function OrgHome({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { supabase } = await requireOrg(orgId);
  const [{ count: drafts }, { count: posted }, { data: periods }, { data: is }] = await Promise.all([
    supabase.from("journal_entries").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("status", "draft"),
    supabase.from("journal_entries").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("status", "posted"),
    supabase.from("accounting_periods").select("id,name,status").eq("organization_id", orgId).lte("starts_on", today()).gte("ends_on", today()),
    supabase.rpc("income_statement", { p_org: orgId, p_from: yearStart(), p_to: today() })
  ]);
  const rows = (is ?? []) as { account_type: string; amount: string }[];
  const rev = rows.filter(r => r.account_type === "revenue").reduce((s, r) => s + Number(r.amount), 0);
  const exp = rows.filter(r => r.account_type === "expense").reduce((s, r) => s + Number(r.amount), 0);
  const p = periods?.[0];
  return (
    <>
      <PageTitle title="Хянах самбар" sub="Он гарснаас өнөөдрийг хүртэл" />
      <div className="mt-6 grid gap-4 md:grid-cols-4">
        {[["Орлого", formatNumber(rev)], ["Зардал", formatNumber(exp)], ["Ашиг (алдагдал)", formatNumber(rev - exp)], ["Ноорог журнал", String(drafts ?? 0)]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-panel">
            <p className="text-xs font-semibold uppercase text-slate-500">{k}</p><p className="mt-2 text-2xl font-bold">{v}</p>
          </div>))}
      </div>
      <Card title="Одоогийн мөчлөг">
        {p ? <p className="text-sm">{p.name} <Badge status={p.status} /> · Батлагдсан журнал: {posted ?? 0}</p>
          : <p className="text-sm text-amber-700">Өнөөдрийн огноог хамарсан санхүүгийн мөчлөг алга. <Link className="underline" href={`/o/${orgId}/periods`}>Санхүүгийн жил нэмэх</Link></p>}
      </Card>
    </>
  );
}
