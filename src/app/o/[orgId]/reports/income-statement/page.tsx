import { requireOrg } from "@/lib/auth/org";
import { ExportActions, Card, PageTitle, Table, DateRange } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, yearStart, isDate } from "@/lib/dates";

type Row = { account_code: string; account_name: string; account_type: string; amount: string };

export default async function IncomeStatement({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { orgId } = await params; const sp = await searchParams;
  const { supabase } = await requireOrg(orgId);
  const from = isDate(sp.from) ? sp.from : yearStart(); const to = isDate(sp.to) ? sp.to : today();
  const { data } = await supabase.rpc("income_statement", { p_org: orgId, p_from: from, p_to: to });
  const rows = (data ?? []) as Row[];
  const rev = rows.filter(r => r.account_type === "revenue"), exp = rows.filter(r => r.account_type === "expense");
  const c = (xs: Row[]) => xs.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100;
  const block = (title: string, xs: Row[]) => (<>
    <tr className="bg-slate-50 font-semibold"><td className="px-3 py-2" colSpan={2}>{title}</td></tr>
    {xs.map(r => (<tr key={r.account_code}><td className="px-3 py-2">{r.account_code} {r.account_name}</td><td className="px-3 py-2 text-right">{formatNumber(r.amount)}</td></tr>))}
    <tr className="font-semibold"><td className="px-3 py-2">Дүн</td><td className="px-3 py-2 text-right">{formatNumber(c(xs))}</td></tr></>);
  return (
    <>
      <PageTitle title="Орлого, зардлын тайлан" sub="Удирдлагын тайлан — албан ёсны маягт биш" />
      <Card right={<div className="flex flex-wrap items-end gap-3"><DateRange from={from} to={to} /><ExportActions orgId={orgId} report="income-statement" from={from} to={to} /></div>}>
        <Table head={["Данс", "Дүн"]} right={[1]}>
          {block("Орлого", rev)}{block("Зардал", exp)}
          <tr className="border-t-2 border-slate-300 text-base font-bold"><td className="px-3 py-3">Цэвэр ашиг (алдагдал)</td><td className="px-3 py-3 text-right">{formatNumber(c(rev) - c(exp))}</td></tr>
        </Table>
      </Card>
    </>
  );
}
