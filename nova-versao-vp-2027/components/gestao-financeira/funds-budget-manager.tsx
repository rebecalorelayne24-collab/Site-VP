"use client";

import { useEffect, useMemo, useState } from "react";

type Account = { id:string; nome:string; banco:string; ativa:boolean; saldo_atual:number; reservado_no_fundo:number; disponivel_para_destinacao:number };
type Fund = { id:string; codigo:string; nome:string; tipo:string; meta_valor:number|null; percentual_excedente:number|null; obrigatoria:boolean; ativo:boolean; saldo_atual:number };
type Allocation = { id:string; fundo_id:string; conta_origem_id:string; conta_destino_id:string|null; movimentacao_id:string|null; movimentacao_destino_id:string|null; valor:number; data_destinacao:string; natureza:string; justificativa:string };
type Movement = { id:string; conta_id:string; data_movimento:string; descricao_bancaria:string|null; finalidade:string|null; tipo:string; valor:number; categoria_id:string|null; status:string };
type Category = { id:string; nome:string; tipo:string; ativa:boolean; ordem:number };
type Budget = { id:string; competencia:string; categoria_id:string; valor_previsto:number; justificativa:string|null };
type Snapshot = { accounts:Account[]; funds:Fund[]; allocations:Allocation[]; movements:Movement[]; categories:Category[]; budgets:Budget[]; summary:{saldoBancarioConsolidado:number;reservaObrigatoriaAlvo:number;reservaObrigatoriaRegistrada:number;lacunaReservasObrigatorias:number;excedenteLivre:number;sugestaoDesenvolvimento:number;percentualDesenvolvimento:number|null} };
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));
const date=(v:string)=>v?new Date(v+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const todayLocal=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
const types=[{value:"reserva_seguranca",label:"Reserva de Segurança"},{value:"reserva_gestao_seguinte",label:"Reserva da Gestão Seguinte"},{value:"desenvolvimento",label:"Fundo de Desenvolvimento"},{value:"reserva_evento",label:"Reserva de Evento"},{value:"outro",label:"Outro fundo"}];
const natures=[{value:"destinacao_contabil",label:"Destinação contábil"},{value:"recomposicao",label:"Recomposição de reserva"},{value:"utilizacao",label:"Utilização de reserva"},{value:"transferencia_real",label:"Transferência real entre contas"}];
const natureLabel=(v:string)=>natures.find(x=>x.value===v)?.label||v;
const typeLabel=(v:string)=>types.find(x=>x.value===v)?.label||v;

export default function FundsBudgetManager(){
 const [tab,setTab]=useState<"fundos"|"orcamento"|"categorias">("fundos");
 const [data,setData]=useState<Snapshot|null>(null),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [error,setError]=useState(""),[message,setMessage]=useState("");
 const [fundForm,setFundForm]=useState({codigo:"",nome:"",tipo:"reserva_evento",meta_valor:"",percentual_excedente:"",obrigatoria:false});
 const [destForm,setDestForm]=useState({fundo_id:"",conta_origem_id:"",natureza:"destinacao_contabil",valor:"",data_destinacao:todayLocal(),justificativa:"",movimentacao_id:"",conta_destino_id:"",movimentacao_destino_id:""});
 const [budgetForm,setBudgetForm]=useState({competencia:todayLocal().slice(0,7),categoria_id:"",valor_previsto:"",justificativa:""});
 const [categoryForm,setCategoryForm]=useState({nome:"",tipo:"despesa"});
 const [editingFund,setEditingFund]=useState<string|null>(null);
 const [fundDraft,setFundDraft]=useState({nome:"",meta_valor:"",percentual_excedente:"",obrigatoria:false,ativo:true});
 const [budgetMonth,setBudgetMonth]=useState(todayLocal().slice(0,7));
 const [categories,setCategories]=useState<Category[]>([]);
 const [canEdit,setCanEdit]=useState(false);

 async function load(){
  setLoading(true);setError("");
  try{
   const [fr,br,cr]=await Promise.all([
    fetch("/api/gestao-financeira/fundos",{cache:"no-store"}),
    fetch("/api/gestao-financeira/orcamentos",{cache:"no-store"}),
    fetch("/api/gestao-financeira/categorias",{cache:"no-store"})
   ]);
   const [f,b,c]=await Promise.all([fr.json(),br.json(),cr.json()]);
   if(!fr.ok)throw new Error(f.error||"Não foi possível carregar reservas e fundos.");
   if(!br.ok)throw new Error(b.error||"Não foi possível carregar o orçamento.");
   if(!cr.ok)throw new Error(c.error||"Não foi possível carregar categorias.");
   setData({...f,budgets:b.budgets||[],categories:b.categories||[]});
   setCategories(c.categories||[]);setCanEdit(Boolean(b.canEdit&&c.canEdit));
   if(!destForm.fundo_id&&f.funds?.length)setDestForm(v=>({...v,fundo_id:f.funds[0].id}));
   if(!destForm.conta_origem_id&&f.accounts?.length)setDestForm(v=>({...v,conta_origem_id:f.accounts.find((a:Account)=>a.ativa)?.id||""}));
   if(!budgetForm.categoria_id&&b.categories?.length)setBudgetForm(v=>({...v,categoria_id:b.categories.find((x:Category)=>x.tipo==="despesa"||x.tipo==="ambos")?.id||""}));
  }catch(e){setError(e instanceof Error?e.message:"Erro ao carregar o módulo.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);

 const activeFunds=(data?.funds||[]).filter(f=>f.ativo);
 const activeAccounts=(data?.accounts||[]).filter(a=>a.ativa);
 const selectedFund=activeFunds.find(f=>f.id===destForm.fundo_id);
 const sourceAccount=activeAccounts.find(a=>a.id===destForm.conta_origem_id);
 const expenseMovements=(data?.movements||[]).filter(m=>m.tipo==="despesa");
 const transferExpenseMovements=expenseMovements.filter(m=>m.conta_id===destForm.conta_origem_id);
 const incomeMovements=(data?.movements||[]).filter(m=>m.tipo==="receita"&&m.conta_id===destForm.conta_destino_id);
 const selectedExpense=expenseMovements.find(m=>m.id===destForm.movimentacao_id);
 const selectedIncome=incomeMovements.find(m=>m.id===destForm.movimentacao_destino_id);
 const monthBudgets=(data?.budgets||[]).filter(b=>b.competencia.slice(0,7)===budgetMonth);
 const expenseCategories=categories.filter(c=>c.ativa&&(c.tipo==="despesa"||c.tipo==="ambos"));
 const allocations=useMemo(()=>[...(data?.allocations||[])].sort((a,b)=>b.data_destinacao.localeCompare(a.data_destinacao)),[data]);

 async function saveFund(e:React.FormEvent){
  e.preventDefault();setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/gestao-financeira/fundos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"createFund",...fundForm,meta_valor:fundForm.meta_valor===""?null:Number(fundForm.meta_valor),percentual_excedente:fundForm.percentual_excedente===""?null:Number(fundForm.percentual_excedente),obrigatoria:fundForm.obrigatoria})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível cadastrar o fundo.");setFundForm({codigo:"",nome:"",tipo:"reserva_evento",meta_valor:"",percentual_excedente:"",obrigatoria:false});setMessage(b.auditWarning?"Fundo cadastrado, mas o histórico de auditoria não foi gravado. Avise a Vice-Presidência antes de repetir a operação.":"Fundo cadastrado.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Erro ao cadastrar fundo.");}finally{setSaving(false);}
 }
 async function updateFund(e:React.FormEvent){
  e.preventDefault();if(!editingFund)return;setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/gestao-financeira/fundos",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:editingFund,...fundDraft,meta_valor:fundDraft.meta_valor===""?null:Number(fundDraft.meta_valor),percentual_excedente:fundDraft.percentual_excedente===""?null:Number(fundDraft.percentual_excedente),obrigatoria:fundDraft.obrigatoria})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível atualizar o fundo.");setEditingFund(null);setMessage(b.auditWarning?"Fundo atualizado, mas o histórico de auditoria não foi gravado.":"Configuração do fundo atualizada.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Erro ao atualizar fundo.");}finally{setSaving(false);}
 }
 async function saveDestination(e:React.FormEvent){
  e.preventDefault();setSaving(true);setError("");setMessage("");
  try{
   const r=await fetch("/api/gestao-financeira/fundos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...destForm,action:"destination",valor:Number(destForm.valor),chave_idempotencia:crypto.randomUUID(),movimentacao_id:destForm.movimentacao_id||null,movimentacao_destino_id:destForm.movimentacao_destino_id||null,conta_destino_id:destForm.conta_destino_id||null})});
   const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível registrar a operação.");
   setDestForm(v=>({...v,valor:"",justificativa:"",movimentacao_id:"",movimentacao_destino_id:""}));setMessage("Operação registrada no histórico do fundo.");await load();
  }catch(e){setError(e instanceof Error?e.message:"Erro ao registrar a operação.");}finally{setSaving(false);}
 }
 async function saveBudget(e:React.FormEvent){
  e.preventDefault();setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/gestao-financeira/orcamentos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...budgetForm,competencia:budgetForm.competencia+"-01",valor_previsto:Number(budgetForm.valor_previsto)})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível salvar o orçamento.");setMessage(b.auditWarning?"Orçamento salvo, mas o histórico de auditoria não foi gravado.":"Orçamento salvo para a competência selecionada.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Erro ao salvar orçamento.");}finally{setSaving(false);}
 }
 async function saveCategory(e:React.FormEvent){
  e.preventDefault();setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/gestao-financeira/categorias",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(categoryForm)});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível cadastrar categoria.");setCategoryForm({nome:"",tipo:"despesa"});setMessage("Categoria cadastrada. Atualize a tela de movimentações para utilizá-la.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Erro ao cadastrar categoria.");}finally{setSaving(false);}
 }
 async function toggleCategory(category:Category){
  setError("");setMessage("");
  try{const r=await fetch("/api/gestao-financeira/categorias",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:category.id,ativa:!category.ativa})});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível atualizar categoria.");setMessage(category.ativa?"Categoria inativada. O histórico foi preservado.":"Categoria reativada.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Erro ao atualizar categoria.");}
 }

 const fmtMovement=(m:Movement)=>date(m.data_movimento)+" · "+(m.finalidade||m.descricao_bancaria||"Movimentação")+" · "+(data?.accounts.find(a=>a.id===m.conta_id)?.nome||"Conta")+" · "+money(m.valor);
 return <section className="finance-panel funds-budget-manager">
  <div className="finance-panel-heading"><div><span className="eyebrow">PLANEJAMENTO E PROTEÇÃO FINANCEIRA</span><h2>Reservas, Fundos e Orçamento</h2></div><button type="button" className="finance-refresh" onClick={()=>void load()} disabled={loading}>{loading?"Atualizando…":"Atualizar dados"}</button></div>
  <p className="finance-help">Acompanhe o dinheiro consolidado de todas as contas, preserve as reservas obrigatórias e planeje a destinação do excedente. As destinações são registros de reserva, não movimentações bancárias adicionais.</p>
  {error&&<div className="finance-alert error" role="alert">{error}</div>}{message&&<div className="finance-alert success" role="status">{message}</div>}
  <div className="funds-tabs" role="tablist" aria-label="Gestão financeira">
   <button type="button" className={tab==="fundos"?"active":""} onClick={()=>setTab("fundos")}>Reservas e Fundos</button>
   <button type="button" className={tab==="orcamento"?"active":""} onClick={()=>setTab("orcamento")}>Planejamento Orçamentário</button>
   <button type="button" className={tab==="categorias"?"active":""} onClick={()=>setTab("categorias")}>Categorias</button>
  </div>
  {loading&&!data?<div className="finance-empty">Carregando dados financeiros…</div>:data&&<>
  {tab==="fundos"&&<>
   <div className="funds-summary-grid">
    <div><span>Saldo bancário consolidado</span><strong>{money(data.summary.saldoBancarioConsolidado)}</strong><small>Soma dos saldos atuais das contas ativas</small></div>
    <div><span>Reservas obrigatórias</span><strong>{money(data.summary.reservaObrigatoriaAlvo)}</strong><small>Registrado: {money(data.summary.reservaObrigatoriaRegistrada)}</small></div>
    <div><span>Excedente livre</span><strong>{money(data.summary.excedenteLivre)}</strong><small>Após reservas obrigatórias e outros fundos destinados</small></div>
    <div><span>Sugestão para Desenvolvimento</span><strong>{money(data.summary.sugestaoDesenvolvimento)}</strong><small>{data.summary.percentualDesenvolvimento??0}% do excedente elegível</small></div>
   </div>
   {data.summary.lacunaReservasObrigatorias>0&&<div className="statement-warning"><strong>Reservas obrigatórias ainda não completadas:</strong> faltam {money(data.summary.lacunaReservasObrigatorias)} para atingir as metas cadastradas. Esse valor já foi preservado no cálculo do excedente.</div>}
   <h3 className="funds-section-title">Posição de cada fundo</h3>
   <div className="funds-cards">
    {data.funds.map(f=><article className="fund-card" key={f.id}>
     <div className="fund-card-top"><span>{typeLabel(f.tipo)}</span><strong>{f.ativo?"Ativo":"Inativo"}</strong></div>
     <h3>{f.nome}</h3><div className="fund-card-balance">{money(f.saldo_atual)}</div>
     <div className="fund-card-meta">Meta: {f.meta_valor==null?"Não definida":money(Number(f.meta_valor))}{f.percentual_excedente!=null?" · "+f.percentual_excedente+"% do excedente":""}{f.obrigatoria?" · Reserva obrigatória":""}</div>
     {canEdit&&<details className="fund-edit"><summary>Editar configuração</summary><form onSubmit={updateFund}>
      <label>Nome<input required value={editingFund===f.id?fundDraft.nome:f.nome} onFocus={()=>{setEditingFund(f.id);setFundDraft({nome:f.nome,meta_valor:f.meta_valor==null?"":String(f.meta_valor),percentual_excedente:f.percentual_excedente==null?"":String(f.percentual_excedente),obrigatoria:f.obrigatoria,ativo:f.ativo});}} onChange={e=>setFundDraft(v=>({...v,nome:e.target.value}))}/></label>
      <label>Meta (R$)<input type="number" min="0" step="0.01" value={editingFund===f.id?fundDraft.meta_valor:(f.meta_valor??"")} onFocus={()=>{if(editingFund!==f.id){setEditingFund(f.id);setFundDraft({nome:f.nome,meta_valor:f.meta_valor==null?"":String(f.meta_valor),percentual_excedente:f.percentual_excedente==null?"":String(f.percentual_excedente),obrigatoria:f.obrigatoria,ativo:f.ativo});}}} onChange={e=>setFundDraft(v=>({...v,meta_valor:e.target.value}))}/></label>
      <label>Percentual do excedente (%)<input type="number" min="0" max="100" step="0.01" value={editingFund===f.id?fundDraft.percentual_excedente:(f.percentual_excedente??"")} onFocus={()=>{if(editingFund!==f.id){setEditingFund(f.id);setFundDraft({nome:f.nome,meta_valor:f.meta_valor==null?"":String(f.meta_valor),percentual_excedente:f.percentual_excedente==null?"":String(f.percentual_excedente),obrigatoria:f.obrigatoria,ativo:f.ativo});}}} onChange={e=>setFundDraft(v=>({...v,percentual_excedente:e.target.value}))}/></label>
      <label className="fund-edit-active"><input type="checkbox" checked={editingFund===f.id?fundDraft.obrigatoria:f.obrigatoria} onChange={e=>{if(editingFund!==f.id)setFundDraft({nome:f.nome,meta_valor:f.meta_valor==null?"":String(f.meta_valor),percentual_excedente:f.percentual_excedente==null?"":String(f.percentual_excedente),obrigatoria:f.obrigatoria,ativo:f.ativo});setEditingFund(f.id);setFundDraft(v=>({...v,obrigatoria:e.target.checked}));}}/> Preservar meta antes de calcular excedente</label>
      <label className="fund-edit-active"><input type="checkbox" checked={editingFund===f.id?fundDraft.ativo:f.ativo} onChange={e=>{if(editingFund!==f.id)setFundDraft({nome:f.nome,meta_valor:f.meta_valor==null?"":String(f.meta_valor),percentual_excedente:f.percentual_excedente==null?"":String(f.percentual_excedente),obrigatoria:f.obrigatoria,ativo:f.ativo});setEditingFund(f.id);setFundDraft(v=>({...v,ativo:e.target.checked}));}}/> Fundo ativo</label>
      <button className="finance-confirm-button" disabled={saving||editingFund!==f.id}>Salvar alterações</button>
     </form></details>}
    </article>)}
   </div>
   {canEdit&&<details className="fund-form-details"><summary>Cadastrar novo fundo</summary><form className="fund-form-grid" onSubmit={saveFund}>
    <label>Código único<input required maxLength={32} value={fundForm.codigo} onChange={e=>setFundForm(v=>({...v,codigo:e.target.value.toUpperCase()}))} placeholder="Ex.: RES_EVENTO"/></label>
    <label>Nome do fundo<input required value={fundForm.nome} onChange={e=>setFundForm(v=>({...v,nome:e.target.value}))} placeholder="Ex.: Reserva Reconcentre"/></label>
    <label>Tipo<select value={fundForm.tipo} onChange={e=>setFundForm(v=>({...v,tipo:e.target.value}))}>{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
    <label>Meta (R$)<input type="number" min="0" step="0.01" value={fundForm.meta_valor} onChange={e=>setFundForm(v=>({...v,meta_valor:e.target.value}))}/></label>
    <label>Percentual do excedente (%)<input type="number" min="0" max="100" step="0.01" value={fundForm.percentual_excedente} onChange={e=>setFundForm(v=>({...v,percentual_excedente:e.target.value}))}/></label>
    <label className="fund-edit-active"><input type="checkbox" checked={fundForm.obrigatoria} onChange={e=>setFundForm(v=>({...v,obrigatoria:e.target.checked}))}/> Preservar esta meta antes de calcular o excedente</label>
    <button className="finance-confirm-button" disabled={saving}>{saving?"Salvando…":"Cadastrar fundo"}</button>
   </form></details>}
   {canEdit&&<><h3 className="funds-section-title">Registrar movimentação de reserva</h3>
   <form className="fund-form-grid" onSubmit={saveDestination}>
    <label>Fundo<select required value={destForm.fundo_id} onChange={e=>setDestForm(v=>({...v,fundo_id:e.target.value}))}><option value="">Selecione</option>{activeFunds.map(f=><option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
    <label>Operação<select value={destForm.natureza} onChange={e=>setDestForm(v=>({...v,natureza:e.target.value,movimentacao_id:"",movimentacao_destino_id:""}))}>{natures.map(n=><option key={n.value} value={n.value}>{n.label}</option>)}</select></label>
    <label>{destForm.natureza==="utilizacao"?"Conta onde a reserva está alocada":"Conta de origem"}<select required value={destForm.conta_origem_id} onChange={e=>setDestForm(v=>({...v,conta_origem_id:e.target.value,movimentacao_id:""}))}><option value="">Selecione</option>{activeAccounts.map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco} · disponível {money(a.disponivel_para_destinacao)}</option>)}</select></label>
    {destForm.natureza==="transferencia_real"&&<label>Conta de destino<select required value={destForm.conta_destino_id} onChange={e=>setDestForm(v=>({...v,conta_destino_id:e.target.value,movimentacao_destino_id:""}))}><option value="">Selecione</option>{activeAccounts.filter(a=>a.id!==destForm.conta_origem_id).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco}</option>)}</select></label>}
    {destForm.natureza==="utilizacao"&&<label>Despesa vinculada<select required value={destForm.movimentacao_id} onChange={e=>setDestForm(v=>({...v,movimentacao_id:e.target.value}))}><option value="">Selecione a despesa</option>{expenseMovements.map(m=><option key={m.id} value={m.id}>{fmtMovement(m)}</option>)}</select></label>}
    {destForm.natureza==="transferencia_real"&&<><label>Saída da conta de origem<select required value={destForm.movimentacao_id} onChange={e=>setDestForm(v=>({...v,movimentacao_id:e.target.value}))}><option value="">Selecione a saída</option>{transferExpenseMovements.map(m=><option key={m.id} value={m.id}>{fmtMovement(m)}</option>)}</select></label><label>Entrada na conta de destino<select required value={destForm.movimentacao_destino_id} onChange={e=>setDestForm(v=>({...v,movimentacao_destino_id:e.target.value}))}><option value="">Selecione a entrada</option>{incomeMovements.map(m=><option key={m.id} value={m.id}>{fmtMovement(m)}</option>)}</select></label></>}
    <label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={destForm.valor} onChange={e=>setDestForm(v=>({...v,valor:e.target.value}))}/></label>
    <label>Data<input required type="date" value={destForm.data_destinacao} onChange={e=>setDestForm(v=>({...v,data_destinacao:e.target.value}))}/></label>
    <label className="fund-form-wide">Justificativa<input required maxLength={500} value={destForm.justificativa} onChange={e=>setDestForm(v=>({...v,justificativa:e.target.value}))} placeholder="Explique a finalidade desta operação"/></label>
    {destForm.natureza==="transferencia_real"&&<p className="fund-form-wide fund-inline-note">Esta operação move uma reserva já registrada da conta de origem para a conta de destino; não cria uma nova destinação. Se estiver destinando pela primeira vez após transferir o dinheiro, use “Destinação contábil” na conta de destino.</p>}
    {destForm.natureza==="utilizacao"&&selectedExpense&&<p className="fund-form-wide fund-inline-note">Despesa selecionada: {fmtMovement(selectedExpense)}</p>}
    {destForm.natureza==="transferencia_real"&&selectedExpense&&selectedIncome&&<p className="fund-form-wide fund-inline-note">A transferência será conferida com os dois lançamentos selecionados. Valores: {money(selectedExpense.valor)} e {money(selectedIncome.valor)}.</p>}
    {destForm.natureza!=="utilizacao"&&destForm.natureza!=="transferencia_real"&&selectedFund&&<p className="fund-form-wide fund-inline-note">Excedente livre atual: {money(data.summary.excedenteLivre)}. {selectedFund.tipo==="desenvolvimento"?"Destinação sugerida para Desenvolvimento: "+money(data.summary.sugestaoDesenvolvimento):selectedFund.tipo==="reserva_seguranca"||selectedFund.tipo==="reserva_gestao_seguinte"?"Lacuna das reservas obrigatórias: "+money(data.summary.lacunaReservasObrigatorias):"O valor será limitado ao excedente livre."}</p>}
    <button className="finance-confirm-button" disabled={saving||!activeFunds.length||!activeAccounts.length}>{saving?"Registrando…":"Registrar operação"}</button>
   </form></>}
   <h3 className="funds-section-title">Histórico de destinações e utilizações</h3>
   {!allocations.length?<div className="finance-empty">Ainda não há operações registradas nos fundos.</div>:<div className="statement-table-wrap"><table className="statement-table"><thead><tr><th>Data</th><th>Fundo</th><th>Operação</th><th>Conta de origem</th><th>Valor</th><th>Justificativa</th></tr></thead><tbody>{allocations.map(a=><tr key={a.id}><td>{date(a.data_destinacao)}</td><td>{data.funds.find(f=>f.id===a.fundo_id)?.nome||"Fundo"}</td><td>{natureLabel(a.natureza)}</td><td>{data.accounts.find(c=>c.id===a.conta_origem_id)?.nome||"Conta"}{a.conta_destino_id?" → "+(data.accounts.find(c=>c.id===a.conta_destino_id)?.nome||"Destino"):""}</td><td>{money(a.valor)}</td><td>{a.justificativa}</td></tr>)}</tbody></table></div>}
   <div className="funds-account-list"><h3 className="funds-section-title">Disponibilidade por conta</h3>{data.accounts.map(a=><div key={a.id}><span><strong>{a.nome}</strong><small>{a.banco} · Saldo: {money(a.saldo_atual)} · Reservado: {money(a.reservado_no_fundo)}</small></span><strong>{money(a.disponivel_para_destinacao)}</strong></div>)}</div>
  </>}
  {tab==="orcamento"&&<>
   <h3 className="funds-section-title">Orçamento por categoria e competência</h3>
   {canEdit&&<form className="fund-form-grid" onSubmit={saveBudget}>
    <label>Competência<input required type="month" value={budgetForm.competencia} onChange={e=>setBudgetForm(v=>({...v,competencia:e.target.value}))}/></label>
    <label>Categoria de despesa<select required value={budgetForm.categoria_id} onChange={e=>setBudgetForm(v=>({...v,categoria_id:e.target.value}))}><option value="">Selecione</option>{expenseCategories.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
    <label>Valor previsto (R$)<input required type="number" min="0" step="0.01" value={budgetForm.valor_previsto} onChange={e=>setBudgetForm(v=>({...v,valor_previsto:e.target.value}))}/></label>
    <label>Justificativa<input value={budgetForm.justificativa} onChange={e=>setBudgetForm(v=>({...v,justificativa:e.target.value}))}/></label>
    <button className="finance-confirm-button" disabled={saving||!expenseCategories.length}>{saving?"Salvando…":"Salvar orçamento"}</button>
   </form>}
   <div className="funds-budget-filter"><label>Consultar competência<input type="month" value={budgetMonth} onChange={e=>setBudgetMonth(e.target.value)}/></label></div>
   {!monthBudgets.length?<div className="finance-empty">Nenhum orçamento cadastrado para este mês.</div>:<div className="statement-table-wrap"><table className="statement-table"><thead><tr><th>Categoria</th><th>Previsto</th><th>Realizado</th><th>Saldo do orçamento</th><th>Execução</th></tr></thead><tbody>{monthBudgets.map(b=>{const actual=(data.movements||[]).filter(m=>m.tipo==="despesa"&&m.status==="confirmada"&&m.categoria_id===b.categoria_id&&m.data_movimento.slice(0,7)===budgetMonth).reduce((sum,m)=>sum+Number(m.valor),0);const pct=Number(b.valor_previsto)>0?actual/Number(b.valor_previsto)*100:actual>0?100:0;return <tr key={b.id}><td>{categories.find(c=>c.id===b.categoria_id)?.nome||"Categoria"}</td><td>{money(b.valor_previsto)}</td><td>{money(actual)}</td><td>{money(Number(b.valor_previsto)-actual)}</td><td><div className="budget-progress"><span style={{width:Math.min(100,Math.max(0,pct))+"%"}}/></div>{pct.toFixed(1)}%</td></tr>;})}</tbody></table></div>}
  </>}
  {tab==="categorias"&&<>
   <h3 className="funds-section-title">Categorias financeiras</h3>
   {canEdit&&<form className="fund-form-grid" onSubmit={saveCategory}>
    <label>Nome da categoria<input required maxLength={80} value={categoryForm.nome} onChange={e=>setCategoryForm(v=>({...v,nome:e.target.value}))}/></label>
    <label>Tipo<select value={categoryForm.tipo} onChange={e=>setCategoryForm(v=>({...v,tipo:e.target.value}))}><option value="despesa">Despesa</option><option value="receita">Receita</option><option value="ambos">Ambos</option></select></label>
    <button className="finance-confirm-button" disabled={saving}>Cadastrar categoria</button>
   </form>}
   <div className="statement-table-wrap"><table className="statement-table"><thead><tr><th>Categoria</th><th>Tipo</th><th>Status</th><th>Ação</th></tr></thead><tbody>{categories.map(c=><tr key={c.id}><td>{c.nome}</td><td>{c.tipo==="receita"?"Receita":c.tipo==="despesa"?"Despesa":"Ambos"}</td><td>{c.ativa?"Ativa":"Inativa"}</td><td>{canEdit&&<button type="button" className="admin-refresh" onClick={()=>void toggleCategory(c)}>{c.ativa?"Inativar":"Reativar"}</button>}</td></tr>)}</tbody></table></div>
  </>}
  </>}
 </section>;
}
