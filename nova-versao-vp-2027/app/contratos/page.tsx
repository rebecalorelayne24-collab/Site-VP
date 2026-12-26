import { requireModulePermission } from "@/lib/auth/permissions";
import ContractManagement from "@/components/contratos/contract-management";
export const dynamic = "force-dynamic";
export default async function ContractsPage() {
  await requireModulePermission("contratos", "visualizar");
  return <ContractManagement />;
}
