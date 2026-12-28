import { requireAdminAccess } from '@/lib/auth/permissions';
import RiskRegister from '@/components/riscos/risk-register';
export const dynamic='force-dynamic';
export default async function RiscosPage(){await requireAdminAccess();return <RiskRegister/>;}