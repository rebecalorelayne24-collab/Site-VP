"use client";

import { useEffect, useMemo, useState } from "react";

type AuditRecord = {
  id: number;
  ator_user_id: string | null;
  ator_nome: string;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  usuario_afetado_id: string | null;
  usuario_afetado_nome: string | null;
  detalhes: Record<string, unknown>;
  ocorrido_em: string;
};
type ApiData = { records: AuditRecord[]; limited: boolean };
const empty: ApiData = { records: [], limited: false };

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Data indisponível" : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
function humanize(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

export default function AuditLog() {
  const [data, setData] = useState<ApiData>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("todas");
  const [entity, setEntity] = useState("todas");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/auditoria", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar o histórico.");
      setData({ records: result.records || [], limited: Boolean(result.limited) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar a auditoria.");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const actions = useMemo(() => [...new Set(data.records.map(item => item.acao))].sort(), [data.records]);
  const entities = useMemo(() => [...new Set(data.records.map(item => item.entidade))].sort(), [data.records]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return data.records.filter(item => {
      const details = JSON.stringify(item.detalhes || {});
      const matchesText = !term || [item.ator_nome, item.usuario_afetado_nome || "", item.acao, item.entidade, item.entidade_id || "", details].join(" ").toLocaleLowerCase("pt-BR").includes(term);
      const day = item.ocorrido_em.slice(0, 10);
      return matchesText && (action === "todas" || item.acao === action) && (entity === "todas" || item.entidade === entity) && (!from || day >= from) && (!to || day <= to);
    });
  }, [data.records, search, action, entity, from, to]);

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="/"><div className="brand-mark">🦩</div><div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div></a>
      <div className="side-label">VISÃO GERAL</div><a className="nav-item" href="/">⌂ Página inicial</a>
      <div className="side-label">ADMINISTRAÇÃO</div><a className="nav-item active" href="/auditoria">◷ Auditoria</a>
      <div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Transparência, responsabilidade e rastreabilidade das ações da VP.</p><span>GESTÃO 2027</span></div>
    </aside>
    <section className="workspace">
      <header className="topbar"><div className="crumb">Vice-Presidência <span>/</span> Administração <span>/</span> Auditoria</div><a className="text-link" href="/">Voltar ao início →</a></header>
      <div className="content">
        <section className="welcome audit-welcome">
          <div className="welcome-copy"><span className="eyebrow">CONTROLE E RASTREABILIDADE · 2027</span><h1>Auditoria e <em>histórico de ações.</em> 🔎</h1><p>Consulte quem realizou cada ação registrada, o que foi afetado e quando aconteceu. Os registros são disponibilizados para consulta, sem edição ou exclusão por esta tela.</p></div>
          <div className="welcome-art" aria-hidden="true"><div className="sun" /><div className="flamingo">🦩</div><div className="art-caption">cada ação importa</div></div>
        </section>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <section className="audit-summary">
          <div className="panel"><span>Registros carregados</span><strong>{data.records.length}</strong><small>Eventos disponíveis no histórico</small></div>
          <div className="panel"><span>Tipos de ação</span><strong>{actions.length}</strong><small>Classificações encontradas</small></div>
          <div className="panel"><span>Áreas registradas</span><strong>{entities.length}</strong><small>Módulos ou entidades afetadas</small></div>
        </section>
        <section className="panel audit-filters">
          <div className="panel-heading"><div><span className="eyebrow">CONSULTA</span><h2>Filtrar histórico</h2></div><button className="secondary-button" type="button" onClick={() => { setSearch(""); setAction("todas"); setEntity("todas"); setFrom(""); setTo(""); }}>Limpar filtros</button></div>
          <div className="audit-filter-grid">
            <label className="field-label audit-search">Buscar<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Pessoa, ação, módulo, código ou detalhe..." /></label>
            <label className="field-label">Tipo de ação<select value={action} onChange={e => setAction(e.target.value)}><option value="todas">Todas as ações</option>{actions.map(item => <option key={item} value={item}>{humanize(item)}</option>)}</select></label>
            <label className="field-label">Área / entidade<select value={entity} onChange={e => setEntity(e.target.value)}><option value="todas">Todas as áreas</option>{entities.map(item => <option key={item} value={item}>{humanize(item)}</option>)}</select></label>
            <label className="field-label">De<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label className="field-label">Até<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
          </div>
        </section>
        <section className="panel audit-history">
          <div className="panel-heading"><div><span className="eyebrow">REGISTRO CRONOLÓGICO</span><h2>Histórico de atividades</h2></div><span className="count">{filtered.length} resultado(s)</span></div>
          {loading ? <p className="subtle">Carregando registros de auditoria...</p> : filtered.length === 0 ? <div className="audit-empty"><strong>Nenhum registro encontrado.</strong><p>Altere os filtros ou tente outra busca.</p></div> : <div className="audit-list">{filtered.map(item => <article className="audit-entry" key={item.id}>
            <div className="audit-entry-icon">◷</div>
            <div className="audit-entry-main"><div className="audit-entry-top"><strong>{humanize(item.acao)}</strong><time>{dateLabel(item.ocorrido_em)}</time></div><p><b>Responsável:</b> {item.ator_nome}</p><p><b>Área:</b> {humanize(item.entidade)}{item.entidade_id ? " · Registro " + item.entidade_id : ""}</p>{item.usuario_afetado_nome && <p><b>Usuária afetada:</b> {item.usuario_afetado_nome}</p>}
              <button type="button" className="audit-details-toggle" onClick={() => setExpanded(current => current === item.id ? null : item.id)}>{expanded === item.id ? "Ocultar detalhes −" : "Ver detalhes +"}</button>
              {expanded === item.id && <pre className="audit-details">{JSON.stringify(item.detalhes || {}, null, 2)}</pre>}
            </div>
          </article>)}</div>}
          {data.limited && <p className="audit-limit-note">A consulta mostra os 500 registros mais recentes. Use os filtros para localizar eventos nesse conjunto.</p>}
        </section>
        <p className="audit-privacy-note">Acesso restrito à Vice-Presidência. O histórico exibido depende das ações que os módulos registram na tabela de auditoria; esta tela não cria registros retroativos nem representa ações que ainda não estejam integradas ao registro.</p>
      </div>
    </section>
  </main>;
}
