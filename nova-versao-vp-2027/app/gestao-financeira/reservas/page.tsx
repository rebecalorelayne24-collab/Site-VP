import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import FundsBudgetManager from "@/components/gestao-financeira/funds-budget-manager";
export const dynamic = "force-dynamic";
export default async function FinanceFundsPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="reservas" title="Reservas e orçamento" description="Acompanhe fundos, reservas obrigatórias, metas e destinações."><FundsBudgetManager /></FinanceSectionLayout>; }
