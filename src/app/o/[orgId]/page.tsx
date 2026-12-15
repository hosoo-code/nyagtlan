import Link from "next/link";
import { requireOrg } from "@/lib/auth/org";
import { Card, PageTitle, Badge, Stat, linkCls } from "@/components/ui";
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
        <Stat label="Орлого" value={formatNumber(rev)} />
        <Stat label="Зардал" value={formatNumber(exp)} />
        <Stat label="Ашиг (алдагдал)" value={formatNumber(rev - exp)} tone={rev - exp < 0 ? "neg" : undefined} />
        <Stat label="Ноорог журнал" value={String(drafts ?? 0)} />
      </div>
      <Card title="Одоогийн мөчлөг">
        {p ? <p className="text-sm">{p.name} <Badge status={p.status} /> · Батлагдсан журнал: {posted ?? 0}</p>
          : <p className="text-sm text-amber-800">Өнөөдрийн огноог хамарсан санхүүгийн мөчлөг алга. <Link className={linkCls} href={`/o/${orgId}/periods`}>Санхүүгийн жил нэмэх</Link></p>}
      </Card>
    </>
  );
}
