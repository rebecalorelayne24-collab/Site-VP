const shortcuts = [
  { icon: "↗", title: "Gestão Financeira", detail: "Orçamento, caixa e planejamento", tone: "rose" },
  { icon: "↩", title: "Reembolsos", detail: "Conferência e acompanhamento", tone: "peach" },
  { icon: "▤", title: "Documentos", detail: "Arquivos e organização da VP", tone: "lilac" },
  { icon: "▣", title: "Contratos", detail: "Prazos e obrigações", tone: "sand" },
  { icon: "✓", title: "Tarefas", detail: "Atividades e próximos prazos", tone: "mint" },
  { icon: "✧", title: "Academia da VP", detail: "Tutoriais e materiais de apoio", tone: "blue" },
];

const tasks = [
  { label: "Revisar comprovantes recebidos", owner: "Documentação e Reembolsos", date: "Hoje", state: "A fazer" },
  { label: "Preparar acompanhamento do mês", owner: "Finanças e Resultados", date: "Amanhã", state: "Em andamento" },
  { label: "Atualizar documentos do período", owner: "Vice-Diretoria", date: "18 dez", state: "A fazer" },
];

import { auth } from "@/lib/auth/server";
import SignOutButton from "@/components/auth/sign-out-button";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { data: session } = await auth.getSession();
  const displayName = session?.user?.name || "Integrante da VP";
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">🦩</div>
          <div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div>
        </div>
        <div className="side-label">VISÃO GERAL</div>
        <a className="nav-item active" href="#"><span>⌂</span> Página inicial</a>
        <a className="nav-item" href="#"><span>▥</span> Painel Executivo</a>
        <div className="side-label">FINANCEIRO</div>
        <a className="nav-item" href="#"><span>↗</span> Gestão Financeira</a>
        <a className="nav-item" href="#"><span>↩</span> Reembolsos</a>
        <a className="nav-item" href="#"><span>▣</span> Acompanhamento Financeiro e Contratual</a>
        <div className="side-label">ORGANIZAÇÃO</div>
        <a className="nav-item" href="#"><span>▤</span> Gestão Documental</a>
        <a className="nav-item" href="#"><span>♧</span> Gestão e Desenvolvimento da Equipe</a>
        <a className="nav-item" href="#"><span>☷</span> Processos e Continuidade</a>
        <div className="side-label">APRENDIZADO</div>
        <a className="nav-item" href="#"><span>✧</span> Academia da VP</a>
        <div className="side-label">ADMINISTRAÇÃO</div>
        <a className="nav-item" href="#"><span>◷</span> Auditoria</a>
        <a className="nav-item" href="#"><span>⚙</span> Saúde e Segurança</a>
        <a className="nav-item" href="#"><span>☼</span> Configurações</a>
        <a className="nav-item" href="/configuracoes/usuarios"><span>♙</span> Gerenciamento de Usuárias</a>
        <div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><span>GESTÃO 2027</span></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="crumb">Vice-Presidência <span>/</span> Página inicial</div>
          <div className="top-actions"><button aria-label="Notificações" className="icon-button">♧<i /></button><div className="avatar">{displayName.slice(0, 2).toUpperCase()}</div><div className="profile"><strong>{displayName}</strong><span>{session?.user?.email || "Gestão 2027"}</span></div><SignOutButton /></div>
        </header>

        <div className="content">
          <section className="welcome">
            <div className="welcome-copy">
              <span className="eyebrow">SEU ESPAÇO DE GESTÃO · 2027</span>
              <h1>Olá, seja bem-vinda<br />ao espaço da <em>Vice-Presidência.</em></h1>
              <p>Organização, cuidado e estratégia para fazer a VP acontecer.</p>
              <div className="welcome-note"><span>✦</span> Um espaço para acompanhar, organizar e construir juntas.</div>
            </div>
            <div className="welcome-art" aria-label="Ilustração decorativa de flamingo"><div className="sun" /><div className="leaf leaf-one">⌁</div><div className="leaf leaf-two">⌁</div><div className="flamingo">🦩</div><div className="art-caption">cuidado em cada detalhe</div></div>
          </section>

          <div className="section-heading"><div><span className="eyebrow">ACESSO RÁPIDO</span><h2>Por onde vamos começar?</h2></div><span className="subtle">Seus espaços de trabalho</span></div>
          <section className="shortcut-grid">
            {shortcuts.map((item) => <a className="shortcut" href="#" key={item.title}><div className={`shortcut-icon ${item.tone}`}>{item.icon}</div><div className="shortcut-text"><strong>{item.title}</strong><span>{item.detail}</span></div><span className="arrow">↗</span></a>)}
            <a className="shortcut" href="/configuracoes/usuarios"><div className="shortcut-icon rose">♙</div><div className="shortcut-text"><strong>Gerenciar Usuárias</strong><span>Equipe, convites e permissões</span></div><span className="arrow">↗</span></a>
          </section>

          <div className="lower-grid">
            <section className="panel tasks-panel">
              <div className="panel-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>O que merece atenção</h2></div><span className="count">03 itens</span></div>
              <div className="task-list">{tasks.map((task) => <div className="task" key={task.label}><div className="task-check" /><div className="task-info"><strong>{task.label}</strong><span>{task.owner}</span></div><div className="task-meta"><span>{task.date}</span><small>{task.state}</small></div></div>)}</div>
              <a className="text-link" href="#">Ver todas as tarefas <span>→</span></a>
            </section>
            <section className="panel notice-panel">
              <div className="panel-heading"><div><span className="eyebrow">LEMBRETES</span><h2>Fique por dentro</h2></div><span className="notice-icon">♧</span></div>
              <div className="notice-item"><span className="notice-dot" /><div><strong>Seu espaço está sendo preparado</strong><p>As notificações e os prazos aparecerão aqui quando os módulos estiverem conectados.</p></div></div>
              <div className="notice-footer">As informações serão personalizadas conforme seu acesso.</div>
            </section>
          </div>
          <footer className="footer"><span>FARMÁCIA JR. CONSULTORIA UFMG</span><span>Feito com cuidado para a VP <b>♥</b></span></footer>
        </div>
      </section>
    </main>
  );
}
