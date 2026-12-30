import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import BankAccountsManager from "@/components/gestao-financeira/bank-accounts-manager";
export const dynamic = "force-dynamic";
export default async function FinanceAccountsPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="contas" title="Contas bancárias" description="Cadastre e mantenha os dados das contas utilizadas pela Farmácia Jr."><BankAccountsManager /></FinanceSectionLayout>; }
