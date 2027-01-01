"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push("/");
      router.refresh();
    } catch (error) {
      if (isAuthRetryableFetchError(error) || error instanceof TypeError) {
        setError("Không kết nối được dịch vụ đăng nhập Supabase. Vui lòng kiểm tra kết nối mạng và trạng thái dự án Supabase rồi thử lại.");
      } else {
        setError(
          error instanceof Error && error.message === "Invalid login credentials"
            ? "Email hoặc mật khẩu không đúng"
            : "Đăng nhập không thành công. Vui lòng thử lại.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-surface border border-line rounded-2xl p-8"
      >
        <div className="text-center mb-6">
          <div className="text-4xl mb-2">🏠</div>
          <h1 className="text-xl font-bold">PM4U HomeBuild</h1>
          <p className="text-ink-2 text-sm mt-1">Quản lý xây nhà như một Giám đốc dự án</p>
        </div>

        <label className="block text-sm font-medium mb-1">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-line rounded-lg px-3 py-2 mb-4 bg-page outline-none focus:border-brand"
          placeholder="ban@email.com"
        />

        <label className="block text-sm font-medium mb-1">Mật khẩu</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border border-line rounded-lg px-3 py-2 mb-4 bg-page outline-none focus:border-brand"
          placeholder="••••••••"
        />

        {error && <p role="alert" className="text-critical text-sm mb-4">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-brand text-white font-semibold rounded-lg py-2.5 hover:opacity-90 disabled:opacity-50"
        >
          {loading ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>
    </main>
  );
}
