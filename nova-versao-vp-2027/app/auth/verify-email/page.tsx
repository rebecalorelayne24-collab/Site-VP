"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage(""); setPending(true);
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "email-verification" });
      if (result.error) setError("Não foi possível enviar o código. Confirme com a Vice-Presidente se seu cadastro já foi criado.");
      else { setSent(true); setMessage("Se o cadastro existir, enviaremos um código para seu e-mail institucional."); }
    } catch { setError("Não foi possível enviar o código agora."); }
    finally { setPending(false); }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage(""); setPending(true);
    try {
      const result = await authClient.emailOtp.verifyEmail({ email: email.trim().toLowerCase(), otp: otp.trim() });
      if (result.error) setError("Código inválido ou expirado. Solicite outro código.");
      else setMessage("E-mail verificado! Agora você pode entrar ou recuperar sua senha.");
    } catch { setError("Não foi possível verificar o código. Tente novamente."); }
    finally { setPending(false); }
  }

  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="auth-flamingo">🦩</div><span>FARMÁCIA JR. · GESTÃO 2027</span></div>
    <p className="auth-eyebrow">VERIFICAÇÃO DE E-MAIL</p><h1>Confirme seu endereço.</h1>
    <p className="auth-description">A verificação confirma que você tem acesso ao e-mail institucional cadastrado pela Vice-Presidente.</p>
    <form className="auth-form" onSubmit={sendCode}>
      <label htmlFor="email">E-mail institucional</label><input id="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required />
      <button disabled={pending}>{pending ? "Enviando..." : "Enviar código"}</button>
    </form>
    {sent && <form className="auth-form verify-code-form" onSubmit={verify}>
      <label htmlFor="otp">Código recebido</label><input id="otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} required />
      <button disabled={pending || !otp.trim()}>{pending ? "Verificando..." : "Confirmar e-mail"}</button>
    </form>}
    {error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-success" role="status">{message}</p>}
    <p className="auth-footnote"><Link href="/auth/sign-in">Voltar para entrar</Link></p>
  </section></main>;
}
