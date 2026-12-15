import { requireOrg } from "@/lib/auth/org";
import { ExportActions, Card, PageTitle, Table, DateRange, CheckNote } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, yearStart, isDate } from "@/lib/dates";

type Row = { account_code: string; account_name: string; opening_debit: string; opening_credit: string; period_debit: string; period_credit: string; closing_debit: string; closing_credit: string };

export default async function TrialBalance({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { orgId } = await params; const sp = await searchParams;
  const { supabase } = await requireOrg(orgId);
  const from = isDate(sp.from) ? sp.from : yearStart(); const to = isDate(sp.to) ? sp.to : today();
  const { data } = await supabase.rpc("trial_balance", { p_org: orgId, p_from: from, p_to: to });
  const rows = (data ?? []) as Row[];
  const sum = (k: keyof Row) => rows.reduce((s, r) => s + Math.round(Number(r[k]) * 100), 0) / 100;
  const ok = sum("closing_debit") === sum("closing_credit") && sum("period_debit") === sum("period_credit");
  return (
    <>
      <PageTitle title="Гүйлгээ баланс (тэнцэл)" sub="Суурь валютаар; орлого/зардлын данс санхүүгийн жилээр шинэчлэгдэнэ" />
      <Card right={<div className="flex flex-wrap items-end gap-3"><DateRange from={from} to={to} /><ExportActions orgId={orgId} report="trial-balance" from={from} to={to} /></div>}>
        <Table head={["Код", "Данс", "Эхний Дт", "Эхний Кт", "Гүйлгээ Дт", "Гүйлгээ Кт", "Эцсийн Дт", "Эцсийн Кт"]} right={[2, 3, 4, 5, 6, 7]}>
          {rows.map(r => (<tr key={r.account_code}><td className="px-3 py-2 font-mono">{r.account_code}</td><td className="px-3 py-2">{r.account_name}</td>
            {(["opening_debit", "opening_credit", "period_debit", "period_credit", "closing_debit", "closing_credit"] as const).map(k => (
              <td key={k} className="px-3 py-2 text-right">{Number(r[k]) ? formatNumber(r[k]) : ""}</td>))}</tr>))}
          <tr className="font-semibold"><td className="px-3 py-2" colSpan={2}>Нийт</td>
            {(["opening_debit", "opening_credit", "period_debit", "period_credit", "closing_debit", "closing_credit"] as const).map(k => (
              <td key={k} className="px-3 py-2 text-right">{formatNumber(sum(k))}</td>))}</tr>
        </Table>
        <CheckNote ok={ok}>{ok ? "Тэнцсэн" : "Анхаар: тэнцэл зөрүүтэй байна"}</CheckNote>
      </Card>
    </>
  );
}
