import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import CashFlowReport from "@/components/gestao-financeira/cash-flow-report";
export const dynamic = "force-dynamic";
export default async function FinanceReportsPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="relatorios" title="Relatórios financeiros" description="Consulte o fluxo de caixa e os demonstrativos do período."><CashFlowReport /></FinanceSectionLayout>; }
