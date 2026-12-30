import { requireModulePermission } from "@/lib/auth/permissions";
import FinanceSectionLayout from "@/components/gestao-financeira/finance-section-layout";

export const dynamic = "force-dynamic";

const areas = [
  { href: "/gestao-financeira/painel", icon: "▥", title: "Painel Executivo", description: "Indicadores, receitas, despesas e visão consolidada." },
  { href: "/gestao-financeira/contas", icon: "▣", title: "Contas bancárias", description: "Cadastro das contas, saldos iniciais e situação." },
  { href: "/gestao-financeira/extratos", icon: "⇧", title: "Importar extratos", description: "Envio, leitura e conferência de extratos bancários." },
  { href: "/gestao-financeira/movimentacoes", icon: "↕", title: "Movimentações", description: "Consultar, pesquisar e registrar entradas e saídas." },
  { href: "/gestao-financeira/conciliacao", icon: "✓", title: "Conciliação", description: "Conferir movimentações e conciliar vendas do Totem." },
  { href: "/gestao-financeira/reservas", icon: "◈", title: "Reservas e orçamento", description: "Acompanhar fundos, reservas e destinações." },
  { href: "/gestao-financeira/relatorios", icon: "▤", title: "Relatórios", description: "Consultar relatórios e fluxo de caixa." },
];

export default async function GestaoFinanceiraPage() {
  await requireModulePermission("financeiro", "visualizar");
  return <FinanceSectionLayout active="inicio" title="Gestão Financeira" description="Escolha uma área para acessar. Cada parte do controle financeiro fica em uma página própria."><section className="finance-area-grid">{areas.map(area=><a className="finance-area-card" href={area.href} key={area.href}><span className="finance-area-icon">{area.icon}</span><div><h2>{area.title}</h2><p>{area.description}</p></div><span className="finance-area-arrow">↗</span></a>)}</section></FinanceSectionLayout>;
}
