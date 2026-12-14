"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

function describeAuthError(error: unknown) {
  if (error && typeof error === "object") {
    const item = error as { message?: unknown; code?: unknown; status?: unknown; statusText?: unknown };
    const parts = [
      typeof item.message === "string" ? item.message : null,
      typeof item.code === "string" ? `Código: ${item.code}` : null,
      typeof item.status === "number" || typeof item.status === "string" ? `HTTP: ${item.status}` : null,
      typeof item.statusText === "string" ? item.statusText : null,
    ].filter(Boolean);
    if (parts.length) return parts.join(" · ");
  }
  return error instanceof Error ? error.message : "O serviço não retornou detalhes do erro.";
}

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [diagnostic, setDiagnostic] = useState("");
  const [pending, setPending] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setDiagnostic(""); setMessage(""); setPending(true);
    try {
      const result = await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "email-verification" });
      if (result.error) {
        setError("Não foi possível enviar o código.");
        setDiagnostic(describeAuthError(result.error));
      } else {
        setSent(true);
        setMessage("Solicitação aceita. Confira sua caixa de entrada e a pasta de spam.");
      }
    } catch (cause) {
      setError("Não foi possível enviar o código.");
      setDiagnostic(describeAuthError(cause));
    } finally {
      setPending(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setDiagnostic(""); setMessage(""); setPending(true);
    try {
      const result = await authClient.emailOtp.verifyEmail({ email: email.trim().toLowerCase(), otp: otp.trim() });
      if (result.error) {
        setError("Não foi possível verificar o código.");
        setDiagnostic(describeAuthError(result.error));
      } else {
        setMessage("E-mail verificado! Agora você pode entrar ou recuperar sua senha.");
      }
    } catch (cause) {
      setError("Não foi possível verificar o código.");
      setDiagnostic(describeAuthError(cause));
    } finally {
      setPending(false);
    }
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
    {error && <p className="auth-error" role="alert">{error}</p>}
    {diagnostic && <p className="auth-footnote" role="status">Detalhe técnico: {diagnostic}</p>}
    {message && <p className="auth-success" role="status">{message}</p>}
    <p className="auth-footnote"><Link href="/auth/sign-in">Voltar para entrar</Link></p>
  </section></main>;
}
