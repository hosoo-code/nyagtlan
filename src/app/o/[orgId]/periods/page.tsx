import { requireOrg } from "@/lib/auth/org";
import { Card, PageTitle, ErrorBanner, Table, Badge, btnCls, btnGhost, inputCls } from "@/components/ui";
import { setPeriodStatusAction, createFiscalYearAction, closeFiscalYearAction, reopenFiscalYearAction } from "@/modules/accounting/actions";

export default async function PeriodsPage({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { orgId } = await params; const { error } = await searchParams;
  const { supabase, role } = await requireOrg(orgId);
  const { data: periods } = await supabase.from("accounting_periods").select("id,name,starts_on,ends_on,status").eq("organization_id", orgId).order("starts_on");
  const { data: years } = await supabase.from("fiscal_years").select("id,name,starts_on,ends_on,is_closed").eq("organization_id", orgId).order("starts_on");
  const canClose = ["owner", "admin", "accountant"].includes(role), canReopen = ["owner", "admin"].includes(role);
  return (
    <>
      <PageTitle title="Санхүүгийн мөчлөг" sub="Хаагдсан мөчлөгт журнал батлах боломжгүй" />
      <ErrorBanner message={error} />
      {canClose && <Card title="Санхүүгийн жил нэмэх"><form action={createFiscalYearAction.bind(null, orgId)} className="flex items-end gap-3">
        <label className="text-xs font-medium">Он<input name="year" type="number" required defaultValue={new Date().getFullYear() + 1} className={inputCls} /></label><button className={btnCls}>Нэмэх</button></form></Card>}
      <Card title="Санхүүгийн жил">
        <Table head={["Жил", "Эхлэх", "Дуусах", "Төлөв", ""]}>
          {(years ?? []).map(y => (<tr key={y.id}><td className="px-3 py-2">{y.name}</td><td className="px-3 py-2">{y.starts_on}</td><td className="px-3 py-2">{y.ends_on}</td>
            <td className="px-3 py-2"><Badge status={y.is_closed ? "closed" : "open"} /></td>
            <td className="px-3 py-2 text-right">
              {!y.is_closed && canReopen && <form action={closeFiscalYearAction.bind(null, orgId, y.id)}><button className={btnGhost}>Жил хаах</button></form>}
              {y.is_closed && canReopen && <form action={reopenFiscalYearAction.bind(null, orgId, y.id)}><button className={btnGhost}>Жил дахин нээх</button></form>}</td></tr>))}
        </Table>
        <p className="mt-3 max-w-prose text-xs text-slate-500">Жил хаахад орлого, зардлын дансны үлдэгдэл хуримтлагдсан ашгийн данс (5020) руу шилжиж, бүх мөчлөг хаагдана. Орлого, зардлын тайлан жилийн дүнг үргэлжлүүлэн харуулна. Алдаатай бол «Жил дахин нээх» — хаалтын журнал буцаагдана. Нягтлан бодогчоор баталгаажуулж байж хаана уу.</p>
      </Card>
      <Card><Table head={["Мөчлөг", "Эхлэх", "Дуусах", "Төлөв", ""]}>
        {(periods ?? []).map(p => (<tr key={p.id}><td className="px-3 py-2">{p.name}</td><td className="px-3 py-2">{p.starts_on}</td><td className="px-3 py-2">{p.ends_on}</td>
          <td className="px-3 py-2"><Badge status={p.status} /></td>
          <td className="px-3 py-2 text-right">
            {p.status === "open" && canClose && <form action={setPeriodStatusAction.bind(null, orgId, p.id, true)}><button className={btnGhost}>Хаах</button></form>}
            {p.status === "closed" && canReopen && <form action={setPeriodStatusAction.bind(null, orgId, p.id, false)}><button className={btnGhost}>Дахин нээх</button></form>}</td></tr>))}
      </Table></Card>
    </>
  );
}
