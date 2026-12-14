import SignInForm from "./sign-in-form";

export const metadata = {
  title: "Entrar | Vice-Presidência",
  description: "Acesso restrito ao sistema da Vice-Presidência da Farmácia Jr.",
};

export default function SignInPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-flamingo" aria-hidden="true">🦩</div>
          <span>FARMÁCIA JR. · GESTÃO 2027</span>
        </div>
        <p className="auth-eyebrow">ESPAÇO DE GESTÃO</p>
        <h1>Que bom ter você de volta.</h1>
        <p className="auth-description">Entre com seu e-mail institucional e sua senha para acessar a Vice-Presidência.</p>
        <SignInForm />
        <div className="auth-links"><a href="/auth/forgot-password">Esqueci minha senha</a><a href="/auth/verify-email">Verificar e-mail</a></div>
        <p className="auth-footnote">Acesso exclusivo às integrantes autorizadas da Vice-Presidência.</p>
      </section>
      <div className="auth-decoration" aria-hidden="true"><span>🦩</span><i /></div>
    </main>
  );
}
