import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createOrganizationAction } from "@/modules/identity/actions";
import { Building2, ChevronRight } from "lucide-react";
import { Card, ErrorBanner, btnCls, btnGhost, inputCls } from "@/components/ui";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations(display_name, base_currency)")
    .eq("user_id", user.id).eq("is_active", true);

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 md:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Миний байгууллагууд</h1>
          </div>
          <form action="/auth/signout" method="post">
            <button className={btnGhost}>Гарах</button>
          </form>
        </header>
        <ErrorBanner message={error} />
        <Card>
          {!memberships?.length ? (
            <p className="text-sm text-slate-600">Байгууллага байхгүй байна. Доорх маягтаар шинээр үүсгэнэ үү.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {memberships.map((m) => {
                const o = m.organizations as unknown as { display_name: string; base_currency: string } | null;
                return (
                  <Link key={m.organization_id} href={`/o/${m.organization_id}`}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 p-4 transition-colors hover:border-blue-400 hover:bg-blue-50/40">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Building2 size={18} aria-hidden /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o?.display_name ?? "Байгууллага"}</span>
                    <span className="block text-sm text-slate-500">Эрх: {m.role} · {o?.base_currency}</span></span>
                    <ChevronRight size={16} className="text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Шинэ байгууллага үүсгэх">
          <form action={createOrganizationAction} className="grid gap-3 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Хуулийн нэр<input required name="legalName" className={inputCls} /></label>
            <label className="text-sm font-medium text-slate-700">Товч нэр<input required name="displayName" className={inputCls} /></label>
            <label className="text-sm font-medium text-slate-700">Регистрийн дугаар<input name="registrationNumber" className={inputCls} /></label>
            <label className="text-sm font-medium text-slate-700">ТТД<input name="taxNumber" className={inputCls} /></label>
            <label className="text-sm font-medium text-slate-700">Санхүүгийн жил<input required type="number" name="fiscalYear" defaultValue={new Date().getFullYear()} className={inputCls} /></label>
            <div className="flex items-end"><button className={btnCls}>Үүсгэх</button></div>
          </form>
          <p className="mt-3 text-xs text-slate-500">Эхлэлийн дансны төлөвлөгөө автоматаар үүснэ. Бодит ашиглалтаас өмнө нягтлан бодогчоор баталгаажуулна уу.</p>
        </Card>
      </div>
    </main>
  );
}
