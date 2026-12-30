"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  { title: "Início", links: [{ href: "/", label: "Página inicial", icon: "⌂" }, { href: "/painel-executivo", label: "Painel Executivo", icon: "▥" }] },
  { title: "Financeiro", links: [{ href: "/gestao-financeira", label: "Gestão Financeira", icon: "↗" }, { href: "/reembolsos", label: "Reembolsos", icon: "↩" }, { href: "/compras", label: "Compras e Solicitações", icon: "▣" }, { href: "/contratos", label: "Contratos", icon: "▤" }, { href: "/precificacao", label: "Precificação", icon: "％" }, { href: "/planejamento-departamental", label: "Planejamento Departamental", icon: "▥" }] },
  { title: "Operação", links: [{ href: "/eventos", label: "Eventos", icon: "✧" }, { href: "/agenda", label: "Agenda", icon: "◷" }, { href: "/documentos", label: "Documentos", icon: "▧" }, { href: "/processos", label: "Tarefas e Processos", icon: "✓" }, { href: "/riscos", label: "Riscos e Auditoria", icon: "⚠" }] },
  { title: "Equipe", links: [{ href: "/equipe", label: "Gestão da Equipe", icon: "♧" }, { href: "/academia", label: "Academia da VP", icon: "✦" }, { href: "/conhecimento", label: "Conhecimento e Transição", icon: "⌘" }, { href: "/configuracoes/usuarios", label: "Gerenciar Usuárias", icon: "♙", admin: true }] },
];

function FlamingoMark() {
  return <span className="vp-flamingo-mark" aria-hidden="true"><img src="/flamingo-vp.png" alt="" /></span>;
}

export default function GlobalModuleNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/auth/")) return null;
  return <nav className="global-module-nav" aria-label="Navegação entre módulos">
    <Link href="/" className="global-module-brand"><FlamingoMark/><span><strong>Farmácia Jr.</strong><small>VICE-PRESIDÊNCIA · 2027</small></span></Link>
    <div className="global-module-links">{groups.map(group => <section className="global-module-group" key={group.title}>
      <h2 className="global-module-group-title">{group.title}</h2>
      {group.links.map(link => <Link key={link.href} href={link.href} className={"global-module-link" + (pathname===link.href||link.href!=="/"&&pathname.startsWith(link.href+"/")?" active":"")}><span aria-hidden="true">{link.icon}</span>{link.label}</Link>)}
    </section>)}</div>
    <div className="global-module-footer"><span className="global-footer-symbol">✦</span><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><small>GESTÃO 2027</small></div>
  </nav>;
}
