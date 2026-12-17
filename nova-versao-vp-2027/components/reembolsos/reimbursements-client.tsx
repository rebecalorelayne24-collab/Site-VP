"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Reembolso = {
 id: string; codigo: number; membro_nome: string; membro_email: string | null; descricao: string;
 valor_solicitado: number; valor_aprovado: number | null; data_cadastro: string; data_completo: string | null;
 data_decisao: string | null; data_pagamento: string | null; status: string; justificativa_decisao: string | null;
 observacoes: string | null;
};
const brl = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
const date = (value: string | null) => value ? new Date(value).toLocaleDateString("pt-BR") : "—";
function businessDaysBetween(start: string, end: string) {
 const a = new Date(start), b = new Date(end); let count = 0;
 for (const d = new Date(a.getFullYear(), a.getMonth(), a.getDate()+1); d <= b; d.setDate(d.getDate()+1)) if (d.getDay() !== 0 && d.getDay() !== 6) count++;
 return count;
}
function onTime(item: Reembolso) { return item.data_completo && item.data_decisao ? businessDaysBetween(item.data_completo, item.data_decisao) <= 5 : false; }

export default function ReimbursementsClient({ canCreate: initialCreate, canEdit: initialEdit, canApprove: initialApprove }: { canCreate: boolean; canEdit: boolean; canApprove: boolean }) {
 const [rows,setRows] = useState<Reembolso[]>([]), [canCreate,setCanCreate]=useState(initialCreate), [canEdit,setCanEdit]=useState(initialEdit), [canApprove,setCanApprove]=useState(initialApprove);
 const [loading,setLoading]=useState(true), [error,setError]=useState(""), [notice,setNotice]=useState("");
 const [month,setMonth]=useState(new Date().toISOString().slice(0,7)), [showForm,setShowForm]=useState(false);
 const [name,setName]=useState(""), [email,setEmail]=useState(""), [description,setDescription]=useState(""), [amount,setAmount]=useState(""), [expenseDate,setExpenseDate]=useState(""), [complete,setComplete]=useState(false), [notes,setNotes]=useState("");
 const [decisionId,setDecisionId]=useState(""), [decisionAmount,setDecisionAmount]=useState(""), [reason,setReason]=useState("");
 const load = useCallback(async () => {
  setLoading(true); setError("");
  try { const response=await fetch("/api/reembolsos?month="+month,{cache:"no-store"}); const data=await response.json(); if(!response.ok) throw new Error(data.error||"Falha ao carregar."); setRows(data.rows||[]); setCanCreate(data.canCreate); setCanEdit(data.canEdit); setCanApprove(data.canApprove); }
  catch(e){setError(e instanceof Error?e.message:"Erro inesperado.");} finally{setLoading(false);}
 },[month]);
 useEffect(()=>{void load()},[load]);
 const completeRows=useMemo(()=>rows.filter(r=>r.data_completo),[rows]);
 const decided=useMemo(()=>completeRows.filter(r=>r.data_decisao),[completeRows]);
 const onTimeCount=useMemo(()=>decided.filter(onTime).length,[decided]);
 const rate=decided.length?Math.round(onTimeCount/decided.length*100):0;
 const submit=async(e:FormEvent)=>{e.preventDefault();setError("");setNotice("");try{const r=await fetch("/api/reembolsos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({membro_nome:name,membro_email:email,descricao:description,valor_solicitado:amount,data_despesa:expenseDate||null,completo:complete,observacoes:notes})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Falha ao salvar.");setShowForm(false);setName("");setEmail("");setDescription("");setAmount("");setExpenseDate("");setComplete(false);setNotes("");setNotice("Reembolso cadastrado.");await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao cadastrar.");}};
 const act=async(id:string,action:string,extra:Record<string,string>={})=>{setError("");setNotice("");try{const r=await fetch("/api/reembolsos",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,action,...extra})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Falha ao atualizar.");setNotice("Reembolso atualizado e histórico registrado.");setDecisionId("");setReason("");await load();}catch(e){setError(e instanceof Error?e.message:"Erro ao atualizar.");}};
 const totals=useMemo(()=>({requested:rows.reduce((s,r)=>s+Number(r.valor_solicitado),0),approved:rows.filter(r=>["aprovado","pago"].includes(r.status)).reduce((s,r)=>s+Number(r.valor_aprovado||0),0),paid:rows.filter(r=>r.status==="pago").reduce((s,r)=>s+Number(r.valor_aprovado||r.valor_solicitado),0)}),[rows]);
 const statusLabel:Record<string,string>={pendente_complemento:"Aguardando complementação",completo:"Completo",em_analise:"Em análise",aprovado:"Aprovado",recusado:"Recusado",pago:"Pago"};
 return <main className="module-shell">
  <header className="module-header"><div><a href="/" className="back-link">← Página inicial</a><span className="module-eyebrow">FINANCEIRO · CONTROLE DE SOLICITAÇÕES</span><h1>Reembolsos</h1><p>Cadastro, conferência, decisão e acompanhamento dos pagamentos.</p></div><div className="module-header-actions"><button className="button button-light" onClick={()=>window.print()}>Imprimir / salvar PDF</button>{canCreate&&<button className="button button-primary" onClick={()=>setShowForm(v=>!v)}>＋ Novo reembolso</button>}</div></header>
  <section className="goal-card"><div className="goal-top"><div><span className="module-eyebrow">INDICADOR DE DESEMPENHO</span><h2>Decisão final em até cinco dias úteis</h2><p>Meta: pelo menos 90% dos pedidos completos.</p></div><strong className={rate>=90?"goal-hit":"goal-number"}>{rate}%</strong></div><div className="goal-track"><div className="goal-fill" style={{width:rate+"%"}}/></div><div className="goal-foot"><span>{onTimeCount} de {decided.length} pedidos decididos no prazo</span><span>{decided.length} pedidos completos com decisão</span></div><small>O cálculo considera somente pedidos completos que já receberam decisão. Pedidos ainda sem decisão aparecem na lista e não entram no percentual até serem decididos.</small></section>
  <div className="month-tools"><label>Relatório mensal <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><span>O relatório inclui todos os pedidos cadastrados no mês, inclusive pendentes.</span></div>
  <section className="summary-grid"><article><span>Solicitações no mês</span><strong>{rows.length}</strong></article><article><span>Valor solicitado</span><strong>{brl(totals.requested)}</strong></article><article><span>Valor aprovado</span><strong>{brl(totals.approved)}</strong></article><article><span>Valor pago</span><strong>{brl(totals.paid)}</strong></article></section>
  {showForm&&<section className="module-panel"><div className="panel-title"><h2>Novo reembolso</h2><button className="text-button" onClick={()=>setShowForm(false)}>Fechar</button></div><p className="form-hint">A assessora registra a solicitação após receber o contato do membro. O membro não abre o pedido pelo site.</p><form className="reimbursement-form" onSubmit={submit}><label>Nome do membro<input required value={name} onChange={e=>setName(e.target.value)} /></label><label>E-mail (opcional)<input type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label><label className="wide">Descrição / justificativa<input required value={description} onChange={e=>setDescription(e.target.value)} /></label><label>Valor solicitado (R$)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} /></label><label>Data da despesa<input type="date" value={expenseDate} onChange={e=>setExpenseDate(e.target.value)} /></label><label className="wide">Observações<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2}/></label><label className="check-label"><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> Solicitação já está completa e pronta para análise</label><div className="form-actions"><button className="button button-primary" type="submit">Salvar solicitação</button></div></form></section>}
  {decisionId&&<section className="module-panel"><h2>{decisionAmount?"Aprovar reembolso":"Registrar decisão"}</h2><label>Justificativa / motivo<textarea value={reason} onChange={e=>setReason(e.target.value)} rows={2}/></label>{decisionAmount&&<label>Valor aprovado (R$)<input type="number" min="0.01" step="0.01" value={decisionAmount} onChange={e=>setDecisionAmount(e.target.value)}/></label>}<div className="form-actions"><button className="button button-primary" onClick={()=>void act(decisionId,decisionAmount?"aprovar":"recusar",decisionAmount?{valor_aprovado:decisionAmount,justificativa:reason}:{justificativa:reason})}>Confirmar decisão</button><button className="button button-light" onClick={()=>{setDecisionId("");setDecisionAmount("");setReason("")}}>Cancelar</button></div></section>}
  {error&&<div className="module-alert error">{error}</div>}{notice&&<div className="module-alert success">{notice}</div>}
  <section className="module-panel report-content"><div className="panel-title"><div><span className="module-eyebrow">ACOMPANHAMENTO</span><h2>Reembolsos do período</h2></div><span className="period-label">{month}</span></div>
   {loading?<p>Carregando solicitações…</p>:rows.length===0?<div className="empty-state">Nenhum reembolso cadastrado neste mês.</div>:<div className="table-wrap"><table className="reimbursement-table"><thead><tr><th>Código</th><th>Membro / descrição</th><th>Cadastro</th><th>Valor</th><th>Status</th><th>Decisão</th><th className="no-print">Ações</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>#{r.codigo}</td><td><strong>{r.membro_nome}</strong><small>{r.descricao}</small></td><td>{date(r.data_cadastro)}</td><td>{brl(Number(r.valor_solicitado))}</td><td><span className={"status status-"+r.status}>{statusLabel[r.status]||r.status}</span></td><td>{date(r.data_decisao)}</td><td className="row-actions no-print">{canEdit&&r.status==="pendente_complemento"&&<button onClick={()=>void act(r.id,"marcar_completo")}>Marcar completo</button>}{canApprove&&r.status==="completo"&&<><button onClick={()=>{setDecisionId(r.id);setDecisionAmount(String(r.valor_solicitado));}}>Aprovar</button><button onClick={()=>{setDecisionId(r.id);setDecisionAmount("");}}>Recusar</button></>}{canEdit&&r.status==="aprovado"&&<button onClick={()=>void act(r.id,"pagar")}>Registrar pagamento</button>}</td></tr>)}</tbody></table></div>}
   <div className="report-foot"><span>Relatório referente a {month}. Gerado em {new Date().toLocaleDateString("pt-BR")}.</span><span>Farmácia Jr. · Vice-Presidência</span></div>
  </section>
 </main>;
}
