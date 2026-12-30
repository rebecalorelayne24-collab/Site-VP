import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import FinancialReconciliation from "@/components/gestao-financeira/financial-reconciliation";
import SalesReconciliation from "@/components/gestao-financeira/sales-reconciliation";
export const dynamic = "force-dynamic";
export default async function FinanceReconciliationPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="conciliacao" title="Conciliação" description="Confira os lançamentos e acompanhe a conciliação das vendas do Totem."><FinancialReconciliation /><SalesReconciliation /></FinanceSectionLayout>; }
