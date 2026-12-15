import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 shadow-panel">
        <h1 className="text-2xl font-bold">Нэвтрэх</h1>
        <p className="mt-2 text-sm text-slate-500">ARHAT ACCOUNTING системд нэвтэрнэ үү.</p>
        <div className="mt-6"><LoginForm /></div>
      </section>
    </main>
  );
}
