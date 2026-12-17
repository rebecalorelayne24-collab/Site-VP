import { requireModulePermission } from "@/lib/auth/permissions";
import ReimbursementsClient from "@/components/reembolsos/reimbursements-client";
export const dynamic = "force-dynamic";
export default async function ReembolsosPage() {
 const access = await requireModulePermission("reembolsos","visualizar");
 const can = (action:string) => access.isAdmin || access.permissions.some(p=>p.modulo==="reembolsos"&&p.acao===action&&p.permitido);
 return <ReimbursementsClient canCreate={can("cadastrar")} canEdit={can("editar")} canApprove={can("aprovar")} />;
}
