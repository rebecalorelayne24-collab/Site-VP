import { requireModulePermission } from "@/lib/auth/permissions";
import FinancialDashboard from "@/components/gestao-financeira/financial-dashboard";
import ActionPlanGoals from "@/components/painel-executivo/action-plan-goals";

export const dynamic = "force-dynamic";

export default async function PainelExecutivoPage() {
  await requireModulePermission("painel_executivo", "visualizar");
  return (
    <main className="shell">
      <section className="workspace finance-workspace">
        <header className="topbar">
          <div className="crumb"><a href="/">Vice-Presidência</a> <span>/</span> Painel Executivo</div>
          <a className="finance-back" href="/gestao-financeira">Abrir Gestão Financeira</a>
        </header>
        <div className="content">
          <div className="finance-module-intro">
            <span className="eyebrow">VISÃO ESTRATÉGICA · FARMÁCIA JR.</span>
            <h1>Painel Executivo</h1>
            <p>Acompanhe a execução do plano de ação completo da Vice-Presidência e a saúde financeira da Farmácia Jr.</p>
          </div>
          <ActionPlanGoals />
          <FinancialDashboard />
        </div>
      </section>
    </main>
  );
}
