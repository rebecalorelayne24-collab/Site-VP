"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        setError("Não foi possível entrar. Confira seu e-mail e sua senha ou fale com a Vice-Presidente.");
        return;
      }

      const requested = searchParams.get("redirectTo");
      const destination = requested && requested.startsWith("/") && !requested.startsWith("//")
        ? requested
        : "/";
      router.replace(destination);
      router.refresh();
    } catch {
      setError("O serviço de acesso não respondeu. Tente novamente em instantes.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="email">E-mail institucional</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        placeholder="seu.email@institucional.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <label htmlFor="password">Senha</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Digite sua senha"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <button type="submit" disabled={pending}>
        {pending ? "Verificando acesso..." : "Entrar no sistema"}
      </button>
    </form>
  );
}
