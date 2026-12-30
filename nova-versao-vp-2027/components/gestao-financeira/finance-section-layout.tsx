import type { ReactNode } from "react";

const sections = [
  { href: "/gestao-financeira", label: "Visão geral", key: "inicio" },
  { href: "/gestao-financeira/painel", label: "Painel executivo", key: "painel" },
  { href: "/gestao-financeira/contas", label: "Contas bancárias", key: "contas" },
  { href: "/gestao-financeira/extratos", label: "Importar extratos", key: "extratos" },
  { href: "/gestao-financeira/movimentacoes", label: "Movimentações", key: "movimentacoes" },
  { href: "/gestao-financeira/conciliacao", label: "Conciliação", key: "conciliacao" },
  { href: "/gestao-financeira/reservas", label: "Reservas e orçamento", key: "reservas" },
  { href: "/gestao-financeira/relatorios", label: "Relatórios", key: "relatorios" },
];

export default function FinanceSectionLayout({ active, title, description, children }: { active: string; title: string; description: string; children: ReactNode }) {
  return <main className="shell"><section className="workspace"><header className="topbar"><div className="crumb"><a href="/">Vice-Presidência</a><span>/</span><a href="/gestao-financeira">Gestão Financeira</a><span>/</span>{title}</div><a className="finance-back" href="/">Voltar ao início</a></header><div className="content finance-content"><div className="finance-module-intro"><span className="eyebrow">VICE-PRESIDÊNCIA · FARMÁCIA JR.</span><h1>{title}</h1><p>{description}</p></div><nav className="finance-module-nav" aria-label="Navegação da Gestão Financeira">{sections.map(item=><a key={item.key} href={item.href} className={active===item.key?"active":""} aria-current={active===item.key?"page":undefined}>{item.label}</a>)}</nav>{children}</div></section></main>;
}
