import { requireAdminAccess } from "@/lib/auth/permissions";
import AuditLog from "@/components/auditoria/audit-log";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  await requireAdminAccess();
  return <AuditLog />;
}
