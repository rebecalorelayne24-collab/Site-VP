"use client";

import { useEffect, useMemo, useState } from "react";

type Account = { id: string; nome: string; banco: string; ativa: boolean };
type Category = { id: string; nome: string; tipo: string };
type Profile = { user_id: string; nome_exibicao: string | null; cargo: string };
type Movement = {
  id: string; conta_id: string; data_movimento: string; descricao_bancaria: string | null;
  finalidade: string | null; tipo: "receita" | "despesa"; valor: number | string;
  valor_bruto: number | string | null; taxas: number | string; departamento: string | null;
  nota_fiscal_status: string; status_contabil: string;
  categoria_id: string | null; projeto_atividade: string | null; observacoes: string | null;
  status_identificacao: string; status: string; origem: string; incluir_conciliacao_totem: boolean; responsavel_user_id: string | null;
  criado_em: string; vp_contas_bancarias?: { nome: string; banco: string };
  vp_categorias_financeiras?: { nome: string };
};
type Data = { movements: Movement[]; accounts: Account[]; categories: Category[]; profiles: Profile[]; canCreate: boolean; canEdit: boolean };
const money = (v: number | string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));
const date = (v: string) => v ? new Date(v + "T12:00:00").toLocaleDateString("pt-BR") : "—";
const todayLocal = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const blank = () => ({ conta_id: "", data_movimento: todayLocal(), descricao_bancaria: "", finalidade: "", tipo: "despesa", valor: "", valor_bruto: "", taxas: "0", departamento: "VP", nota_fiscal_status: "nao_se_aplica", status_contabil: "nao_enviado", status: "confirmada", categoria_id: "", projeto_atividade: "", observacoes: "", responsavel_user_id: "" });

export default function FinancialMovements() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(blank());
  const [editing, setEditing] = useState<Movement | null>(null);
  const [filters, setFilters] = useState({ inicio: "", fim: "", conta: "", tipo: "", status: "" });
  const [searchText, setSearchText] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k,v]) => { if (v) params.set(k,v); });
      const r = await fetch("/api/gestao-financeira/movimentacoes?" + params.toString(), { cache: "no-store" });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "Não foi possível carregar as movimentações.");
      setData(b);
    } catch(e) { setError(e instanceof Error ? e.message : "Erro ao carregar movimentações."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [filters.inicio, filters.fim, filters.conta, filters.tipo, filters.status]);

  const totals = useMemo(() => {
    const active = (data?.movements || []).filter(m => m.status === "confirmada");
    return {
      income: active.filter(m => m.tipo === "receita").reduce((s,m)=>s+Number(m.valor),0),
      expense: active.filter(m => m.tipo === "despesa").reduce((s,m)=>s+Number(m.valor),0),
      pending: (data?.movements || []).filter(m => m.status_identificacao === "aguardando_identificacao" && m.status === "confirmada").length,
    };
  }, [data]);

  async function create() {
    setSaving(true); setError(""); setMessage("");
    try {
      const r = await fetch("/api/gestao-financeira/movimentacoes", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(draft) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "Não foi possível registrar.");
      setMessage(b.auditWarning?"Movimentação registrada, mas o histórico de auditoria não foi gravado. Avise a Vice-Presidência antes de repetir a operação.":"Movimentação registrada e incluída no histórico financeiro.");
      setDraft(blank()); setShowForm(false); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Erro ao registrar movimentação."); }
    finally { setSaving(false); }
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const body = { id: editing.id, status: editing.status, finalidade: editing.finalidade, categoria_id: editing.categoria_id, projeto_atividade: editing.projeto_atividade, observacoes: editing.observacoes, responsavel_user_id: editing.responsavel_user_id, incluir_conciliacao_totem: !!editing.incluir_conciliacao_totem, departamento: editing.departamento, nota_fiscal_status: editing.nota_fiscal_status, status_contabil: editing.status_contabil, valor_bruto: editing.valor_bruto, taxas: Number(editing.taxas || 0),
        ...(editing.origem === "manual" ? { data_movimento: editing.data_movimento, tipo: editing.tipo, valor: Number(editing.valor), descricao_bancaria: editing.descricao_bancaria } : {}) };
      const r = await fetch("/api/gestao-financeira/movimentacoes", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "Não foi possível salvar.");
      setMessage(b.auditWarning?"Alterações salvas, mas o histórico de auditoria não foi gravado.":"Alterações salvas e registradas no histórico."); setEditing(null); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Erro ao salvar."); }
    finally { setSaving(false); }
  }

  async function reverse(item: Movement) {
    if (!window.confirm("Confirma o estorno desta movimentação? Ela não será apagada; ficará marcada como estornada e deixará de compor os resultados financeiros.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const r = await fetch("/api/gestao-financeira/movimentacoes", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({id:item.id,acao:"estornar"}) });
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "Não foi possível estornar.");
      setMessage(b.auditWarning?"Movimentação estornada, mas o histórico de auditoria não foi gravado.":"Movimentação estornada. O registro original foi preservado."); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Erro ao estornar."); }
    finally { setSaving(false); }
  }

  const categoryOptions = (type: string) => (data?.categories || []).filter(c => c.tipo === type || c.tipo === "ambos");
  const personName = (id: string | null) => data?.profiles.find(p=>p.user_id===id)?.nome_exibicao || data?.profiles.find(p=>p.user_id===id)?.cargo || "Não definido";
  const visibleMovements = (data?.movements || []).filter(item => {
    const q = searchText.trim().toLocaleLowerCase("pt-BR");
    if (!q) return true;
    const category = data?.categories.find(c => c.id === item.categoria_id)?.nome || item.vp_categorias_financeiras?.nome || "";
    return [item.finalidade, item.descricao_bancaria, item.projeto_atividade, item.departamento, category, personName(item.responsavel_user_id), item.valor, item.data_movimento].some(value => String(value || "").toLocaleLowerCase("pt-BR").includes(q));
  });

  return <section className="finance-panel movements-panel">
    <div className="finance-panel-heading"><div><span className="eyebrow">CONTROLE FINANCEIRO</span><h2>Movimentações financeiras</h2></div><button className="finance-confirm-button" onClick={()=>{setDraft(blank());setShowForm(!showForm);setEditing(null);}} disabled={!data?.canCreate}>{showForm ? "Fechar cadastro" : "+ Nova movimentação"}</button></div>
    <p className="finance-help">Centralize as entradas e saídas confirmadas de todas as contas. Os lançamentos importados preservam a data, o valor e a descrição do extrato original.</p>
    {error && <div className="finance-alert error">{error}</div>}{message && <div className="finance-alert success">{message}</div>}
    <div className="finance-summary">
      <div><span>Receitas no filtro</span><strong className="statement-credit">{money(totals.income)}</strong></div>
      <div><span>Despesas no filtro</span><strong className="statement-debit">{money(totals.expense)}</strong></div>
      <div><span>Resultado no filtro</span><strong>{money(totals.income-totals.expense)}</strong></div>
      <div><span>Aguardando identificação</span><strong>{totals.pending}</strong></div>
    </div>
    {showForm && <div className="finance-panel finance-confirm-panel">
      <div className="finance-panel-heading"><div><span className="eyebrow">NOVO LANÇAMENTO</span><h3>Cadastrar movimentação manual</h3></div></div>
      <div className="account-form">
        <label>Conta bancária<select value={draft.conta_id} onChange={e=>setDraft({...draft,conta_id:e.target.value})}><option value="">Selecione uma conta</option>{data?.accounts.filter(a=>a.ativa).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco}</option>)}</select></label>
        <label>Data<input type="date" value={draft.data_movimento} onChange={e=>setDraft({...draft,data_movimento:e.target.value})}/></label>
        <label>Tipo<select value={draft.tipo} onChange={e=>setDraft({...draft,tipo:e.target.value,categoria_id:""})}><option value="despesa">Saída / despesa</option><option value="receita">Entrada / receita</option></select></label>
        <label>Valor líquido na conta (R$)<input type="number" min="0.01" step="0.01" value={draft.valor} onChange={e=>setDraft({...draft,valor:e.target.value})} placeholder="0,00"/></label>
        <label>Valor bruto (R$)<input type="number" min="0" step="0.01" value={draft.valor_bruto} onChange={e=>setDraft({...draft,valor_bruto:e.target.value})} placeholder="Opcional"/></label>
        <label>Taxas (R$)<input type="number" min="0" step="0.01" value={draft.taxas} onChange={e=>setDraft({...draft,taxas:e.target.value})}/></label>
        <label>Situação<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}><option value="confirmada">Pago / recebido</option><option value="rascunho">Pendente / previsto</option></select></label>
        <label>Diretoria<select value={draft.departamento} onChange={e=>setDraft({...draft,departamento:e.target.value})}><option>VP</option><option>IMAGEM</option><option>AR</option><option>PRESIDÊNCIA</option><option>PROJETOS</option><option>NEGÓCIOS</option><option>GERAL</option></select></label>
        <label className="movement-wide">Descrição original / referência<input value={draft.descricao_bancaria} onChange={e=>setDraft({...draft,descricao_bancaria:e.target.value})} placeholder="Identificação do lançamento"/></label>
        <label className="movement-wide">Finalidade (obrigatória)<input value={draft.finalidade} onChange={e=>setDraft({...draft,finalidade:e.target.value})} placeholder="O que foi pago ou recebido?"/></label>
        <label>Categoria<select value={draft.categoria_id} onChange={e=>setDraft({...draft,categoria_id:e.target.value})}><option value="">Sem categoria</option>{categoryOptions(draft.tipo).map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        <label>Projeto / atividade<input value={draft.projeto_atividade} onChange={e=>setDraft({...draft,projeto_atividade:e.target.value})}/></label>
        <label>Status da nota fiscal<select value={draft.nota_fiscal_status} onChange={e=>setDraft({...draft,nota_fiscal_status:e.target.value})}><option value="emitida">Emitida</option><option value="aguardando_emissao">Aguardando emissão</option><option value="nao_se_aplica">Não se aplica</option></select></label>
        <label>Status na Onvio<select value={draft.status_contabil} onChange={e=>setDraft({...draft,status_contabil:e.target.value})}><option value="nao_enviado">Não enviado</option><option value="enviado">Enviado</option></select></label>
        <label>Responsável<select value={draft.responsavel_user_id} onChange={e=>setDraft({...draft,responsavel_user_id:e.target.value})}><option value="">Selecionar responsável</option>{data?.profiles.map(p=><option key={p.user_id} value={p.user_id}>{p.nome_exibicao || p.cargo}</option>)}</select></label>
        <label className="movement-wide">Observações<textarea rows={2} value={draft.observacoes} onChange={e=>setDraft({...draft,observacoes:e.target.value})}/></label>
      </div>
      <div className="finance-confirm-footer"><span>O lançamento será confirmado imediatamente e entrará nos resultados financeiros.</span><button onClick={()=>void create()} disabled={saving}>{saving?"Registrando…":"Registrar movimentação"}</button></div>
    </div>}
    <div className="statement-upload-grid movement-filters">\n      <label className="statement-field movement-search-field">Buscar lançamento<input type="search" value={searchText} onChange={e=>setSearchText(e.target.value)} placeholder="Finalidade, descrição, categoria, responsável…"/></label>
      <label className="statement-field">De<input type="date" value={filters.inicio} onChange={e=>setFilters({...filters,inicio:e.target.value})}/></label>
      <label className="statement-field">Até<input type="date" value={filters.fim} onChange={e=>setFilters({...filters,fim:e.target.value})}/></label>
      <label className="statement-field">Conta<select value={filters.conta} onChange={e=>setFilters({...filters,conta:e.target.value})}><option value="">Todas as contas</option>{data?.accounts.map(a=><option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
      <label className="statement-field">Tipo<select value={filters.tipo} onChange={e=>setFilters({...filters,tipo:e.target.value})}><option value="">Entradas e saídas</option><option value="receita">Entradas</option><option value="despesa">Saídas</option></select></label>
      <label className="statement-field">Situação<select value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}><option value="">Todas</option><option value="confirmada">Confirmadas</option><option value="rascunho">Pendentes / previstos</option><option value="estornada">Estornadas</option></select></label>
    </div>
    {loading ? <div className="finance-empty">Carregando movimentações…</div> : !visibleMovements.length ? <div className="finance-empty">Nenhuma movimentação encontrada para os filtros selecionados.</div> : <div className="statement-table-wrap"><table className="statement-table movement-table"><thead><tr><th>Data</th><th>Conta</th><th>Finalidade / descrição</th><th>Categoria</th><th>Tipo</th><th>Valor</th><th>Responsável</th><th>Status</th><th>Ações</th></tr></thead><tbody>{visibleMovements.map(item=><tr key={item.id}>
      <td>{date(item.data_movimento)}</td><td>{item.vp_contas_bancarias?.nome || data?.accounts.find(a=>a.id===item.conta_id)?.nome || "Conta"}</td>
      <td><strong>{item.finalidade || "Aguardando identificação"}</strong>{item.descricao_bancaria && <small className="movement-description">{item.descricao_bancaria}</small>}{item.projeto_atividade && <small className="movement-description">Projeto: {item.projeto_atividade}</small>}{(item.valor_bruto!=null||Number(item.taxas||0)>0)&&<small className="movement-description">Bruto: {money(Number(item.valor_bruto??item.valor))} · Taxas: {money(Number(item.taxas||0))}</small>}{item.departamento && <small className="movement-description">Diretoria: {item.departamento}</small>}<small className="movement-description">NF: {item.nota_fiscal_status==="emitida"?"Emitida":item.nota_fiscal_status==="aguardando_emissao"?"Aguardando emissão":"Não se aplica"} · Onvio: {item.status_contabil==="enviado"?"Enviado":"Não enviado"}</small></td>
      <td>{data?.categories.find(c=>c.id===item.categoria_id)?.nome || item.vp_categorias_financeiras?.nome || "Sem categoria"}</td>
      <td>{item.tipo==="receita"?"Entrada":"Saída"}</td><td className={item.tipo==="receita"?"statement-credit":"statement-debit"}>{money(item.valor)}</td><td>{personName(item.responsavel_user_id)}</td>
      <td><span className={item.status==="confirmada"?"account-active":item.status==="estornada"?"account-inactive":"finance-count"}>{item.status==="confirmada"?"Pago / recebido":item.status==="estornada"?"Estornado":"Pendente / previsto"}</span></td>
      <td><div className="movement-actions"><button type="button" className="admin-refresh" disabled={!data?.canEdit || item.status==="estornada"} onClick={()=>setEditing({...item})}>Editar</button>{item.status==="confirmada" && <button type="button" className="admin-refresh" disabled={!data?.canEdit || saving} onClick={()=>void reverse(item)}>Estornar</button>}</div></td>
    </tr>)}</tbody></table></div>}
    {editing && <div className="finance-panel finance-confirm-panel">
      <div className="finance-panel-heading"><div><span className="eyebrow">REVISÃO DO LANÇAMENTO</span><h3>Editar movimentação</h3></div><button className="admin-refresh" onClick={()=>setEditing(null)}>Fechar</button></div>
      <div className="account-form">
        {editing.origem==="manual" && <>
          <label>Data<input type="date" value={editing.data_movimento} onChange={e=>setEditing({...editing,data_movimento:e.target.value})}/></label>
          <label>Tipo<select value={editing.tipo} onChange={e=>setEditing({...editing,tipo:e.target.value as "receita"|"despesa",categoria_id:null})}><option value="receita">Entrada</option><option value="despesa">Saída</option></select></label>
          <label>Valor líquido (R$)<input type="number" min="0.01" step="0.01" value={String(editing.valor)} onChange={e=>setEditing({...editing,valor:e.target.value})}/></label>
          <label>Valor bruto (R$)<input type="number" min="0" step="0.01" value={editing.valor_bruto==null?"":String(editing.valor_bruto)} onChange={e=>setEditing({...editing,valor_bruto:e.target.value})}/></label>
          <label>Taxas (R$)<input type="number" min="0" step="0.01" value={String(editing.taxas||0)} onChange={e=>setEditing({...editing,taxas:e.target.value})}/></label>
          <label>Diretoria<select value={editing.departamento||"GERAL"} onChange={e=>setEditing({...editing,departamento:e.target.value})}><option>VP</option><option>IMAGEM</option><option>AR</option><option>PRESIDÊNCIA</option><option>PROJETOS</option><option>NEGÓCIOS</option><option>GERAL</option></select></label>
          <label>Descrição original<input value={editing.descricao_bancaria || ""} onChange={e=>setEditing({...editing,descricao_bancaria:e.target.value})}/></label>
        </>}
        <label>Situação<select value={editing.status} disabled={editing.origem!=="manual" || editing.status==="confirmada"} onChange={e=>setEditing({...editing,status:e.target.value})}><option value="confirmada">Pago / recebido</option><option value="rascunho">Pendente / previsto</option></select></label>
        <label className="movement-wide">Finalidade<input value={editing.finalidade || ""} onChange={e=>setEditing({...editing,finalidade:e.target.value})}/></label>
        <label className="movement-wide"><input type="checkbox" checked={!!editing.incluir_conciliacao_totem} onChange={e=>setEditing({...editing,incluir_conciliacao_totem:e.target.checked})}/> Incluir este recebimento na conciliação com Vendas do Totem</label>
        <label>Categoria<select value={editing.categoria_id || ""} onChange={e=>setEditing({...editing,categoria_id:e.target.value || null})}><option value="">Sem categoria</option>{categoryOptions(editing.tipo).map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        <label>Projeto / atividade<input value={editing.projeto_atividade || ""} onChange={e=>setEditing({...editing,projeto_atividade:e.target.value})}/></label>
        <label>Status da nota fiscal<select value={editing.nota_fiscal_status||"nao_se_aplica"} onChange={e=>setEditing({...editing,nota_fiscal_status:e.target.value})}><option value="emitida">Emitida</option><option value="aguardando_emissao">Aguardando emissão</option><option value="nao_se_aplica">Não se aplica</option></select></label>
        <label>Status na Onvio<select value={editing.status_contabil||"nao_enviado"} onChange={e=>setEditing({...editing,status_contabil:e.target.value})}><option value="nao_enviado">Não enviado</option><option value="enviado">Enviado</option></select></label>
        <label>Responsável<select value={editing.responsavel_user_id || ""} onChange={e=>setEditing({...editing,responsavel_user_id:e.target.value || null})}><option value="">Não definido</option>{data?.profiles.map(p=><option key={p.user_id} value={p.user_id}>{p.nome_exibicao || p.cargo}</option>)}</select></label>
        <label className="movement-wide">Observações<textarea rows={2} value={editing.observacoes || ""} onChange={e=>setEditing({...editing,observacoes:e.target.value})}/></label>
      </div>
      {editing.origem!=="manual" && <p className="finance-help">Este lançamento veio de {editing.origem}. Data, valor e descrição original ficam protegidos para manter a fidelidade ao registro de origem. Marque a opção acima somente se este recebimento corresponder a vendas do Totem.</p>}
      <div className="finance-confirm-footer"><span>As alterações serão incluídas no histórico de auditoria.</span><button onClick={()=>void saveEdit()} disabled={saving}>{saving?"Salvando…":"Salvar alterações"}</button></div>
    </div>}
    <p className="finance-footnote">A lista apresenta até 500 movimentações por consulta. Estornos preservam o registro e o histórico; não apagam lançamentos bancários.</p>
  </section>;
}
