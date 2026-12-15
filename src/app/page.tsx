import Link from "next/link";
import { ArrowRight, BookOpen, Scale, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { btnCls } from "@/components/ui";

const POINTS = [
  [BookOpen, "Давхар бичилт", "Журнал бүр дебет ба кредитийн тэнцэлтэй байж байж батлагдана."],
  [Scale, "Тэнцэл ба тайлан", "Гүйлгээ баланс, орлого зардал, санхүүгийн байдлыг шууд харна."],
  [ShieldCheck, "Байгууллагаар тусгаарлагдсан", "Өгөгдөл бүр зөвхөн өөрийн байгууллагын гишүүдэд харагдана."]
] as const;

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const href = user ? "/dashboard" : "/login";

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[1.1fr_1fr]">
      <section className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-lg font-bold text-white">A</span>
          <span className="text-sm font-semibold tracking-wide text-slate-900">ARHAT ACCOUNTING</span>
        </div>
        <div className="my-16 max-w-xl">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl">Тавтай морилно уу</h1>
          <p className="mt-5 max-w-md text-lg text-slate-600">
            Нягтлан бодох бүртгэлийн үндсэн хөдөлгүүр болон байгууллагын удирдлагын эхний хувилбар.
          </p>
          <div className="mt-8">
            <Link className={`${btnCls} inline-flex items-center gap-2 px-5 py-3 text-base`} href={href}>
              {user ? "Dashboard нээх" : "Нэвтрэх"}<ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        </div>
        <p className="max-w-md text-xs text-slate-500">Санхүүгийн бодит өгөгдөл оруулахаас өмнө байгууллагын тохиргоо болон дансны төлөвлөгөөг баталгаажуулна.</p>
      </section>
      <section aria-label="Боломжууд" className="flex items-center bg-slate-900 px-6 py-12 sm:px-12 lg:px-16">
        <ul className="w-full max-w-md space-y-8">
          {POINTS.map(([Icon, t, d]) => (
            <li key={t} className="flex gap-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-blue-200"><Icon size={20} aria-hidden /></span>
              <div><h2 className="font-semibold text-white">{t}</h2><p className="mt-1 text-sm text-slate-300">{d}</p></div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
