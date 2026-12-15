import Link from "next/link";
import { requireOrg, CAN_DRAFT } from "@/lib/auth/org";
import { ExportActions, Card, PageTitle, Table, Badge, btnCls, linkCls } from "@/components/ui";

export default async function JournalList({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ status?: string }> }) {
  const { orgId } = await params; const { status } = await searchParams;
  const { supabase, role } = await requireOrg(orgId);
  let q = supabase.from("journal_entries").select("id,journal_number,entry_date,description,status,currency")
    .eq("organization_id", orgId).order("entry_date", { ascending: false }).order("journal_number", { ascending: false }).limit(200);
  if (status && ["draft", "posted", "reversed"].includes(status)) q = q.eq("status", status);
  const { data } = await q;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title="Журналын бичилт" sub="Сүүлийн 200 бичилт" />
        <div className="flex flex-wrap gap-2"><ExportActions orgId={orgId} report="journal" from={`${new Date().getFullYear()}-01-01`} to={new Date().toISOString().slice(0, 10)} />
          {CAN_DRAFT.includes(role) && <Link className={btnCls} href={`/o/${orgId}/journal/new`}>Шинэ журнал</Link>}</div>
      </div>
      <div className="mt-4 flex gap-2 text-sm">
        {[["", "Бүгд"], ["draft", "Ноорог"], ["posted", "Батлагдсан"], ["reversed", "Буцаагдсан"]].map(([v, l]) => (
          <Link key={v} href={`?status=${v}`} aria-current={(status ?? "") === v ? "true" : undefined} className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${(status ?? "") === v ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{l}</Link>))}
      </div>
      <Card><Table head={["Дугаар", "Огноо", "Утга", "Валют", "Төлөв"]}>
        {(data ?? []).map(e => (<tr key={e.id}>
          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[13px]"><Link className={linkCls} href={`/o/${orgId}/journal/${e.id}`}>{e.journal_number}</Link></td>
          <td className="px-3 py-2">{e.entry_date}</td><td className="px-3 py-2">{e.description}</td>
          <td className="px-3 py-2">{e.currency}</td><td className="px-3 py-2"><Badge status={e.status} /></td></tr>))}
      </Table></Card>
    </>
  );
}
