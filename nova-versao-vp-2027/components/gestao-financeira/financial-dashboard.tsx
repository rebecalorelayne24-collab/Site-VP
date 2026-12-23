"use client";

import { useEffect, useMemo, useState } from "react";

type Account={id:string;nome:string;banco:string;saldo_inicial:number|string;data_saldo_inicial:string|null};
type Category={id:string;nome:string};
type Movement={id:string;conta_id:string;data_movimento:string;finalidade:string|null;descricao_bancaria:string|null;tipo:"receita"|"despesa";valor:number|string;departamento:string|null;categoria_id:string|null;projeto_atividade:string|null;status:string;origem:string};
type Fund={id:string;nome:string;tipo:string;meta_valor:number|string|null;obrigatoria:boolean;saldo_atual?:number};
type Allocation={fundo_id:string;valor:number|string;natureza:string;data_destinacao:string};
type Data={accounts:Account[];categories:Category[];movements:Movement[];openingBalances:Record<string,number>;funds:Fund[];allocations:Allocation[];pending:Movement[]};
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:0}).format(n);
const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const firstDay=()=>localDate(new Date(new Date().getFullYear(),new Date().getMonth(),1));
const today=()=>localDate(new Date());
const monthName=(v:string)=>new Date(v+"-15T12:00:00").toLocaleDateString("pt-BR",{month:"short",year:"2-digit"});
export default function FinancialDashboard(){
 const [start,setStart]=useState(firstDay),[end,setEnd]=useState(today),[account,setAccount]=useState(""),[data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
 async function load(){
  if(!start||!end||start>end){setError("Confira o período selecionado.");return;}
  setLoading(true);setError("");
  try{const q=new URLSearchParams({inicio:start,fim:end});if(account)q.set("conta",account);
   const r=await fetch("/api/gestao-financeira/fluxo-caixa?"+q.toString(),{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível carregar o painel.");
   setData(b);
  }catch(e){setError(e instanceof Error?e.message:"Erro ao carregar o painel.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const confirmed=(data?.movements||[]).filter(m=>m.status==="confirmada");
 const income=confirmed.filter(m=>m.tipo==="receita").reduce((s,m)=>s+Number(m.valor||0),0);
 const expenses=confirmed.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+Number(m.valor||0),0);
 const result=income-expenses, margin=income?result/income*100:0;
 const monthly=useMemo(()=>{const map=new Map<string,{income:number;expenses:number}>();for(const m of confirmed){const k=m.data_movimento.slice(0,7),v=map.get(k)||{income:0,expenses:0};v[m.tipo==="receita"?"income":"expenses"]+=Number(m.valor||0);map.set(k,v);}return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[data]);
 const categories=useMemo(()=>{const map=new Map<string,number>();for(const m of confirmed.filter(x=>x.tipo==="despesa")){const name=data?.categories.find(c=>c.id===m.categoria_id)?.nome||"Sem categoria";map.set(name,(map.get(name)||0)+Number(m.valor||0));}return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);},[data]);
 const departments=useMemo(()=>{const map=new Map<string,number>();for(const m of confirmed.filter(x=>x.tipo==="despesa")){const name=m.departamento||"Não informado";map.set(name,(map.get(name)||0)+Number(m.valor||0));}return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);},[data]);
 const average=confirmed.filter(m=>m.tipo==="receita").length?income/confirmed.filter(m=>m.tipo==="receita").length:0;
 const cash=(data?.accounts||[]).reduce((s,a)=>s+Number(data?.openingBalances[a.id]||0)+(confirmed.filter(m=>m.conta_id===a.id&&m.tipo==="receita").reduce((v,m)=>v+Number(m.valor),0))-(confirmed.filter(m=>m.conta_id===a.id&&m.tipo==="despesa").reduce((v,m)=>v+Number(m.valor),0)),0);
 const maxMonthly=Math.max(1,...monthly.flatMap(([,v])=>[v.income,v.expenses]));
 const maxCategory=Math.max(1,...categories.map(x=>x[1]));
 const maxDepartment=Math.max(1,...departments.map(x=>x[1]));
 const fundBalances=(data?.funds||[]).map(f=>{const rows=(data?.allocations||[]).filter(a=>a.fundo_id===f.id);const balance=rows.reduce((s,a)=>s+(a.natureza==="utilizacao"?-1: a.natureza==="transferencia_real"?0:1)*Number(a.valor||0),0);return {...f,balance};});
 return <section className="finance-dashboard" id="painel-executivo">
  <header className="finance-dashboard-heading"><div><span className="eyebrow">VISÃO GERENCIAL · VICE-PRESIDÊNCIA</span><h2>Painel Executivo</h2><p>Acompanhe a saúde financeira, os resultados e os compromissos da Farmácia Jr.</p></div><span className="finance-dashboard-mark" aria-hidden="true">✦</span></header>
  <div className="finance-dashboard-filters">
   <label>De<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label>Até<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
   <label>Conta<select value={account} onChange={e=>setAccount(e.target.value)}><option value="">Todas as contas</option>{(data?.accounts||[]).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco}</option>)}</select></label>
   <button onClick={()=>void load()} disabled={loading}>{loading?"Atualizando…":"Atualizar painel"}</button>
  </div>
  {error&&<div className="finance-alert error">{error}</div>}
  {loading&&!data?<div className="finance-empty">Carregando indicadores financeiros…</div>:<>
   <div className="finance-dashboard-kpis">
    <article className="finance-kpi income"><span>Receitas confirmadas</span><strong>{money(income)}</strong><small>Entradas no período</small></article>
    <article className="finance-kpi expense"><span>Despesas confirmadas</span><strong>{money(expenses)}</strong><small>Saídas no período</small></article>
    <article className={`finance-kpi ${result>=0?"positive":"negative"}`}><span>Resultado operacional</span><strong>{money(result)}</strong><small>{margin.toLocaleString("pt-BR",{maximumFractionDigits:1})}% de margem</small></article>
    <article className="finance-kpi neutral"><span>Saldo consolidado estimado</span><strong>{money(cash)}</strong><small>Com base nos saldos iniciais e lançamentos do período</small></article>
   </div>
   <div className="finance-dashboard-secondary">
    <div><span>Movimentações confirmadas</span><strong>{confirmed.length}</strong></div>
    <div><span>Ticket médio de receita</span><strong>{money(average)}</strong></div>
    <div><span>Contas cadastradas</span><strong>{data?.accounts.length||0}</strong></div>
    <div><span>Despesas sem categoria</span><strong>{confirmed.filter(m=>m.tipo==="despesa"&&!m.categoria_id).length}</strong></div>
   </div>
   {!confirmed.length&&<div className="finance-dashboard-empty"><span>✦</span><div><strong>Seu painel está pronto para receber os primeiros lançamentos.</strong><p>Assim que as contas e movimentações forem cadastradas e confirmadas, os indicadores e gráficos serão preenchidos automaticamente.</p><a href="#contas">Cadastrar contas bancárias</a></div></div>}
   <div className="finance-dashboard-grid">
    <article className="finance-dashboard-card finance-dashboard-wide"><div className="finance-card-title"><div><span>DESEMPENHO NO PERÍODO</span><h3>Evolução de receitas e despesas</h3></div><small>{monthly.length} competência(s)</small></div>
     {monthly.length?<div className="finance-monthly-chart">{monthly.map(([month,v])=><div className="finance-month-column" key={month}><div className="finance-month-bars"><i className="income" style={{height:`${v.income/maxMonthly*100}%`}} title={`Receitas: ${money(v.income)}`}/><i className="expense" style={{height:`${v.expenses/maxMonthly*100}%`}} title={`Despesas: ${money(v.expenses)}`}/></div><span>{monthName(month)}</span></div>)}</div>:<p className="finance-chart-empty">Sem movimentações confirmadas neste período.</p>}
     <div className="finance-chart-legend"><span><i className="income"/>Receitas</span><span><i className="expense"/>Despesas</span></div>
    </article>
    <article className="finance-dashboard-card"><div className="finance-card-title"><div><span>COMPOSIÇÃO DAS SAÍDAS</span><h3>Despesas por categoria</h3></div></div>
     {categories.length?<div className="finance-ranking">{categories.map(([name,value])=><div key={name}><div><span>{name}</span><strong>{money(value)}</strong></div><i><b style={{width:`${value/maxCategory*100}%`}}/></i></div>)}</div>:<p className="finance-chart-empty">As categorias aparecerão após os primeiros lançamentos.</p>}
    </article>
    <article className="finance-dashboard-card"><div className="finance-card-title"><div><span>VISÃO ORGANIZACIONAL</span><h3>Despesas por diretoria</h3></div></div>
     {departments.length?<div className="finance-ranking">{departments.map(([name,value])=><div key={name}><div><span>{name}</span><strong>{money(value)}</strong></div><i><b style={{width:`${value/maxDepartment*100}%`}}/></i></div>)}</div>:<p className="finance-chart-empty">Sem despesas classificadas por diretoria.</p>}
    </article>
    <article className="finance-dashboard-card finance-dashboard-wide"><div className="finance-card-title"><div><span>PLANEJAMENTO FINANCEIRO</span><h3>Reservas e fundos</h3></div><a href="#fundos">Gerenciar fundos →</a></div>
     {fundBalances.length?<div className="finance-fund-overview">{fundBalances.map(f=><div key={f.id}><span>{f.nome}</span><strong>{money(f.balance)}</strong><small>{f.obrigatoria?"Reserva obrigatória":"Reserva complementar"}{f.meta_valor!=null?` · Meta ${money(Number(f.meta_valor))}`:""}</small></div>)}</div>:<p className="finance-chart-empty">Nenhum fundo cadastrado.</p>}
    </article>
   </div>
   <footer className="finance-dashboard-footnote">Indicadores calculados com movimentações confirmadas. Rascunhos e lançamentos estornados não entram nos totais. O saldo consolidado é estimado a partir dos saldos iniciais cadastrados e das movimentações retornadas para o período.</footer>
  </>}
 </section>;
}
