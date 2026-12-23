import { requireModulePermission } from "@/lib/auth/permissions";
import SalesReconciliation from "@/components/gestao-financeira/sales-reconciliation";
import BankStatementImport from "@/components/gestao-financeira/bank-statement-import";
import BankAccountsManager from "@/components/gestao-financeira/bank-accounts-manager";
import FinancialMovements from "@/components/gestao-financeira/financial-movements";
import FinancialReconciliation from "@/components/gestao-financeira/financial-reconciliation";
import CashFlowReport from "@/components/gestao-financeira/cash-flow-report";
import FundsBudgetManager from "@/components/gestao-financeira/funds-budget-manager";

export const dynamic = "force-dynamic";

export default async function GestaoFinanceiraPage() {
  await requireModulePermission("financeiro", "visualizar");
  return (
    <main className="shell">
      <section className="workspace finance-workspace">
        <header className="topbar">
          <div className="crumb"><a href="/">Vice-Presidência</a> <span>/</span> Gestão Financeira</div>
          <a className="finance-back" href="/">Voltar ao início</a>
        </header>
        <div className="content"><BankAccountsManager /><FinancialMovements /><FundsBudgetManager /><CashFlowReport /><FinancialReconciliation /><BankStatementImport /><SalesReconciliation /></div>
      </section>
    </main>
  );
}
