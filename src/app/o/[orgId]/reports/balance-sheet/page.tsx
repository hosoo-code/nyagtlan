import { requireOrg } from "@/lib/auth/org";
import { ExportActions, Card, PageTitle, Table, inputCls, btnGhost, CheckNote } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, isDate } from "@/lib/dates";

type Row = { account_code: string; account_name: string; account_type: string; amount: string };

export default async function BalanceSheet({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ to?: string }> }) {
  const { orgId } = await params; const sp = await searchParams;
  const { supabase } = await requireOrg(orgId);
  const asOf = isDate(sp.to) ? sp.to : today();
  const { data } = await supabase.rpc("balance_sheet", { p_org: orgId, p_as_of: asOf });
  const rows = (data ?? []) as Row[];
  const by = (t: string) => rows.filter(r => r.account_type === t);
  const c = (xs: Row[]) => xs.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100;
  const block = (title: string, xs: Row[]) => (<>
    <tr className="bg-slate-50 font-semibold"><td className="px-3 py-2" colSpan={2}>{title}</td></tr>
    {xs.map(r => (<tr key={r.account_code + r.account_name}><td className="px-3 py-2">{r.account_code} {r.account_name}</td><td className="px-3 py-2 text-right">{formatNumber(r.amount)}</td></tr>))}
    <tr className="font-semibold"><td className="px-3 py-2">Нийт {title.toLowerCase()}</td><td className="px-3 py-2 text-right">{formatNumber(c(xs))}</td></tr></>);
  const assets = c(by("asset")), le = c(by("liability")) + c(by("equity"));
  return (
    <>
      <PageTitle title="Санхүүгийн байдлын тайлан" sub="Удирдлагын тайлан — албан ёсны маягт биш" />
      <Card right={<form className="flex items-end gap-3"><label className="text-xs font-medium text-slate-600">Огноо<input type="date" name="to" defaultValue={asOf} className={inputCls} /></label><button className={btnGhost}>Харах</button><ExportActions orgId={orgId} report="balance-sheet" to={asOf} /></form>}>
        <Table head={["Данс", "Дүн"]} right={[1]}>
          {block("Хөрөнгө", by("asset"))}{block("Өр төлбөр", by("liability"))}{block("Эздийн өмч", by("equity"))}
          <tr className="border-t-2 border-slate-300 font-bold"><td className="px-3 py-3">Өр төлбөр + Эздийн өмч</td><td className="px-3 py-3 text-right">{formatNumber(le)}</td></tr>
        </Table>
        <CheckNote ok={assets === le}>{assets === le ? "Хөрөнгө = Өр төлбөр + Эздийн өмч" : "Анхаар: баланс зөрүүтэй байна"}</CheckNote>
      </Card>
    </>
  );
}
