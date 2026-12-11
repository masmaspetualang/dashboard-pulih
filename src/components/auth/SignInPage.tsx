import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { alerts } from "../../lib/alerts";
import { supabase } from "../../lib/supabase";
import { Brand } from "../layout/Brand";

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error("Environment Supabase belum diatur.");
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    },
    onError: (error: Error) => {
      void alerts.error(error);
    },
  });

  return (
    <main className="login-shell">
      <section className="login-card">
        <Brand />
        <span className="eyebrow">PORTAL ADMINISTRATOR</span>
        <h1>Selamat datang kembali</h1>
        <p>Masuk untuk mengelola layanan Pulih.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}
        >
          <label>
            Email
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@pulih.id"
            />
          </label>
          <label>
            Kata sandi
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Masukkan kata sandi"
            />
          </label>
          <button className="primary wide" disabled={mutation.isPending}>
            {mutation.isPending ? "Memeriksa…" : "Masuk ke dashboard"}
          </button>
        </form>
        <small>Akses hanya tersedia untuk akun admin dan superadmin.</small>
      </section>
    </main>
  );
}
