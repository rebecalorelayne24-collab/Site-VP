"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavAccess = {
  isAdmin: boolean;
  profileStatus: string;
  cargo: string;
  permissions: { modulo: string; acao: string; permitido: boolean }[];
};
type NavLink = { href: string; label: string; icon: string; module?: string; admin?: boolean; activeMember?: boolean; vicePresident?: boolean };
const groups: { title: string; links: NavLink[] }[] = [
  { title: "Início", links: [
    { href: "/", label: "Página inicial", icon: "⌂", activeMember: true },
    { href: "/painel-executivo", label: "Painel Executivo", icon: "▥", module: "painel_executivo" },
  ] },
  { title: "Financeiro", links: [
    { href: "/gestao-financeira", label: "Gestão Financeira", icon: "↗", module: "financeiro", vicePresident: true },
    { href: "/reembolsos", label: "Reembolsos", icon: "↩", module: "reembolsos" },
    { href: "/compras", label: "Compras e Solicitações", icon: "▣", module: "compras" },
    { href: "/contratos", label: "Contratos", icon: "▤", module: "contratos", vicePresident: true },
    { href: "/precificacao", label: "Precificação", icon: "％", module: "precificacao", vicePresident: true },
    { href: "/planejamento-departamental", label: "Planejamento Departamental", icon: "▥", module: "planejamento_departamental" },
  ] },
  { title: "Operação", links: [
    { href: "/eventos", label: "Eventos", icon: "✧", module: "eventos", vicePresident: true },
    { href: "/agenda", label: "Agenda", icon: "◷", module: "agenda" },
    { href: "/documentos", label: "Documentos", icon: "▧", module: "documentos" },
    { href: "/processos", label: "Tarefas e Processos", icon: "✓", module: "processos" },
    { href: "/riscos", label: "Riscos e Auditoria", icon: "⚠", module: "riscos" },
  ] },
  { title: "Equipe", links: [
    { href: "/equipe", label: "Gestão da Equipe", icon: "♧", admin: true },
    { href: "/academia", label: "Academia da VP", icon: "✦", activeMember: true },
    { href: "/conhecimento", label: "Conhecimento e Transição", icon: "⌘", module: "conhecimento" },
    { href: "/configuracoes/usuarios", label: "Gerenciar Usuárias", icon: "♙", admin: true },
  ] },
];

function FlamingoMark() {
  return <span className="vp-flamingo-mark" aria-hidden="true"><img src="/flamingo-vp.png" alt="" /></span>;
}

export default function GlobalModuleNav() {
  const pathname = usePathname();
  const [access, setAccess] = useState<NavAccess | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (pathname.startsWith("/auth/")) return;
    let active = true;
    fetch("/api/navigation", { cache: "no-store", credentials: "same-origin" })
      .then(async response => response.ok ? await response.json() as NavAccess : null)
      .then(result => { if (active) setAccess(result); })
      .catch(() => { if (active) setAccess(null); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [pathname]);

  if (pathname.startsWith("/auth/")) return null;
  const isActiveMember = access?.profileStatus === "ativo";
  const canSee = (link: NavLink) => {
    if (!loaded) return link.href === "/";
    if (link.admin) return Boolean(access?.isAdmin);
    if (link.activeMember) return Boolean(isActiveMember);
    if (!access || !isActiveMember) return false;
    if (access.isAdmin) return true;
    if (link.vicePresident && access.cargo === "vice_presidente") return true;
    return Boolean(link.module && access.permissions.some(
      permission => permission.modulo === link.module && permission.acao === "visualizar" && permission.permitido,
    ));
  };

  return <nav className="global-module-nav" aria-label="Navegação entre módulos">
    <Link href="/" className="global-module-brand"><FlamingoMark/><span><strong>Farmácia Jr.</strong><small>VICE-PRESIDÊNCIA · 2027</small></span></Link>
    <div className="global-module-links">{groups.map(group => {
      const links = group.links.filter(canSee);
      if (!links.length) return null;
      return <section className="global-module-group" key={group.title}>
        <h2 className="global-module-group-title">{group.title}</h2>
        {links.map(link => <Link key={link.href} href={link.href} className={"global-module-link" + (pathname===link.href||link.href!=="/"&&pathname.startsWith(link.href+"/")?" active":"")}><span aria-hidden="true">{link.icon}</span>{link.label}</Link>)}
      </section>;
    })}</div>
    <div className="global-module-footer"><span className="global-footer-symbol">✦</span><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><small>GESTÃO 2027</small></div>
  </nav>;
}
