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
  return <span className="vp-flamingo-mark" aria-hidden="true"><svg viewBox="0 0 64 64" role="img">
    <path d="M37 12c-8-7-19-3-20 7-1 8 5 13 12 13 5 0 8-3 10-7-1 10-7 16-14 20-5 3-8 7-8 12h7c1-5 5-7 10-9 10-5 16-14 16-26 0-8-5-14-13-16Z" fill="#fff"/>
    <path d="M38 13c5 0 9 4 9 9 0 3-2 6-5 7-2-3-5-5-9-5-3 0-5 1-7 3-4-2-5-6-3-10 2-4 8-6 15-4Z" fill="#f7b4c8"/>
    <path d="m43 17 16 4-15 5c1-3 0-6-1-9Z" fill="#87304f"/>
    <circle cx="38" cy="16" r="1.7" fill="#70243f"/>
    <path d="M19 53h-7m18 4h-8" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
  </svg></span>;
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
    <div className="global-module-footer"><span className="global-footer-flamingo">♡</span><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><small>GESTÃO 2027</small></div>
  </nav>;
}
