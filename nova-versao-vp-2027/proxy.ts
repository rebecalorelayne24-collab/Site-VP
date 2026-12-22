import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  // A rota do cron não usa sessão de usuário: ela valida CRON_SECRET
  // diretamente no handler antes de executar qualquer operação.
  publicRoutes: [
    "/auth/sign-in",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/verify-email",
    "/api/cron/task-reminders",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron/task-reminders).*)"],
};
