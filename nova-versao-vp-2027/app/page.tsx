import { auth } from "@/lib/auth/server";
import { getCurrentAccess } from "@/lib/auth/permissions";
import SignOutButton from "@/components/auth/sign-out-button";
import InteractiveGuide from "@/components/guide/interactive-guide";

export const dynamic = "force-dynamic";

const navigation = [
  { section: "VISÃO GERAL", items: [{ id: "home", icon: "⌂", title: "Página inicial", href: "/" }, { id: "painel_executivo", icon: "▥", title: "Painel Executivo", href: "/painel-executivo" }] },
  { section: "COMERCIAL", items: [{ id: "precificacao", icon: "▤", title: "Precificação", href: "/precificacao" }] },
  { section: "FINANCEIRO", items: [{ id: "financeiro", icon: "↗", title: "Gestão Financeira", href: "/gestao-financeira" }, { id: "planejamento_departamental", icon: "▥", title: "Planejamento Departamental", href: "/planejamento-departamental" }, { id: "compras", icon: "🛍", title: "Compras e Solicitações", href: "/compras" }, { id: "conhecimento", icon: "▤", title: "Conhecimento e Transição", href: "/conhecimento" }, { id: "eventos", icon: "▦", title: "Planejamento de Eventos", href: "/eventos" }, { id: "reembolsos", icon: "↩", title: "Reembolsos", href: "/reembolsos" }, { id: "contratos", icon: "▣", title: "Gestão de Contratos", href: "/contratos" }] },
  { section: "ORGANIZAÇÃO", items: [{ id: "agenda", icon: "▦", title: "Agenda e Calendário", href: "/agenda" }, { id: "documentos", icon: "▤", title: "Gestão Documental", href: "/documentos" }, { id: "equipe", icon: "♧", title: "Gestão e Desenvolvimento da Equipe", href: "/equipe" }, { id: "processos", icon: "☷", title: "Tarefas e Processos", href: "/processos" }] },
  { section: "APRENDIZADO", items: [{ id: "academia", icon: "✧", title: "Academia da VP", href: "/academia" }] },
  { section: "ADMINISTRAÇÃO", items: [{ id: "riscos", icon: "⚠", title: "Gestão de Riscos", href: "/riscos" }, { id: "auditoria", icon: "◷", title: "Auditoria", href: "/auditoria" }] },
];

const shortcuts = [
  { id: "precificacao", icon: "▤", title: "Precificação", detail: "Cálculos e propostas comerciais", tone: "rose" },
  { id: "financeiro", icon: "↗", title: "Gestão Financeira", detail: "Orçamento, caixa e planejamento", tone: "rose" },
  { id: "planejamento_departamental", icon: "▥", title: "Planejamento Departamental", detail: "Orçamento previsto x realizado por área", tone: "lilac" },
  { id: "compras", icon: "🛍", title: "Compras e Solicitações", detail: "Pedidos, orçamentos e aprovações", tone: "peach" },
  { id: "conhecimento", icon: "▤", title: "Conhecimento e Transição", detail: "Memória institucional e passagem de gestão", tone: "lilac" },
  { id: "reembolsos", icon: "↩", title: "Reembolsos", detail: "Conferência e acompanhamento", tone: "peach" },
  { id: "documentos", icon: "▤", title: "Documentos", detail: "Arquivos e organização da VP", tone: "lilac" },
  { id: "eventos", icon: "▦", title: "Planejamento de Eventos", detail: "Orçamentos, gastos e resultados", tone: "peach" },
  { id: "contratos", icon: "▣", title: "Gestão de Contratos", detail: "Prazos, parcelas e recebimentos", tone: "sand" },
  { id: "processos", icon: "✓", title: "Processos e continuidade", detail: "Atividades e próximos prazos", tone: "mint" },
  { id: "agenda", icon: "▦", title: "Agenda e Calendário", detail: "Reuniões, eventos e prazos importantes", tone: "rose" },
  { id: "equipe", icon: "♧", title: "Gestão da Equipe", detail: "Desenvolvimento e acompanhamento", tone: "peach" },
  { id: "academia", icon: "✧", title: "Academia da VP", detail: "Tutoriais e materiais de apoio", tone: "blue" },
  { id: "riscos", icon: "⚠", title: "Gestão de Riscos", detail: "Prevenção e acompanhamento de riscos", tone: "rose" },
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
    (permission) => permission.modulo === (moduleId === "painel_executivo" ? "financeiro" : moduleId) && permission.acao === "visualizar" && permission.permitido,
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
          <section className="welcome"><div className="welcome-copy"><span className="eyebrow">SEU ESPAÇO DE GESTÃO · 2027</span><h1>Olá, {displayName.split(" ")[0]}! 💗<br />Seja bem-vinda ao espaço da <em>Vice-Presidência.</em></h1><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><div className="welcome-note"><span>✦</span> Um espaço para acompanhar, organizar e construir juntas.</div></div><div className="welcome-art" aria-label="Ilustração decorativa de flamingo"><div className="sun" /><div className="leaf leaf-one">⌁</div><div className="leaf leaf-two">⌁</div><div className="flamingo">🦩</div><div className="art-caption">cuidado em cada detalhe</div></div></section>
          <div className="section-heading"><div><span className="eyebrow">ACESSO RÁPIDO</span><h2>Por onde vamos começar?</h2></div><span className="subtle">Seus espaços de trabalho</span></div>
          <section className="shortcut-grid">
            {shortcuts.filter((item) => canView(item.id)).map((item) => <a className="shortcut" href={item.id === "reembolsos" ? "/reembolsos" : item.id === "financeiro" ? "/gestao-financeira" : item.id === "planejamento_departamental" ? "/planejamento-departamental" : item.id === "compras" ? "/compras" : item.id === "conhecimento" ? "/conhecimento" : item.id === "processos" ? "/processos" : item.id === "documentos" ? "/documentos" : item.id === "eventos" ? "/eventos" : item.id === "contratos" ? "/contratos" : item.id === "precificacao" ? "/precificacao" : item.id === "equipe" ? "/equipe" : item.id === "agenda" ? "/agenda" : item.id === "academia" ? "/academia" : item.id === "riscos" ? "/riscos" : "#"} key={item.id}><div className={`shortcut-icon ${item.tone}`}>{item.icon}</div><div className="shortcut-text"><strong>{item.title}</strong><span>{item.detail}</span></div><span className="arrow">↗</span></a>)}
            {access.isAdmin && <a className="shortcut" href="/configuracoes/usuarios"><div className="shortcut-icon rose">♙</div><div className="shortcut-text"><strong>Gerenciar Usuárias</strong><span>Equipe, convites e permissões</span></div><span className="arrow">↗</span></a>}
          </section>
          <div className="lower-grid">
            <section className="panel tasks-panel"><div className="panel-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>O que merece atenção</h2></div><span className="count">Equipe VP</span></div><div className="notice-item"><span className="notice-dot" /><div><strong>Organize as demandas da equipe</strong><p>Cadastre tarefas, defina responsáveis e acompanhe cada entrega no quadro de atividades.</p></div></div><a className="text-link" href="/processos">Abrir Tarefas e Processos <span>→</span></a></section>
            <section className="panel notice-panel"><div className="panel-heading"><div><span className="eyebrow">LEMBRETES</span><h2>Fique por dentro</h2></div><span className="notice-icon">♧</span></div><div className="notice-item"><span className="notice-dot" /><div><strong>Seu espaço está sendo preparado</strong><p>As notificações e os prazos aparecerão aqui quando os módulos estiverem conectados.</p></div></div><div className="notice-footer">As informações serão personalizadas conforme seu acesso.</div></section>
          </div>
          <footer className="footer"><span>FARMÁCIA JR. CONSULTORIA UFMG</span><span>Feito com cuidado para a VP <b>♥</b></span></footer>
        </div>
      </section>
    </main>
  );
}
