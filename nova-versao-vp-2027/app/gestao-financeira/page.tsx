import { requireModulePermission } from "@/lib/auth/permissions";
import SalesReconciliation from "@/components/gestao-financeira/sales-reconciliation";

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
        <div className="content"><SalesReconciliation /></div>
      </section>
    </main>
  );
}
