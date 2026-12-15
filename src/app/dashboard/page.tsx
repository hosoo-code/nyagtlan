import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createOrganizationAction } from "@/modules/identity/actions";
import { Card, ErrorBanner, btnCls, inputCls } from "@/components/ui";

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
    <main className="min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-600">ARHAT ACCOUNTING</p>
            <h1 className="mt-1 text-3xl font-bold">Миний байгууллагууд</h1>
          </div>
          <form action="/auth/signout" method="post">
            <button className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold">Гарах</button>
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
                    className="rounded-xl border border-slate-200 p-4 hover:border-blue-400">
                    <p className="font-semibold">{o?.display_name ?? "Байгууллага"}</p>
                    <p className="mt-1 text-sm text-slate-500">Эрх: {m.role} · {o?.base_currency}</p>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Шинэ байгууллага үүсгэх">
          <form action={createOrganizationAction} className="grid gap-3 md:grid-cols-2">
            <label className="text-sm font-medium">Хуулийн нэр<input required name="legalName" className={inputCls} /></label>
            <label className="text-sm font-medium">Товч нэр<input required name="displayName" className={inputCls} /></label>
            <label className="text-sm font-medium">Регистрийн дугаар<input name="registrationNumber" className={inputCls} /></label>
            <label className="text-sm font-medium">ТТД<input name="taxNumber" className={inputCls} /></label>
            <label className="text-sm font-medium">Санхүүгийн жил<input required type="number" name="fiscalYear" defaultValue={new Date().getFullYear()} className={inputCls} /></label>
            <div className="flex items-end"><button className={btnCls}>Үүсгэх</button></div>
          </form>
          <p className="mt-3 text-xs text-slate-500">Эхлэлийн дансны төлөвлөгөө автоматаар үүснэ. Бодит ашиглалтаас өмнө нягтлан бодогчоор баталгаажуулна уу.</p>
        </Card>
      </div>
    </main>
  );
}
