import { requireModulePermission } from '@/lib/auth/permissions';
import RiskRegister from '@/components/riscos/risk-register';
export const dynamic='force-dynamic';
export default async function RiscosPage(){await requireModulePermission("riscos", "visualizar");return <RiskRegister/>;}