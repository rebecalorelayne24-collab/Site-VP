import { requireModulePermission } from "@/lib/auth/permissions";
import PricingManagement from "@/components/precificacao/pricing-management";
export const dynamic = "force-dynamic";
export default async function PrecificacaoPage(){await requireModulePermission("precificacao","visualizar");return <PricingManagement/>;}
