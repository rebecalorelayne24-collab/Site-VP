import { requireModulePermission } from "@/lib/auth/permissions";
import SalesReconciliation from "@/components/gestao-financeira/sales-reconciliation";
import BankStatementImport from "@/components/gestao-financeira/bank-statement-import";
import BankAccountsManager from "@/components/gestao-financeira/bank-accounts-manager";
import FinancialMovements from "@/components/gestao-financeira/financial-movements";
import FinancialReconciliation from "@/components/gestao-financeira/financial-reconciliation";
import CashFlowReport from "@/components/gestao-financeira/cash-flow-report";
import FundsBudgetManager from "@/components/gestao-financeira/funds-budget-manager";
import FinancialDashboard from "@/components/gestao-financeira/financial-dashboard";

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
        <div className="content">
          <div className="finance-module-intro"><span className="eyebrow">VICE-PRESIDÊNCIA · FARMÁCIA JR.</span><h1>Gestão Financeira</h1><p>Contas, extratos, movimentações, conciliação, reservas e planejamento em um só lugar.</p></div>
          <nav className="finance-module-nav" aria-label="Seções da Gestão Financeira">
            <a href="#painel-executivo">Painel Executivo</a><a href="#contas">Contas</a><a href="#extratos">Importar extratos</a><a href="#movimentacoes">Movimentações</a><a href="#conciliacao">Conciliação</a><a href="#fundos">Reservas e orçamento</a><a href="#relatorios">Relatórios</a>
          </nav>
          <FinancialDashboard />
          <div id="contas" className="finance-section-anchor"><BankAccountsManager /></div>
          <div id="extratos" className="finance-section-anchor"><BankStatementImport /></div>
          <div id="movimentacoes" className="finance-section-anchor"><FinancialMovements /></div>
          <div id="conciliacao" className="finance-section-anchor"><FinancialReconciliation /><SalesReconciliation /></div>
          <div id="fundos" className="finance-section-anchor"><FundsBudgetManager /></div>
          <div id="relatorios" className="finance-section-anchor"><CashFlowReport /></div>
        </div>
      </section>
    </main>
  );
}
