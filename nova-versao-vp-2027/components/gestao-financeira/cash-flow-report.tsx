"use client";

import { useEffect, useMemo, useState } from "react";

type Account = { id:string; nome:string; banco:string; saldo_inicial:number|string; data_saldo_inicial:string|null };
type Category = { id:string; nome:string };
type Movement = { id:string; conta_id:string; data_movimento:string; finalidade:string|null; descricao_bancaria:string|null; tipo:"receita"|"despesa"; valor:number|string; categoria_id:string|null; projeto_atividade:string|null; status:string; status_identificacao:string; origem:string; vp_contas_bancarias?:{nome:string;banco:string}; vp_categorias_financeiras?:{nome:string} };
type ReportData = { accounts:Account[]; categories:Category[]; movements:Movement[]; openingBalances:Record<string,number>; pending:Movement[]; canView:boolean };
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v);
const date=(v:string)=>v?new Date(v+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const monthStart=()=>{const d=new Date();return localDate(new Date(d.getFullYear(),d.getMonth(),1))};
const today=()=>localDate(new Date());

export default function CashFlowReport(){
 const [start,setStart]=useState(monthStart),[end,setEnd]=useState(today),[account,setAccount]=useState(""),[data,setData]=useState<ReportData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[generated,setGenerated]=useState(false);
 async function load(){
  const normalize=(value:string)=>{if(/^\\d{4}-\\d{2}-\\d{2}$/.test(value))return value;const br=value.match(/^(\\d{2})\\/(\\d{2})\\/(\\d{4})$/);return br?br[3]+"-"+br[2]+"-"+br[1]:"";};
  const normalizedStart=normalize(start),normalizedEnd=normalize(end);
  if(!normalizedStart||!normalizedEnd||normalizedStart>normalizedEnd){setError("Informe um período válido. Confira as datas inicial e final.");return;}
  setLoading(true);setError("");setGenerated(false);
  try{const q=new URLSearchParams({inicio:normalizedStart,fim:normalizedEnd});if(account)q.set("conta",account);
   const r=await fetch("/api/gestao-financeira/fluxo-caixa?"+q.toString(),{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível gerar o relatório.");
   setData(b);setGenerated(true);
  }catch(e){setError(e instanceof Error?e.message:"Erro ao gerar relatório.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const confirmed=(data?.movements||[]).filter(m=>m.status==="confirmada");
 const income=confirmed.filter(m=>m.tipo==="receita").reduce((s,m)=>s+Number(m.valor),0);
 const expense=confirmed.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+Number(m.valor),0);
 const opening=Object.values(data?.openingBalances||{}).reduce((s,v)=>s+v,0);
 const closing=opening+income-expense;
 const accountRows=(data?.accounts||[]).filter(a=>!account||a.id===account).map(a=>{const rows=confirmed.filter(m=>m.conta_id===a.id);const inc=rows.filter(m=>m.tipo==="receita").reduce((s,m)=>s+Number(m.valor),0);const out=rows.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+Number(m.valor),0);return {id:a.id,name:a.nome,bank:a.banco,opening:data?.openingBalances[a.id]||0,income:inc,expense:out,closing:(data?.openingBalances[a.id]||0)+inc-out};});
 const byCategory=useMemo(()=>{const map=new Map<string,{income:number;expense:number}>();for(const m of confirmed.filter(item=>item.status_identificacao!=="aguardando_identificacao")){const name=data?.categories.find(c=>c.id===m.categoria_id)?.nome||m.vp_categorias_financeiras?.nome||"Sem categoria";const x=map.get(name)||{income:0,expense:0};x[m.tipo==="receita"?"income":"expense"]+=Number(m.valor);map.set(name,x);}return [...map.entries()].sort((a,b)=>(b[1].income+b[1].expense)-(a[1].income+a[1].expense));},[data]);
 return <section className="finance-panel cash-report-panel">
  <div className="finance-panel-heading"><div><span className="eyebrow">RELATÓRIOS FINANCEIROS</span><h2>Fluxo de caixa — relatório do período</h2></div><button className="finance-confirm-button no-print" onClick={()=>window.print()} disabled={!generated||loading}>Imprimir / salvar PDF</button></div>
  <p className="finance-help">Gere um documento com a movimentação consolidada das contas, entradas, saídas, saldos e pendências. Somente movimentações confirmadas compõem os totais.</p>
  {error&&<div className="finance-alert error">{error}</div>}
  <div className="statement-upload-grid cash-report-filters no-print">
   <label className="statement-field">Data inicial<input type="date" value={start} onChange={e=>{setStart(e.target.value);setError("");}}/></label>
   <label className="statement-field">Data final<input type="date" value={end} onChange={e=>{setEnd(e.target.value);setError("");}}/></label>
   <label className="statement-field">Conta<select value={account} onChange={e=>setAccount(e.target.value)}><option value="">Todas as contas</option>{(data?.accounts||[]).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco}</option>)}</select></label>
   <button className="finance-refresh" onClick={()=>void load()} disabled={loading}>{loading?"Gerando…":"Gerar relatório"}</button>
  </div>
  {loading&&!data?<div className="finance-empty">Preparando relatório…</div>:generated&&data&&<>
   <div className="cash-report-document" id="cash-flow-print">
    <header className="cash-report-title"><span>FARMÁCIA JR. · VICE-PRESIDÊNCIA</span><h2>Relatório de fluxo de caixa</h2><p>Período: {date(start)} a {date(end)} · {accountRows.length===1?accountRows[0].name:"Consolidado de todas as contas"}</p></header>
    <div className="cash-report-summary">
     <div><span>Saldo inicial</span><strong>{money(opening)}</strong></div><div><span>Total de entradas</span><strong className="statement-credit">{money(income)}</strong></div><div><span>Total de saídas</span><strong className="statement-debit">{money(expense)}</strong></div><div><span>Resultado do período</span><strong>{money(income-expense)}</strong></div><div><span>Saldo final</span><strong>{money(closing)}</strong></div>
    </div>
    <h3>Resumo por conta bancária</h3>
    <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Conta</th><th>Saldo inicial</th><th>Entradas</th><th>Saídas</th><th>Saldo final</th></tr></thead><tbody>{accountRows.map(a=><tr key={a.id}><td><strong>{a.name}</strong><small>{a.bank}</small></td><td>{money(a.opening)}</td><td className="statement-credit">{money(a.income)}</td><td className="statement-debit">{money(a.expense)}</td><td><strong>{money(a.closing)}</strong></td></tr>)}</tbody></table></div>
    <h3>Movimentações por categoria</h3>
    <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Categoria</th><th>Entradas</th><th>Saídas</th><th>Resultado</th></tr></thead><tbody>{byCategory.map(([name,v])=><tr key={name}><td>{name}</td><td className="statement-credit">{money(v.income)}</td><td className="statement-debit">{money(v.expense)}</td><td>{money(v.income-v.expense)}</td></tr>)}{!byCategory.length&&<tr><td colSpan={4}>Nenhuma movimentação confirmada no período.</td></tr>}</tbody></table></div>
    <h3>Detalhamento das movimentações confirmadas</h3>
    <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Data</th><th>Conta</th><th>Finalidade / descrição</th><th>Categoria</th><th>Tipo</th><th>Valor</th></tr></thead><tbody>{confirmed.map(m=><tr key={m.id}><td>{date(m.data_movimento)}</td><td>{m.vp_contas_bancarias?.nome||data.accounts.find(a=>a.id===m.conta_id)?.nome||"—"}</td><td><strong>{m.finalidade||"Aguardando identificação"}</strong>{m.descricao_bancaria&&<small>{m.descricao_bancaria}</small>}</td><td>{data.categories.find(c=>c.id===m.categoria_id)?.nome||m.vp_categorias_financeiras?.nome||"Sem categoria"}</td><td>{m.tipo==="receita"?"Entrada":"Saída"}</td><td className={m.tipo==="receita"?"statement-credit":"statement-debit"}>{money(Number(m.valor))}</td></tr>)}</tbody></table></div>
    <h3>Pendências de identificação</h3>
    <p className="cash-report-pending">{data.pending.length?data.pending.length+" movimentação(ões) confirmada(s) aguardam identificação e não entram nos totais por categoria.":"Não há movimentações aguardando identificação no período."}</p>
    {data.pending.length>0&&<ul>{data.pending.map(m=><li key={m.id}>{date(m.data_movimento)} · {m.descricao_bancaria||"Sem descrição"} · {money(Number(m.valor))}</li>)}</ul>}
    <div className="cash-report-observations"><strong>Observações / análise da Vice-Presidência</strong><p>________________________________________________________________________________</p><p>________________________________________________________________________________</p><p>________________________________________________________________________________</p></div>
    <footer className="cash-report-footer">Documento gerado pelo sistema da Vice-Presidência da Farmácia Jr. · {new Date().toLocaleString("pt-BR")}</footer>
   </div>
  </>}
 </section>;
}
