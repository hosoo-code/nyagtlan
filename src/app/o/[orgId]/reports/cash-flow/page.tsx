import { Fragment } from "react";
import { requireOrg } from "@/lib/auth/org";
import { Card, PageTitle, Table, DateRange, CheckNote, ExportActions } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, yearStart, isDate } from "@/lib/dates";

type Row = { section: "operating" | "investing" | "financing"; account_code: string; account_name: string; amount: string };
const SECTIONS: [Row["section"], string][] = [["operating", "Үндсэн үйл ажиллагаа"], ["investing", "Хөрөнгө оруулалтын үйл ажиллагаа"], ["financing", "Санхүүгийн үйл ажиллагаа"]];
const cents = (v: string | number) => Math.round(Number(v) * 100);

export default async function CashFlow({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const { orgId } = await params; const sp = await searchParams;
  const { supabase } = await requireOrg(orgId);
  const from = isDate(sp.from) ? sp.from : yearStart(); const to = isDate(sp.to) ? sp.to : today();
  const dayBefore = new Date(new Date(from).getTime() - 86400000).toISOString().slice(0, 10);
  const [{ data }, { data: open }, { data: close }] = await Promise.all([
    supabase.rpc("cash_flow", { p_org: orgId, p_from: from, p_to: to }),
    supabase.rpc("cash_balance", { p_org: orgId, p_as_of: dayBefore }),
    supabase.rpc("cash_balance", { p_org: orgId, p_as_of: to })
  ]);
  const rows = (data ?? []) as Row[];
  const total = rows.reduce((s, r) => s + cents(r.amount), 0);
  const ok = cents(open ?? 0) + total === cents(close ?? 0);
  return (
    <>
      <PageTitle title="Мөнгөн гүйлгээний тайлан" sub="Шууд арга: касс, банкны данстай холбогдсон батлагдсан журналаас. Удирдлагын тайлан — албан ёсны маягт биш." />
      <Card right={<div className="flex flex-wrap items-end gap-3"><DateRange from={from} to={to} /><ExportActions orgId={orgId} report="cash-flow" from={from} to={to} /></div>}>
        <Table head={["Данс", "Дүн"]} right={[1]}>
          <tr className="bg-slate-50 font-semibold"><td className="px-3 py-2">Эхний үлдэгдэл ({dayBefore})</td><td className="px-3 py-2 text-right">{formatNumber(open ?? 0)}</td></tr>
          {SECTIONS.map(([key, title]) => {
            const xs = rows.filter(r => r.section === key);
            return (<Fragment key={key}>
              <tr className="bg-slate-50 font-semibold"><td className="px-3 py-2" colSpan={2}>{title}</td></tr>
              {xs.length === 0 && <tr><td className="px-3 py-2 text-slate-500" colSpan={2}>Гүйлгээ байхгүй</td></tr>}
              {xs.map(r => (<tr key={key + r.account_code}><td className="px-3 py-2">{r.account_code} {r.account_name}</td><td className="px-3 py-2 text-right">{formatNumber(r.amount)}</td></tr>))}
              <tr className="font-semibold"><td className="px-3 py-2">Дүн</td><td className="px-3 py-2 text-right">{formatNumber(xs.reduce((s, r) => s + cents(r.amount), 0) / 100)}</td></tr>
            </Fragment>);
          })}
          <tr className="border-t-2 border-slate-300 font-bold"><td className="px-3 py-3">Эцсийн үлдэгдэл ({to})</td><td className="px-3 py-3 text-right">{formatNumber(close ?? 0)}</td></tr>
        </Table>
        <CheckNote ok={ok}>{ok ? "Эхний үлдэгдэл + цэвэр гүйлгээ = эцсийн үлдэгдэл" : "Анхаар: мөнгөн гүйлгээ эцсийн үлдэгдэлтэй зөрүүтэй байна"}</CheckNote>
        <p className="mt-3 max-w-prose text-xs text-slate-500">Хэсгийн ангилал нь эхлэлийн дансны кодоор (2xxx — хөрөнгө оруулалт; 4xxx, эздийн өмч — санхүүгийн; бусад — үндсэн) тодорхойлогдоно. Өөрийн дансны төлөвлөгөөтэй бол нягтлан бодогчоор шалгуулна уу.</p>
      </Card>
    </>
  );
}
