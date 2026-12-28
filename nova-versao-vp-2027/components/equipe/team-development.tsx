"use client";

import { useEffect, useMemo, useState } from "react";

type Member = { user_id: string; nome_exibicao: string; foto_perfil_url: string | null; cargo: string; status: string };
type Evaluation = { id: string; integrante_user_id: string; periodo: string; criterios: Record<string, number>; pontos_fortes: string; pontos_desenvolver: string; observacoes: string; status: string; criado_em: string };
type Goal = { id: string; integrante_user_id: string; titulo: string; descricao: string; plano_acao: string; prazo: string | null; progresso: number; status: string };
type Feedback = { id: string; integrante_user_id: string; tipo: string; registro: string; data_registro: string };
type Data = { members: Member[]; evaluations: Evaluation[]; goals: Goal[]; feedbacks: Feedback[] };
const criteria = ["Organização e gestão do tempo", "Qualidade das entregas", "Comunicação", "Autonomia e iniciativa", "Colaboração e trabalho em equipe", "Responsabilidade e compromisso"];
const blank: Data = { members: [], evaluations: [], goals: [], feedbacks: [] };

export default function TeamDevelopment() {
  const [data, setData] = useState<Data>(blank);
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState("visao");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [showForm, setShowForm] = useState(false);

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/equipe", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar a equipe.");
      setData(result);
      setSelected(current => current || result.members?.[0]?.user_id || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao carregar os dados."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const member = data.members.find(item => item.user_id === selected);
  const evaluations = useMemo(() => data.evaluations.filter(item => item.integrante_user_id === selected), [data.evaluations, selected]);
  const goals = useMemo(() => data.goals.filter(item => item.integrante_user_id === selected), [data.goals, selected]);
  const feedbacks = useMemo(() => data.feedbacks.filter(item => item.integrante_user_id === selected), [data.feedbacks, selected]);
  const avg = (item: Evaluation) => {
    const values = Object.values(item.criterios || {});
    return values.length ? (values.reduce((sum, value) => sum + Number(value), 0) / values.length).toFixed(1) : "—";
  };
  function update(key: string, value: string) { setForm(current => ({ ...current, [key]: value })); }
  function start(kind: string) { setForm({ kind }); setRatings({}); setShowForm(true); setSuccess(""); setError(""); }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true); setError(""); setSuccess("");
    const kind = form.kind;
    const body = kind === "avaliacao"
      ? { tipo_registro: kind, integrante_user_id: selected, periodo: form.periodo, criterios: ratings, pontos_fortes: form.pontos_fortes, pontos_desenvolver: form.pontos_desenvolver, observacoes: form.observacoes, status: form.status || "rascunho" }
      : kind === "meta"
        ? { tipo_registro: kind, integrante_user_id: selected, titulo: form.titulo, descricao: form.descricao, plano_acao: form.plano_acao, prazo: form.prazo, progresso: Number(form.progresso || 0) }
        : { tipo_registro: kind, integrante_user_id: selected, tipo: form.tipo || "acompanhamento", registro: form.registro, data_registro: form.data_registro };
    try {
      const response = await fetch("/api/equipe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
      setShowForm(false); setSuccess("Registro salvo com sucesso."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao salvar o registro."); }
    finally { setSaving(false); }
  }

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="/"><div className="brand-mark">🦩</div><div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div></a>
      <div className="side-label">VISÃO GERAL</div><a className="nav-item" href="/">⌂ Página inicial</a>
      <div className="side-label">ORGANIZAÇÃO</div><a className="nav-item active" href="/equipe">♧ Gestão e Desenvolvimento da Equipe</a><a className="nav-item" href="/processos">☷ Tarefas e Processos</a>
      <div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Desenvolver pessoas, fortalecer a equipe e cuidar de cada trajetória.</p><span>GESTÃO 2027</span></div>
    </aside>
    <section className="workspace">
      <header className="topbar"><div className="crumb">Vice-Presidência <span>/</span> Organização <span>/</span> Gestão e Desenvolvimento da Equipe</div><a className="text-link" href="/">Voltar ao início →</a></header>
      <div className="content">
        <section className="welcome" style={{ minHeight: 190, marginBottom: 22 }}>
          <div className="welcome-copy"><span className="eyebrow">PESSOAS · DESENVOLVIMENTO · 2027</span><h1 style={{ fontSize: "clamp(1.8rem,3vw,2.45rem)" }}>Crescer juntas, <em>com propósito.</em> 💗</h1><p>Um espaço reservado para acompanhar trajetórias, reconhecer conquistas e transformar oportunidades em planos de desenvolvimento.</p></div>
          <div className="welcome-art" aria-hidden="true"><div className="sun" /><div className="flamingo">🦩</div><div className="art-caption">cada trajetória importa</div></div>
        </section>
        {error && <div role="alert" className="error-banner">{error}</div>}
        {success && <div role="status" className="success-banner">{success}</div>}
        <section className="team-layout">
          <aside className="panel team-members"><div className="panel-heading"><div><span className="eyebrow">PESSOAS</span><h2>Equipe ativa</h2></div><span className="count">{data.members.length}</span></div>
            {loading ? <p>Carregando integrantes...</p> : data.members.length === 0 ? <p className="subtle">Nenhuma integrante ativa cadastrada.</p> : data.members.map(item => <button key={item.user_id} className={"team-member " + (selected === item.user_id ? "selected" : "")} onClick={() => { setSelected(item.user_id); setShowForm(false); }}><span className="team-avatar">{item.foto_perfil_url ? <img src={item.foto_perfil_url} alt="" /> : item.nome_exibicao.slice(0,1)}</span><span><strong>{item.nome_exibicao}</strong><small>{item.cargo || "Integrante"}</small></span><span className="team-chevron">›</span></button>)}
            <a className="text-link" href="/configuracoes/usuarios">Gerenciar cadastros e acessos →</a>
          </aside>
          <section className="team-detail">
            {member ? <>
              <div className="panel team-profile"><div className="team-profile-avatar">{member.foto_perfil_url ? <img src={member.foto_perfil_url} alt="" /> : member.nome_exibicao.slice(0,1)}</div><div><span className="eyebrow">ACOMPANHAMENTO INDIVIDUAL</span><h2>{member.nome_exibicao}</h2><p>{member.cargo || "Integrante"} · Perfil ativo</p></div></div>
              <div className="team-tabs">{[{id:"visao",label:"Visão geral"},{id:"avaliacoes",label:"Avaliações"},{id:"metas",label:"Metas e desenvolvimento"},{id:"feedbacks",label:"Acompanhamentos"}].map(item => <button key={item.id} className={tab===item.id?"active":""} onClick={() => { setTab(item.id); setShowForm(false); }}>{item.label}</button>)}</div>
              {tab === "visao" && <><div className="team-summary"><div className="panel"><span>Avaliações registradas</span><strong>{evaluations.length}</strong></div><div className="panel"><span>Metas em andamento</span><strong>{goals.filter(g=>g.status==="em_andamento").length}</strong></div><div className="panel"><span>Registros de acompanhamento</span><strong>{feedbacks.length}</strong></div></div><div className="panel"><div className="panel-heading"><div><span className="eyebrow">EVOLUÇÃO</span><h2>Últimos registros</h2></div></div>{evaluations.slice(0,2).map(item=><div className="team-record" key={item.id}><strong>Avaliação · {item.periodo}</strong><span>Média dos critérios: {avg(item)} / 5 · {item.status==="finalizada"?"Finalizada":"Rascunho"}</span></div>)}{goals.slice(0,2).map(item=><div className="team-record" key={item.id}><strong>Meta · {item.titulo}</strong><span>{item.progresso}% concluído</span></div>)}{feedbacks.slice(0,2).map(item=><div className="team-record" key={item.id}><strong>{item.tipo==="reconhecimento"?"Reconhecimento":item.tipo==="orientacao"?"Orientação":"Acompanhamento"}</strong><span>{item.registro}</span></div>)}{!evaluations.length&&!goals.length&&!feedbacks.length&&<p className="subtle">Ainda não há registros para esta integrante. Comece criando uma avaliação, meta ou acompanhamento.</p>}</div></>}
              {tab === "avaliacoes" && <div className="panel"><div className="panel-heading"><div><span className="eyebrow">DESEMPENHO E EVOLUÇÃO</span><h2>Avaliações individuais</h2></div><button className="primary-button" onClick={()=>start("avaliacao")}>+ Nova avaliação</button></div>{evaluations.length===0?<p className="subtle">Nenhuma avaliação registrada.</p>:evaluations.map(item=><article className="team-record" key={item.id}><div><strong>{item.periodo}</strong><span>Média: {avg(item)} / 5 · {item.status==="finalizada"?"Finalizada":"Rascunho"}</span></div><p><b>Pontos fortes:</b> {item.pontos_fortes||"Não informado"}</p><p><b>A desenvolver:</b> {item.pontos_desenvolver||"Não informado"}</p>{item.observacoes&&<p>{item.observacoes}</p>}</article>)}</div>}
              {tab === "metas" && <div className="panel"><div className="panel-heading"><div><span className="eyebrow">PLANO DE DESENVOLVIMENTO</span><h2>Metas e ações</h2></div><button className="primary-button" onClick={()=>start("meta")}>+ Nova meta</button></div>{goals.length===0?<p className="subtle">Nenhuma meta cadastrada.</p>:goals.map(item=><article className="team-record" key={item.id}><div><strong>{item.titulo}</strong><span>{item.prazo?"Prazo: "+new Date(item.prazo+"T12:00:00").toLocaleDateString("pt-BR"):"Sem prazo"} · {item.progresso}%</span></div><div className="team-progress"><span style={{width:item.progresso+"%"}} /></div>{item.descricao&&<p>{item.descricao}</p>}{item.plano_acao&&<p><b>Plano de ação:</b> {item.plano_acao}</p>}</article>)}</div>}
              {tab === "feedbacks" && <div className="panel"><div className="panel-heading"><div><span className="eyebrow">CONVERSAS E REGISTROS</span><h2>Acompanhamentos</h2></div><button className="primary-button" onClick={()=>start("feedback")}>+ Registrar</button></div>{feedbacks.length===0?<p className="subtle">Nenhum acompanhamento registrado.</p>:feedbacks.map(item=><article className="team-record" key={item.id}><strong>{item.tipo==="reconhecimento"?"Reconhecimento":item.tipo==="orientacao"?"Orientação":"Acompanhamento"}</strong><span>{new Date(item.data_registro+"T12:00:00").toLocaleDateString("pt-BR")}</span><p>{item.registro}</p></article>)}</div>}
              {showForm && <form className="panel team-form" onSubmit={save}><div className="panel-heading"><div><span className="eyebrow">NOVO REGISTRO</span><h2>{form.kind==="avaliacao"?"Avaliação de desempenho":form.kind==="meta"?"Meta de desenvolvimento":"Acompanhamento individual"}</h2></div><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Fechar</button></div>
                {form.kind==="avaliacao" && <><label className="field-label">Período<input required value={form.periodo||""} onChange={e=>update("periodo",e.target.value)} placeholder="Ex.: 1º semestre de 2027" /></label><h3>Competências (escala de 1 a 5)</h3><p className="subtle">1 = precisa de bastante apoio · 3 = atende ao esperado · 5 = destaque consistente</p>{criteria.map((criterion,index)=><label className="field-label rating-row" key={criterion}>{criterion}<select required value={ratings[String(index)]||""} onChange={e=>setRatings(current=>({...current,[String(index)]:Number(e.target.value)}))}><option value="">Selecione</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label>)}<label className="field-label">Pontos fortes<textarea value={form.pontos_fortes||""} onChange={e=>update("pontos_fortes",e.target.value)} rows={3}/></label><label className="field-label">Pontos a desenvolver<textarea value={form.pontos_desenvolver||""} onChange={e=>update("pontos_desenvolver",e.target.value)} rows={3}/></label><label className="field-label">Observações<textarea value={form.observacoes||""} onChange={e=>update("observacoes",e.target.value)} rows={3}/></label><label className="field-label">Situação<select value={form.status||"rascunho"} onChange={e=>update("status",e.target.value)}><option value="rascunho">Salvar como rascunho</option><option value="finalizada">Finalizar avaliação</option></select></label></>}
                {form.kind==="meta" && <><label className="field-label">Objetivo<input required value={form.titulo||""} onChange={e=>update("titulo",e.target.value)} placeholder="Ex.: Aprimorar análise de indicadores"/></label><label className="field-label">Descrição<textarea value={form.descricao||""} onChange={e=>update("descricao",e.target.value)} rows={2}/></label><label className="field-label">Plano de ação<textarea value={form.plano_acao||""} onChange={e=>update("plano_acao",e.target.value)} rows={3} placeholder="Ações práticas, apoio necessário e entregáveis..."/></label><div className="form-grid"><label className="field-label">Prazo<input type="date" value={form.prazo||""} onChange={e=>update("prazo",e.target.value)}/></label><label className="field-label">Progresso (%)<input type="number" min="0" max="100" value={form.progresso||"0"} onChange={e=>update("progresso",e.target.value)}/></label></div></>}
                {form.kind==="feedback" && <><label className="field-label">Tipo<select value={form.tipo||"acompanhamento"} onChange={e=>update("tipo",e.target.value)}><option value="acompanhamento">Acompanhamento</option><option value="reconhecimento">Reconhecimento</option><option value="orientacao">Orientação</option></select></label><label className="field-label">Data<input type="date" value={form.data_registro||new Date().toISOString().slice(0,10)} onChange={e=>update("data_registro",e.target.value)}/></label><label className="field-label">Registro<textarea required value={form.registro||""} onChange={e=>update("registro",e.target.value)} rows={5} placeholder="Registre os pontos conversados, acordos e próximos passos..."/></label></>}
                <div style={{display:"flex",justifyContent:"flex-end"}}><button className="primary-button" disabled={saving}>{saving?"Salvando...":"Salvar registro"}</button></div>
              </form>}
            </> : <div className="panel">Selecione uma integrante para acompanhar seu desenvolvimento.</div>}
          </section>
        </section>
      </div>
    </section>
  </main>;
}
