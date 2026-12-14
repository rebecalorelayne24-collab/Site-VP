"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function ResetPasswordForm({ token, invalid }: { token: string; invalid: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(invalid || !token ? "O link está inválido ou expirou. Solicite outro e-mail de recuperação." : "");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não coincidem.");
    setPending(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) setError("Não foi possível alterar a senha. Solicite um novo link.");
      else router.replace("/auth/sign-in?passwordReset=1");
    } catch {
      setError("Não foi possível alterar a senha. Solicite um novo link.");
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="auth-flamingo">🦩</div><span>FARMÁCIA JR. · GESTÃO 2027</span></div>
    <p className="auth-eyebrow">NOVA SENHA</p><h1>Crie sua senha pessoal.</h1>
    <p className="auth-description">Use uma senha forte e não compartilhe seu acesso com outras integrantes.</p>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="password">Nova senha</label><input id="password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} />
      <label htmlFor="confirm">Confirme a senha</label><input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={8} />
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button disabled={pending || !token}>{pending ? "Salvando..." : "Salvar nova senha"}</button>
    </form>
    <p className="auth-footnote"><Link href="/auth/sign-in">Voltar para entrar</Link></p>
  </section></main>;
}
