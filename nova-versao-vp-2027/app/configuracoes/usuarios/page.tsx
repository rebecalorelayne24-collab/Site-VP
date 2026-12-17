import { requireAdminAccess } from "@/lib/auth/permissions";
import UserManagement from "@/components/admin/user-management";

export const dynamic = "force-dynamic";

export default async function UserManagementPage() {
  await requireAdminAccess();
  return <UserManagement />;
}
