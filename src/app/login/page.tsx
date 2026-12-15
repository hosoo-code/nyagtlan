import Link from "next/link";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-lg font-bold text-white">A</span>
          <span className="text-sm font-semibold tracking-wide">ARHAT ACCOUNTING</span>
        </Link>
        <section className="rise rounded-2xl border border-slate-200 bg-white p-7 shadow-pop">
          <h1 className="text-xl font-semibold">Нэвтрэх</h1>
          <p className="mt-1 text-sm text-slate-500">ARHAT ACCOUNTING системд нэвтэрнэ үү.</p>
          <div className="mt-6"><LoginForm /></div>
        </section>
      </div>
    </main>
  );
}
