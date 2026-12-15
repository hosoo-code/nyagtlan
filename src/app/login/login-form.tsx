"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { inputCls, btnCls, ErrorBanner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return setError("Нэвтрэх мэдээллээ шалгана уу.");
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium text-slate-700">Имэйл
        <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}
          className={`${inputCls} !py-2.5`} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Нууц үг
        <input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}
          className={`${inputCls} !py-2.5`} />
      </label>
      <ErrorBanner message={error} />
      <button disabled={loading} className={`${btnCls} w-full !py-2.5`}>
        {loading ? "Нэвтэрч байна..." : "Нэвтрэх"}
      </button>
    </form>
  );
}
