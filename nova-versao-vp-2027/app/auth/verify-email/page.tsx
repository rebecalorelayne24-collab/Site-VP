"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [diagnostic, setDiagnostic] = useState("");
  const [pending, setPending] = useState(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setDiagnostic(""); setMessage(""); setPending(true);
    try {
      const result = await authClient.forgetPassword.emailOtp({ email: email.trim().toLowerCase() });
      if (result.error) {
        setError("Não foi possível enviar o código para criar sua senha.");
        setDiagnostic(describeAuthError(result.error));
      } else {
        setSent(true);
        setMessage("Código enviado. Confira seu e-mail institucional e a pasta de spam.");
      }
    } catch (cause) {
      setError("Não foi possível enviar o código para criar sua senha.");
      setDiagnostic(describeAuthError(cause));
    } finally {
      setPending(false);
    }
  }

  async function createPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setDiagnostic(""); setMessage("");
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não coincidem.");
    setPending(true);
    try {
      const result = await authClient.emailOtp.resetPassword({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        password,
      });
      if (result.error) {
        setError("Não foi possível criar sua senha. Confira o código ou solicite outro.");
        setDiagnostic(describeAuthError(result.error));
      } else {
        router.replace("/auth/sign-in?passwordReset=1");
      }
    } catch (cause) {
      setError("Não foi possível criar sua senha. Confira o código ou solicite outro.");
      setDiagnostic(describeAuthError(cause));
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="auth-flamingo">🦩</div><span>FARMÁCIA JR. · GESTÃO 2027</span></div>
    <p className="auth-eyebrow">PRIMEIRO ACESSO</p><h1>Crie sua senha pessoal.</h1>
    <p className="auth-description">Seu e-mail já foi confirmado. Enviaremos um código para validar o primeiro cadastro de senha. Não compartilhe esse código com ninguém.</p>
    <form className="auth-form" onSubmit={sendCode}>
      <label htmlFor="email">E-mail institucional</label>
      <input id="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required />
      <button disabled={pending}>{pending ? "Enviando..." : sent ? "Enviar outro código" : "Enviar código para criar senha"}</button>
    </form>
    {sent && <form className="auth-form verify-code-form" onSubmit={createPassword}>
      <label htmlFor="otp">Código recebido</label>
      <input id="otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} required />
      <label htmlFor="password">Crie sua senha (mínimo de 8 caracteres)</label>
      <input id="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required />
      <label htmlFor="confirm">Confirme sua senha</label>
      <input id="confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} required />
      <button disabled={pending || !otp.trim() || !password || !confirm}>{pending ? "Salvando..." : "Criar senha e continuar"}</button>
    </form>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {diagnostic && <p className="auth-footnote" role="status">Detalhe técnico: {diagnostic}</p>}
    {message && <p className="auth-success" role="status">{message}</p>}
    <p className="auth-footnote"><Link href="/auth/sign-in">Voltar para entrar</Link></p>
  </section></main>;
}
