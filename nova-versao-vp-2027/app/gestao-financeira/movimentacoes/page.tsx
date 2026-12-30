import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import FinancialMovements from "@/components/gestao-financeira/financial-movements";
export const dynamic = "force-dynamic";
export default async function FinanceMovementsPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="movimentacoes" title="Movimentações financeiras" description="Pesquise, filtre, registre e acompanhe as entradas e saídas das contas."><FinancialMovements /></FinanceSectionLayout>; }
