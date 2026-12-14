import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import UserManagement from "@/components/admin/user-management";

export const dynamic = "force-dynamic";

export default async function UserManagementPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if ((session.user as { role?: string }).role !== "admin") redirect("/");
  return <UserManagement />;
}
