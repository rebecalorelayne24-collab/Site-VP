"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      if (result.error) setError("Não foi possível enviar o e-mail. Confira o endereço e tente novamente.");
      else setMessage("Se o endereço estiver cadastrado, você receberá as instruções para criar uma nova senha.");
    } catch {
      setError("Não foi possível solicitar a recuperação agora. Tente novamente.");
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="auth-flamingo">🦩</div><span>FARMÁCIA JR. · GESTÃO 2027</span></div>
    <p className="auth-eyebrow">RECUPERAÇÃO DE ACESSO</p><h1>Vamos redefinir sua senha.</h1>
    <p className="auth-description">Informe seu e-mail institucional para receber as instruções.</p>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="email">E-mail institucional</label>
      <input id="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required />
      {error && <p className="auth-error" role="alert">{error}</p>}
      {message && <p className="auth-success" role="status">{message}</p>}
      <button disabled={pending}>{pending ? "Enviando..." : "Enviar instruções"}</button>
    </form>
    <p className="auth-footnote"><Link href="/auth/sign-in">Voltar para entrar</Link></p>
  </section></main>;
}
