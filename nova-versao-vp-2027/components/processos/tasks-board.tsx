"use client";

import { useEffect, useMemo, useState } from "react";

type Member = { user_id: string; nome_exibicao: string; foto_perfil_url: string | null; status: string };
type Task = { id: string; titulo: string; descricao: string | null; status: string; prioridade: string; responsavel_user_id: string | null; para_todas_assessoras?: boolean; prazo: string | null; responsavel?: Member | null; solicitante?: Member | null };
type HistoryEntry = { id: number; ator_user_id: string | null; acao: string; entidade_id: string | null; detalhes: Record<string, unknown>; ocorrido_em: string; ator?: Member | null };
const columns = [
  { id: "a_fazer", title: "A fazer", tone: "#8b7890" },
  { id: "em_andamento", title: "Em andamento", tone: "#c47791" },
  { id: "concluida", title: "Concluídas", tone: "#5f927e" },
];
const priorityLabels: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta", urgente: "Urgente" };
const dateLabel = (value: string | null) => value ? new Date(value + "T12:00:00").toLocaleDateString("pt-BR") : "Sem prazo";
const localDate = (value: string) => { const [year, month, day] = value.split("-").map(Number); return new Date(year, month - 1, day); };
const dueState = (value: string | null, status: string) => {
  if (!value) return "no-date";
  if (status === "concluida" || status === "cancelada") return "normal";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = localDate(value); due.setHours(0, 0, 0, 0);
  const days = Math.round((due.getTime() - today.getTime()) / 86400000);
  return days < 0 ? "overdue" : days === 0 ? "today" : days <= 3 ? "soon" : "normal";
};
const dueLabel = (value: string | null, status: string) => {
  const state = dueState(value, status);
  return state === "overdue" ? "Atrasada" : state === "today" ? "Vence hoje" : state === "soon" ? "Próximo do prazo" : dateLabel(value);
};
const historyAction = (value: string) => ({ tarefa_criada: "Tarefa criada", tarefa_atualizada: "Tarefa atualizada", tarefa_cancelada: "Tarefa cancelada", tarefa_concluida: "Tarefa concluída", email_tarefa_enviado: "E-mail enviado", email_tarefa_falhou: "Falha no envio do e-mail" } as Record<string, string>)[value] || value.replaceAll("_", " ");

export default function TasksBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPriority, setEditPriority] = useState("media");
  const [editDueDate, setEditDueDate] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [editAllAssessors, setEditAllAssessors] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterOwner, setFilterOwner] = useState("all");
  const [filterDue, setFilterDue] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("media");
  const [dueDate, setDueDate] = useState("");
  const [owner, setOwner] = useState("");
  const [allAssessors, setAllAssessors] = useState(false);
  const [success, setSuccess] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/processos/tarefas", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível carregar as tarefas.");
      setTasks(data.tasks || []); setMembers(data.members || []); setHistory(data.history || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao carregar tarefas."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const visibleTasks = useMemo(() => tasks.filter(task => {
    const matchesSearch = (task.titulo + " " + (task.descricao || "") + " " + (task.responsavel?.nome_exibicao || "")).toLowerCase().includes(search.toLowerCase());
    const matchesPriority = filterPriority === "all" || task.prioridade === filterPriority;
    const matchesOwner = filterOwner === "all" || (filterOwner === "all-assessors" ? Boolean(task.para_todas_assessoras) : task.responsavel_user_id === filterOwner);
    const state = dueState(task.prazo, task.status);
    const matchesDue = filterDue === "all" || (filterDue === "overdue" && state === "overdue") || (filterDue === "today" && state === "today") || (filterDue === "soon" && (state === "today" || state === "soon")) || (filterDue === "no-date" && state === "no-date");
    return matchesSearch && matchesPriority && matchesOwner && matchesDue;
  }), [tasks, search, filterPriority, filterOwner, filterDue]);
  const openCount = tasks.filter(task => task.status !== "concluida" && task.status !== "cancelada").length;
  const overdueCount = tasks.filter(task => dueState(task.prazo, task.status) === "overdue").length;
  const completedCount = tasks.filter(task => task.status === "concluida").length;

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    const formData = new FormData(event.currentTarget);
    const selectedOwner = String(formData.get("responsavel_user_id") || "").trim();
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/processos/tarefas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: title, descricao: description, prioridade: priority, prazo: dueDate, responsavel_user_id: allAssessors ? "" : selectedOwner, para_todas_assessoras: allAssessors }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível cadastrar a tarefa.");
      if (data.emailSummary?.failed) setSuccess("Tarefa cadastrada, mas " + data.emailSummary.failed + " aviso(s) por e-mail não foram confirmados. O registro da falha foi mantido.");
      else if (data.emailSummary?.sent) setSuccess("Tarefa cadastrada e aviso(s) por e-mail enviado(s).");
      setTitle(""); setDescription(""); setPriority("media"); setDueDate(""); setOwner(""); setAllAssessors(false); setShowForm(false);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao cadastrar tarefa."); }
    finally { setSaving(false); }
  }

  async function moveTask(task: Task, status: string) {
    setError("");
    try {
      const response = await fetch("/api/processos/tarefas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, status }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível atualizar a tarefa.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao atualizar tarefa."); }
  }

  function beginEdit(task: Task) {
    setEditing(task.id); setEditTitle(task.titulo); setEditDescription(task.descricao || "");
    setEditPriority(task.prioridade); setEditDueDate(task.prazo || "");
    setEditOwner(task.responsavel_user_id || ""); setEditAllAssessors(Boolean(task.para_todas_assessoras));
    setError(""); setSuccess("");
  }

  async function saveEdit(task: Task) {
    if (!editTitle.trim()) { setError("Informe o título da tarefa."); return; }
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/processos/tarefas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, titulo: editTitle.trim(), descricao: editDescription, prioridade: editPriority, prazo: editDueDate, responsavel_user_id: editAllAssessors ? null : editOwner || null, para_todas_assessoras: editAllAssessors }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar as alterações.");
      setEditing(null); setSuccess("Tarefa atualizada com sucesso."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao salvar tarefa."); }
    finally { setSaving(false); }
  }

  async function cancelTask(task: Task) {
    if (!window.confirm("Cancelar a tarefa “" + task.titulo + "”? Ela continuará registrada no histórico.")) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/processos/tarefas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, status: "cancelada" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível cancelar a tarefa.");
      setSuccess("Tarefa cancelada. O registro foi preservado."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao cancelar tarefa."); }
    finally { setSaving(false); }
  }

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="/"><div className="brand-mark">🦩</div><div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div></a>
      <div className="side-label">VISÃO GERAL</div><a className="nav-item" href="/">⌂ Página inicial</a>
      <div className="side-label">ORGANIZAÇÃO</div><a className="nav-item active" href="/processos">☷ Tarefas e Processos</a>
      <div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Organização, cuidado e estratégia para fazer a VP acontecer.</p><span>GESTÃO 2027</span></div>
    </aside>
    <section className="workspace">
      <header className="topbar"><div className="crumb">Vice-Presidência <span>/</span> Organização <span>/</span> Tarefas e Processos</div><a className="text-link" href="/">Voltar ao início →</a></header>
      <div className="content">
        <section className="section-heading" style={{ alignItems: "end" }}>
          <div><span className="eyebrow">ORGANIZAÇÃO INTERNA</span><h1 style={{ fontSize: "clamp(1.8rem,3vw,2.5rem)", margin: "8px 0" }}>Tarefas e Processos</h1><p className="subtle">Distribua responsabilidades, acompanhe prazos e visualize o andamento das atividades da VP.</p></div>
          <button className="primary-button" onClick={() => setShowForm(value => !value)}>{showForm ? "Fechar formulário" : "+ Nova tarefa"}</button>
        </section>
        {error && <div role="alert" className="error-banner">{error}</div>}
        {success && <div role="status" className="success-banner">{success}</div>}
        {showForm && <form onSubmit={createTask} className="panel task-create-form" style={{ marginBottom: 22, display: "grid", gap: 14 }}>
          <div className="panel-heading"><div><span className="eyebrow">NOVA DEMANDA</span><h2>Cadastrar tarefa</h2></div></div>
          <label className="field-label">Título<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Preparar relatório mensal" /></label>
          <label className="field-label">Descrição<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Detalhes, orientações e entregáveis..." rows={3} /></label>
          <div className="form-grid">
            <label className="field-label">Responsável<select name="responsavel_user_id" value={owner} disabled={allAssessors} onChange={e => setOwner(e.target.value)}><option value="">A definir</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.nome_exibicao}</option>)}</select></label>
            <label className="field-label">Prazo<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
            <label className="field-label">Prioridade<select value={priority} onChange={e => setPriority(e.target.value)}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label>
          </div>
          <label className="all-assessors-option"><input type="checkbox" checked={allAssessors} onChange={e => { setAllAssessors(e.target.checked); if (e.target.checked) setOwner(""); }} /> Destinar esta tarefa a todas as assessoras</label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving}>{saving ? "Salvando..." : "Salvar tarefa"}</button></div>
        </form>}
        <section className="task-summary">
          <div><span>Tarefas em aberto</span><strong>{openCount}</strong></div>
          <div className={overdueCount ? "summary-overdue" : ""}><span>Com prazo vencido</span><strong>{overdueCount}</strong></div>
          <div><span>Concluídas</span><strong>{completedCount}</strong></div>
        </section>
        <div className="panel task-filters" style={{ marginBottom: 20, padding: "14px 18px" }}>
          <label className="field-label search-field">Buscar tarefas<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Título, descrição ou responsável..." /></label>
          <label className="field-label">Prioridade<select value={filterPriority} onChange={e => setFilterPriority(e.target.value)}><option value="all">Todas</option><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label>
          <label className="field-label">Responsável<select value={filterOwner} onChange={e => setFilterOwner(e.target.value)}><option value="all">Todas</option><option value="all-assessors">Todas as assessoras</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.nome_exibicao}</option>)}</select></label>
          <label className="field-label">Prazo<select value={filterDue} onChange={e => setFilterDue(e.target.value)}><option value="all">Todos</option><option value="overdue">Atrasadas</option><option value="today">Vencem hoje</option><option value="soon">Próximos 3 dias</option><option value="no-date">Sem prazo</option></select></label>
        </div>
        {loading ? <div className="panel">Carregando tarefas...</div> : <div className="kanban-grid">{columns.map(column => {
          const items = visibleTasks.filter(task => task.status === column.id);
          return <section className="kanban-column" key={column.id}>
            <div className="kanban-heading"><span><i style={{ background: column.tone }} />{column.title}</span><b>{items.length}</b></div>
            {items.length === 0 && <div className="kanban-empty">Nenhuma tarefa nesta etapa.</div>}
            {items.map(task => <article className="task-card" key={task.id}>
              <div className="task-card-top"><span className={"priority priority-" + task.prioridade}>{priorityLabels[task.prioridade] || task.prioridade}</span><span className={"task-due due-" + dueState(task.prazo, task.status)}>{dueLabel(task.prazo, task.status)}</span></div>
              <h3>{task.titulo}</h3>
              {task.descricao && <p>{task.descricao}</p>}
              <div className="task-owner">{task.responsavel?.foto_perfil_url ? <img src={task.responsavel.foto_perfil_url} alt="" /> : <span className="task-owner-initial">{task.responsavel?.nome_exibicao?.slice(0,1) || "?"}</span>}<span><strong>Responsável pela execução:</strong> {task.para_todas_assessoras ? "Todas as assessoras" : task.responsavel?.nome_exibicao || "A definir"}</span></div>
              <div className="task-requester"><strong>Solicitada por:</strong> {task.solicitante?.nome_exibicao || "Integrante"}</div>
              {editing === task.id ? <div className="edit-task-form">
                <label className="field-label">Título<input value={editTitle} onChange={e => setEditTitle(e.target.value)} /></label>
                <label className="field-label">Descrição<textarea rows={3} value={editDescription} onChange={e => setEditDescription(e.target.value)} /></label>
                <div className="edit-fields">
                  <label className="field-label">Responsável<select value={editOwner} disabled={editAllAssessors} onChange={e => setEditOwner(e.target.value)}><option value="">A definir</option>{members.map(member => <option key={member.user_id} value={member.user_id}>{member.nome_exibicao}</option>)}</select></label>
                  <label className="field-label">Prazo<input type="date" value={editDueDate} onChange={e => setEditDueDate(e.target.value)} /></label>
                  <label className="field-label">Prioridade<select value={editPriority} onChange={e => setEditPriority(e.target.value)}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label>
                </div>
                <label className="all-assessors-option"><input type="checkbox" checked={editAllAssessors} onChange={e => { setEditAllAssessors(e.target.checked); if (e.target.checked) setEditOwner(""); }} /> Destinar a todas as assessoras</label>
                <div className="task-card-actions"><button disabled={saving} onClick={() => void saveEdit(task)}>{saving ? "Salvando..." : "Salvar alterações"}</button><button onClick={() => setEditing(null)}>Fechar</button></div>
              </div> : <div className="task-card-actions">
                <button onClick={() => beginEdit(task)}>Editar</button>
                {column.id !== "a_fazer" && <button onClick={() => moveTask(task, "a_fazer")}>← A fazer</button>}
                {column.id !== "em_andamento" && <button onClick={() => moveTask(task, "em_andamento")}>Em andamento</button>}
                {column.id !== "concluida" && <button onClick={() => moveTask(task, "concluida")}>Concluir ✓</button>}
                {task.status !== "cancelada" && <button className="cancel-task" onClick={() => void cancelTask(task)}>Cancelar tarefa</button>}
              </div>}
            </article>)}
          </section>;
        })}</div>}
        <section className="panel history-panel" style={{ marginTop: 20 }}>
          <div className="panel-heading" style={{ alignItems: "center" }}><div><span className="eyebrow">RASTREABILIDADE</span><h2>Histórico de atividades</h2><p className="subtle">Alterações, conclusões, cancelamentos e registros de notificações.</p></div><button className="secondary-button" onClick={() => setHistoryOpen(value => !value)}>{historyOpen ? "Ocultar histórico" : "Ver histórico"}</button></div>
          {historyOpen && <div className="history-list">{history.length === 0 ? <p className="subtle">Nenhum registro disponível. O histórico será preenchido conforme as tarefas forem movimentadas.</p> : history.map(entry => <div className="history-entry" key={entry.id}><div><strong>{historyAction(entry.acao)}</strong><span>{entry.ator?.nome_exibicao || "Sistema"} · {entry.entidade_id ? tasks.find(task => task.id === entry.entidade_id)?.titulo || "Tarefa" : "Tarefa"}</span></div><time>{new Date(entry.ocorrido_em).toLocaleString("pt-BR")}</time></div>)}</div>}
        </section>
        <div className="notice-footer" style={{ marginTop: 18 }}>As tarefas canceladas permanecem registradas, mas não aparecem nas três colunas do quadro.</div>
      </div>
    </section>
    <style jsx>{`
      .primary-button,.secondary-button{border:0;border-radius:12px;padding:11px 16px;font-weight:700;cursor:pointer}
      .primary-button{background:#c75a88;color:white}.primary-button:disabled{opacity:.6;cursor:wait}
      .secondary-button{background:#f5edf1;color:#70485b}
      .field-label{display:grid;gap:7px;color:#674d5a;font-size:13px;font-weight:650}
      .field-label input,.field-label textarea,.field-label select{width:100%;border:1px solid #eadde4;border-radius:10px;padding:11px 12px;background:#fff;color:#352a31;font:inherit}
      .form-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .error-banner{padding:12px 15px;border-radius:12px;background:#fff0f0;color:#a33b48;margin-bottom:16px}.success-banner{padding:12px 15px;border-radius:12px;background:#edf7f0;color:#356b4b;margin-bottom:16px}.all-assessors-option{display:flex;align-items:center;gap:9px;color:#684d5a;font-size:13px;font-weight:650}.all-assessors-option input{accent-color:#c75a88;width:16px;height:16px}
      .task-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 16px}.task-summary>div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:13px 16px;background:#fff;border:1px solid #eee5ea;border-radius:13px;color:#806d78;font-size:12px}.task-summary strong{font-size:21px;color:#59414d}.task-summary .summary-overdue strong{color:#b34d60}
      .task-filters{display:grid;grid-template-columns:minmax(220px,2fr) repeat(3,minmax(130px,1fr));gap:12px;align-items:end}.task-filters .field-label input,.task-filters .field-label select{padding:9px 10px;font-size:12px}
      .kanban-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start}
      .kanban-column{background:#faf7f9;border:1px solid #eee5ea;border-radius:16px;padding:14px;min-height:230px}
      .kanban-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:13px;font-weight:750;color:#513b47}
      .kanban-heading span{display:flex;align-items:center;gap:9px}.kanban-heading i{width:9px;height:9px;border-radius:50%}.kanban-heading b{font-size:12px;background:#eee5ea;padding:3px 8px;border-radius:20px}
      .kanban-empty{padding:24px 10px;text-align:center;color:#9a8791;font-size:13px}
      .task-card{background:#fff;border:1px solid #eee4e9;border-radius:13px;padding:14px;margin-bottom:11px;box-shadow:0 4px 16px #54334708}
      .task-card-top{display:flex;justify-content:space-between;gap:8px;align-items:center}.priority{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;padding:4px 7px;border-radius:6px;background:#f2edf0;color:#725a67}.priority-alta{background:#fff0e7;color:#a85d34}.priority-urgente{background:#fde9ed;color:#b33f5c}.priority-baixa{background:#edf5f0;color:#4c8063}
      .task-due{font-size:11px;color:#8c7b85}.task-due.due-overdue{color:#b33f5c;font-weight:800;background:#fde9ed;padding:4px 7px;border-radius:6px}.task-due.due-today{color:#a85d34;font-weight:800;background:#fff0e7;padding:4px 7px;border-radius:6px}.task-due.due-soon{color:#936c2d;font-weight:750;background:#fff7e5;padding:4px 7px;border-radius:6px}.task-card h3{font-size:15px;margin:12px 0 6px;color:#45323d}.task-card p{font-size:12px;line-height:1.5;color:#786a72;margin:0 0 12px;white-space:pre-wrap}
      .task-owner{display:flex;align-items:center;gap:8px;font-size:12px;color:#76616c;border-top:1px solid #f2edf0;padding-top:10px}.task-owner strong,.task-requester strong{color:#59414d}.task-requester{font-size:11px;color:#8a7882;margin-top:6px;padding-left:33px}.task-owner img,.task-owner-initial{width:25px;height:25px;border-radius:50%;object-fit:cover}.task-owner-initial{display:grid;place-items:center;background:#f4dce7;color:#98546f;font-weight:750}
      .task-card-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:11px}.task-card-actions button{border:1px solid #eadde4;background:#fff;border-radius:8px;padding:6px 8px;font-size:10px;color:#79576a;cursor:pointer}
      .history-list{display:grid;gap:0;margin-top:14px}.history-entry{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:10px 0;border-top:1px solid #f0e8ed}.history-entry>div{display:grid;gap:3px;min-width:0}.history-entry strong{font-size:12px;line-height:1.35;color:#59414d}.history-entry span{font-size:11px;line-height:1.4;color:#8a7882}.history-entry time{flex-shrink:0;font-size:10px;line-height:1.4;color:#9a8992}
      @media(max-width:900px){.kanban-grid{grid-template-columns:1fr}.form-grid{grid-template-columns:1fr}.section-heading{align-items:start!important;flex-direction:column}.task-filters{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:560px){.task-summary{grid-template-columns:1fr}.task-filters{grid-template-columns:1fr}.history-entry{align-items:flex-start;flex-direction:column;gap:4px}}
    `}</style>
  </main>;
}
