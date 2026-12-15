import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <section className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-panel">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-600 text-xl font-black text-white">A</div>
          <div>
            <p className="text-xl font-bold tracking-tight">ARHAT ACCOUNTING</p>
            <p className="text-sm text-slate-500">Санхүүгийн бүртгэлийн систем</p>
          </div>
        </div>
        <h1 className="text-2xl font-bold">Тавтай морилно уу</h1>
        <p className="mt-2 text-slate-600">
          Нягтлан бодох бүртгэлийн үндсэн хөдөлгүүр болон байгууллагын удирдлагын эхний хувилбар.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          {user ? (
            <Link className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white" href="/dashboard">
              Dashboard нээх
            </Link>
          ) : (
            <Link className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white" href="/login">
              Нэвтрэх
            </Link>
          )}
        </div>
        <p className="mt-8 text-xs text-slate-400">Санхүүгийн бодит өгөгдөл оруулахаас өмнө байгууллагын тохиргоо болон дансны төлөвлөгөөг баталгаажуулна.</p>
      </section>
    </main>
  );
}
