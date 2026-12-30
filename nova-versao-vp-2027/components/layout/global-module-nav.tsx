"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  { title: "Início", links: [{ href: "/", label: "Página inicial" }, { href: "/painel-executivo", label: "Painel Executivo" }] },
  { title: "Financeiro", links: [{ href: "/gestao-financeira", label: "Gestão Financeira" }, { href: "/reembolsos", label: "Reembolsos" }, { href: "/compras", label: "Compras" }, { href: "/contratos", label: "Contratos" }, { href: "/precificacao", label: "Precificação" }] },
  { title: "Gestão", links: [{ href: "/eventos", label: "Eventos" }, { href: "/planejamento-departamental", label: "Planejamento" }, { href: "/agenda", label: "Agenda" }, { href: "/equipe", label: "Equipe" }] },
  { title: "Conhecimento", links: [{ href: "/documentos", label: "Documentos" }, { href: "/processos", label: "Processos" }, { href: "/academia", label: "Academia" }, { href: "/conhecimento", label: "Conhecimento" }, { href: "/riscos", label: "Riscos e Auditoria" }] },
];

export default function GlobalModuleNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/auth/")) return null;
  return <nav className="global-module-nav" aria-label="Navegação entre módulos">
    <div className="global-module-brand"><span>🦩</span><strong>Farmácia Jr.</strong></div>
    {groups.map(group => <div className="global-module-group" key={group.title}>
      <span className="global-module-group-title">{group.title}</span>
      <div>{group.links.map(link => <Link key={link.href} href={link.href} className={pathname===link.href||link.href!=="/"&&pathname.startsWith(link.href+"/")?"active":""}>{link.label}</Link>)}</div>
    </div>)}
  </nav>;
}
