import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";
import BankStatementImport from "@/components/gestao-financeira/bank-statement-import";
export const dynamic = "force-dynamic";
export default async function FinanceStatementsPage(){ await requireModulePermission("financeiro","visualizar"); return <FinanceSectionLayout active="extratos" title="Importar extratos" description="Envie extratos bancários, confira os dados identificados e confirme a importação."><BankStatementImport /></FinanceSectionLayout>; }
