import { auth } from "@/lib/auth/server";
import { getCurrentAccess } from "@/lib/auth/permissions";
import SignOutButton from "@/components/auth/sign-out-button";
import InteractiveGuide from "@/components/guide/interactive-guide";
import HomeAttention from "@/components/home/home-attention";

export const dynamic = "force-dynamic";

const navigation = [
  { section: "VISÃO GERAL", items: [{ id: "home", icon: "⌂", title: "Página inicial", href: "/" }, { id: "painel_executivo", icon: "▥", title: "Painel Executivo", href: "/painel-executivo" }] },
  { section: "COMERCIAL", items: [{ id: "precificacao", icon: "▤", title: "Precificação", href: "/precificacao" }] },
  { section: "FINANCEIRO", items: [{ id: "financeiro", group: "Financeiro", icon: "↗", title: "Gestão Financeira", href: "/gestao-financeira" }, { id: "planejamento_departamental", group: "Financeiro", icon: "▥", title: "Planejamento Departamental", href: "/planejamento-departamental" }, { id: "compras", group: "Financeiro", icon: "🛍", title: "Compras e Solicitações", href: "/compras" }, { id: "conhecimento", group: "Equipe", icon: "▤", title: "Conhecimento e Transição", href: "/conhecimento" }, { id: "eventos", group: "Operação", icon: "▦", title: "Planejamento de Eventos", href: "/eventos" }, { id: "reembolsos", group: "Financeiro", icon: "↩", title: "Reembolsos", href: "/reembolsos" }, { id: "contratos", group: "Financeiro", icon: "▣", title: "Gestão de Contratos", href: "/contratos" }] },
  { section: "ORGANIZAÇÃO", items: [{ id: "agenda", group: "Operação", icon: "▦", title: "Agenda e Calendário", href: "/agenda" }, { id: "documentos", group: "Operação", icon: "▤", title: "Gestão Documental", href: "/documentos" }, { id: "equipe", group: "Equipe", icon: "♧", title: "Gestão e Desenvolvimento da Equipe", href: "/equipe" }, { id: "processos", group: "Operação", icon: "☷", title: "Tarefas e Processos", href: "/processos" }] },
  { section: "APRENDIZADO", items: [{ id: "academia", group: "Equipe", icon: "✧", title: "Academia da VP", href: "/academia" }] },
  { section: "ADMINISTRAÇÃO", items: [{ id: "riscos", group: "Operação", icon: "⚠", title: "Gestão de Riscos", href: "/riscos" }, { id: "auditoria", icon: "◷", title: "Auditoria", href: "/auditoria" }] },
];

const shortcuts = [
  { id: "precificacao", group: "Financeiro", icon: "％", title: "Precificação", detail: "Cálculos e propostas comerciais", tone: "rose" },
  { id: "financeiro", group: "Financeiro", icon: "↗", title: "Gestão Financeira", detail: "Orçamento, caixa e planejamento", tone: "rose" },
  { id: "planejamento_departamental", group: "Financeiro", icon: "▥", title: "Planejamento Departamental", detail: "Orçamento previsto x realizado por área", tone: "lilac" },
  { id: "compras", group: "Financeiro", icon: "🛍", title: "Compras e Solicitações", detail: "Pedidos, orçamentos e aprovações", tone: "peach" },
  { id: "reembolsos", group: "Financeiro", icon: "↩", title: "Reembolsos", detail: "Conferência e acompanhamento", tone: "peach" },
  { id: "contratos", group: "Financeiro", icon: "▣", title: "Gestão de Contratos", detail: "Prazos, parcelas e recebimentos", tone: "sand" },
  { id: "eventos", group: "Operação", icon: "✧", title: "Planejamento de Eventos", detail: "Orçamentos, gastos e resultados", tone: "peach" },
  { id: "agenda", group: "Operação", icon: "◷", title: "Agenda e Calendário", detail: "Reuniões, eventos e prazos importantes", tone: "rose" },
  { id: "processos", group: "Operação", icon: "✓", title: "Processos e continuidade", detail: "Atividades e próximos prazos", tone: "mint" },
  { id: "documentos", group: "Operação", icon: "▧", title: "Documentos", detail: "Arquivos e organização da VP", tone: "lilac" },
  { id: "riscos", group: "Operação", icon: "⚠", title: "Gestão de Riscos", detail: "Prevenção e acompanhamento de riscos", tone: "rose" },
  { id: "equipe", group: "Equipe", icon: "♧", title: "Gestão da Equipe", detail: "Desenvolvimento e acompanhamento", tone: "peach" },
  { id: "academia", group: "Equipe", icon: "✧", title: "Academia da VP", detail: "Tutoriais e materiais de apoio", tone: "blue" },
  { id: "conhecimento", group: "Equipe", icon: "⌘", title: "Conhecimento e Transição", detail: "Memória institucional e passagem de gestão", tone: "lilac" },
];

const tasks = [
  { label: "Revisar comprovantes recebidos", owner: "Documentação e Reembolsos", date: "Hoje", state: "A fazer" },
  { label: "Preparar acompanhamento do mês", owner: "Finanças e Resultados", date: "Amanhã", state: "Em andamento" },
  { label: "Atualizar documentos do período", owner: "Vice-Diretoria", date: "18 dez", state: "A fazer" },
];

export default async function Home() {
  const [{ data: session }, access] = await Promise.all([auth.getSession(), getCurrentAccess()]);
  if (!session?.user || !access || access.profileStatus !== "ativo") {
    return <main className="shell"><section className="workspace"><div className="content"><h1>Seu acesso precisa ser regularizado.</h1><p>Entre novamente ou procure a Vice-Presidente.</p><SignOutButton /></div></section></main>;
  }
  const canView = (moduleId: string) => access.isAdmin || access.permissions.some(
    (permission) => permission.modulo === moduleId && permission.acao === "visualizar" && permission.permitido,
  );
  const displayName = access.displayName;
  const visibleNavigation = navigation.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.id === "home" || canView(item.id)),
  })).filter((group) => group.items.length > 0);

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">🦩</div><div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div></div>
        {visibleNavigation.map((group) => <div key={group.section}><div className="side-label">{group.section}</div>{group.items.map((item) => <a className={"nav-item " + (item.id === "home" ? "active" : "")} href={item.href} key={item.id}><span>{item.icon}</span> {item.title}</a>)}</div>)}
        {access.isAdmin && <><div className="side-label">CONFIGURAÇÕES</div><a className="nav-item" href="/configuracoes/usuarios"><span>♙</span> Gerenciamento de Usuárias</a></>}
        <div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><span>GESTÃO 2027</span></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="crumb">Vice-Presidência <span>/</span> Página inicial</div>
          <div className="top-actions"><InteractiveGuide userId={access.userId} modules={visibleNavigation.flatMap(group=>group.items.map(item=>({id:item.id,title:item.title,href:item.href})))}/><button aria-label="Notificações" className="icon-button">♧<i /></button><div className="avatar">{access.photoUrl ? <img src={access.photoUrl} alt={"Foto de " + displayName} /> : displayName.slice(0, 2).toUpperCase()}</div><div className="profile"><strong>{displayName}</strong><span>{session.user.email || "Gestão 2027"}</span></div><SignOutButton /></div>
        </header>
        <div className="content">
          <section className="welcome"><div className="welcome-copy"><span className="eyebrow">SEU ESPAÇO DE GESTÃO · 2027</span><h1>Olá, {displayName.split(" ")[0]}! 💗<br />Seja bem-vinda ao espaço da <em>Vice-Presidência.</em></h1><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><div className="welcome-note"><span>✦</span> Um espaço para acompanhar, organizar e construir juntas.</div></div><div className="welcome-art" aria-label="Ilustração decorativa de flamingo"><div className="flamingo-badge" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M37 12c-8-7-19-3-20 7-1 8 5 13 12 13 5 0 8-3 10-7-1 10-7 16-14 20-5 3-8 7-8 12h7c1-5 5-7 10-9 10-5 16-14 16-26 0-8-5-14-13-16Z" fill="#fff"/><path d="M38 13c5 0 9 4 9 9 0 3-2 6-5 7-2-3-5-5-9-5-3 0-5 1-7 3-4-2-5-6-3-10 2-4 8-6 15-4Z" fill="#f7b4c8"/><path d="m43 17 16 4-15 5c1-3 0-6-1-9Z" fill="#87304f"/><circle cx="38" cy="16" r="1.7" fill="#70243f"/><path d="M19 53h-7m18 4h-8" stroke="#fff" strokeWidth="3" strokeLinecap="round"/></svg></div><div className="leaf leaf-one">⌁</div><div className="leaf leaf-two">⌁</div><div className="art-caption">cuidado em cada detalhe</div></div></section>
          <HomeAttention canViewReimbursements={canView("reembolsos")} canViewAgenda={canView("agenda")} />
          <div className="section-heading"><div><span className="eyebrow">ACESSO RÁPIDO</span><h2>Por onde vamos começar?</h2></div><span className="subtle">Seus espaços de trabalho</span></div>
          {(["Financeiro", "Operação", "Equipe"] as const).map((group) => <section className="home-module-group" key={group}><div className="home-group-heading"><h3>{group}</h3><span>{shortcuts.filter((item) => item.group === group && canView(item.id)).length + (group === "Equipe" && access.isAdmin ? 1 : 0)} módulos</span></div><div className="shortcut-grid">{shortcuts.filter((item) => item.group === group && canView(item.id)).map((item) => <a className="shortcut" href={item.id === "reembolsos" ? "/reembolsos" : item.id === "financeiro" ? "/gestao-financeira" : item.id === "planejamento_departamental" ? "/planejamento-departamental" : item.id === "compras" ? "/compras" : item.id === "conhecimento" ? "/conhecimento" : item.id === "processos" ? "/processos" : item.id === "documentos" ? "/documentos" : item.id === "eventos" ? "/eventos" : item.id === "contratos" ? "/contratos" : item.id === "precificacao" ? "/precificacao" : item.id === "equipe" ? "/equipe" : item.id === "agenda" ? "/agenda" : item.id === "academia" ? "/academia" : item.id === "riscos" ? "/riscos" : "#"} key={item.id}><div className={`shortcut-icon ${item.tone}`}>{item.icon}</div><div className="shortcut-text"><strong>{item.title}</strong><span>{item.detail}</span></div><span className="arrow">↗</span></a>)}{group === "Equipe" && access.isAdmin && <a className="shortcut" href="/configuracoes/usuarios"><div className="shortcut-icon rose">♙</div><div className="shortcut-text"><strong>Gerenciar Usuárias</strong><span>Equipe, convites e permissões</span></div><span className="arrow">↗</span></a>}</div></section>)}
          
          <footer className="footer"><span>FARMÁCIA JR. CONSULTORIA UFMG</span><span>Feito com cuidado para a VP <b>♥</b></span></footer>
        </div>
      </section>
    </main>
  );
}
