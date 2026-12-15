import Link from "next/link";
import { LogOut, ChevronsUpDown } from "lucide-react";
import { requireOrg } from "@/lib/auth/org";
import { OrgNav } from "./org-nav";

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { org, role } = await requireOrg(orgId);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:flex-col lg:items-stretch lg:gap-4 lg:px-4 lg:pt-5">
          <Link href="/dashboard" title="Байгууллага солих" className="group flex min-w-0 items-center gap-3 rounded-xl p-1 hover:bg-slate-50">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-600 text-sm font-bold text-white">A</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight text-slate-900">{org.display_name}</span>
              <span className="block truncate text-xs text-slate-500">{role} · {org.base_currency}</span>
            </span>
            <ChevronsUpDown size={14} className="shrink-0 text-slate-400 group-hover:text-slate-600" aria-hidden />
          </Link>
          <form action="/auth/signout" method="post" className="lg:hidden">
            <button className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"><LogOut size={15} aria-hidden />Гарах</button>
          </form>
        </div>
        <OrgNav orgId={orgId} />
        <form action="/auth/signout" method="post" className="hidden border-t border-slate-200 p-3 lg:sticky lg:bottom-0 lg:block lg:bg-white">
          <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"><LogOut size={16} aria-hidden />Гарах</button>
        </form>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
