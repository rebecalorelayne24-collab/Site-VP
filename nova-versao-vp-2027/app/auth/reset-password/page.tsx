import ResetPasswordForm from "./reset-password-form";

type Props = { searchParams: Promise<{ token?: string; error?: string }> };

export const metadata = { title: "Criar nova senha | Vice-Presidência" };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  return <ResetPasswordForm token={params.token ?? ""} invalid={Boolean(params.error)} />;
}
