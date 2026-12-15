"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, BookOpen, Library, ListTree, Users, Scale, TrendingUp, Landmark, ArrowLeftRight, CalendarRange, UserCog, type LucideIcon } from "lucide-react";

type Item = [href: string, label: string, Icon: LucideIcon];
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [["", "Нүүр", LayoutDashboard]] },
  { title: "Бүртгэл", items: [["/journal", "Журнал", BookOpen], ["/ledger", "Дэвтэр", Library], ["/accounts", "Данс", ListTree], ["/parties", "Харилцагч", Users]] },
  { title: "Тайлан", items: [["/reports/trial-balance", "Тэнцэл", Scale], ["/reports/income-statement", "Орлого, зардал", TrendingUp], ["/reports/balance-sheet", "Санхүүгийн байдал", Landmark], ["/reports/cash-flow", "Мөнгөн гүйлгээ", ArrowLeftRight]] },
  { title: "Тохиргоо", items: [["/periods", "Мөчлөг", CalendarRange], ["/members", "Гишүүд", UserCog]] }
];

export function OrgNav({ orgId }: { orgId: string }) {
  const path = usePathname();
  const base = `/o/${orgId}`;
  const active = (href: string) => (href === "" ? path === base : path === base + href || path.startsWith(base + href + "/"));
  return (
    <nav aria-label="Үндсэн цэс" className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:gap-0 lg:overflow-visible lg:px-3 lg:py-4">
      {GROUPS.map((g, gi) => (
        <div key={gi} className="flex gap-1 lg:mb-4 lg:flex-col">
          {g.title && <p className="hidden px-3 pb-1 text-xs font-semibold text-slate-400 lg:block">{g.title}</p>}
          {g.items.map(([href, label, Icon]) => {
            const on = active(href);
            return (
              <Link key={href} href={base + href} aria-current={on ? "page" : undefined}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors ${on ? "bg-blue-50 text-blue-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}>
                <Icon size={16} strokeWidth={on ? 2.25 : 1.75} aria-hidden />{label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
