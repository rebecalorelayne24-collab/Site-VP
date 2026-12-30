import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import FinancialDashboard from "@/components/gestao-financeira/financial-dashboard";
export const dynamic = "force-dynamic";
export default async function FinancePanelPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="painel" title="Painel Executivo" description="Indicadores consolidados para acompanhar a saúde financeira da Farmácia Jr."><FinancialDashboard /></FinanceSectionLayout>; }
