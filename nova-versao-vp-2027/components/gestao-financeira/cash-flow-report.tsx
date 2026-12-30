"use client";

import { useEffect, useMemo, useState } from "react";
import { downloadCashFlowExcel } from "./cash-flow-excel";
import DocumentoTimbrado from "@/components/documents/documento-timbrado";

type Account = { id:string; nome:string; banco:string; saldo_inicial:number|string; data_saldo_inicial:string|null };
type Category = { id:string; nome:string };
type Movement = { id:string; conta_id:string; data_movimento:string; finalidade:string|null; descricao_bancaria:string|null; tipo:"receita"|"despesa"; valor:number|string; valor_bruto:number|string|null; taxas:number|string; departamento:string|null; nota_fiscal_status:string; status_contabil:string; categoria_id:string|null; projeto_atividade:string|null; status:string; status_identificacao:string; origem:string; vp_contas_bancarias?:{nome:string;banco:string}; vp_categorias_financeiras?:{nome:string} };
type Fund={id:string;codigo:string;nome:string;tipo:string;meta_valor:number|string|null;percentual_excedente:number|string|null;obrigatoria:boolean};type Allocation={id:string;fundo_id:string;conta_origem_id:string;conta_destino_id:string|null;movimentacao_id:string|null;movimentacao_destino_id:string|null;valor:number|string;data_destinacao:string;natureza:string;justificativa:string};type Budget={id:string;competencia:string;categoria_id:string;valor_previsto:number|string;justificativa:string|null};type Line={id:string;data_movimento:string;descricao_original:string;valor:number|string;tipo:string;status:string;movimentacao_id:string|null};type SaleLink={id:string;movimentacao_id:string;valor_venda:number|string;data_venda:string|null;descricao_venda:string|null;status:string;valor_conciliado:number|string};type ReportData = { accounts:Account[]; categories:Category[]; movements:Movement[]; openingBalances:Record<string,number>; pending:Movement[]; funds:Fund[]; allocations:Allocation[]; budgets:Budget[]; statementLines:Line[]; salesLinks:SaleLink[] };
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v);
const date=(v:string)=>v?new Date(v+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const localDate=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const monthStart=()=>{const d=new Date();return localDate(new Date(d.getFullYear(),d.getMonth(),1));};
const today=()=>localDate(new Date());

export default function CashFlowReport(){
 const [start,setStart]=useState(monthStart),[end,setEnd]=useState(today),[account,setAccount]=useState(""),[project,setProject]=useState(""),[department,setDepartment]=useState(""),[status,setStatus]=useState("todos"),[data,setData]=useState<ReportData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[generated,setGenerated]=useState(false);
 async function load(){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end){setError("Informe um período válido. Confira as datas inicial e final.");return;}
  setLoading(true);setError("");setGenerated(false);
  try{const q=new URLSearchParams({inicio:start,fim:end});if(account)q.set("conta",account);
   const r=await fetch("/api/gestao-financeira/fluxo-caixa?"+q.toString(),{cache:"no-store"});const b=await r.json();if(!r.ok)throw new Error(b.error||"Não foi possível gerar o relatório.");
   setData(b);setGenerated(true);
  }catch(e){setError(e instanceof Error?e.message:"Erro ao gerar relatório.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const confirmedAll=(data?.movements||[]).filter(m=>m.status==="confirmada");
 const transferIds=useMemo(()=>{const ids=new Set<string>();const isTransfer=(m:Movement)=>/\\b(transf|transfer[eê]ncia|entre contas)\\b/i.test((m.finalidade||"")+" "+(m.descricao_bancaria||""));for(const x of confirmedAll){if(!isTransfer(x)||ids.has(x.id))continue;const y=confirmedAll.find(v=>v.id!==x.id&&!ids.has(v.id)&&v.conta_id!==x.conta_id&&v.tipo!==x.tipo&&Number(v.valor)===Number(x.valor)&&Math.abs(new Date(v.data_movimento+"T12:00:00").getTime()-new Date(x.data_movimento+"T12:00:00").getTime())<=86400000&&isTransfer(v));if(y){ids.add(x.id);ids.add(y.id);}}for(const a of data?.allocations||[]){if(a.natureza==="transferencia_real"){if(a.movimentacao_id)ids.add(a.movimentacao_id);if(a.movimentacao_destino_id)ids.add(a.movimentacao_destino_id);}}return ids;},[data]);
 const confirmed=confirmedAll.filter(m=>!transferIds.has(m.id));
 const income=confirmed.filter(m=>m.tipo==="receita").reduce((s,m)=>s+Number(m.valor),0);
 const expense=confirmed.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+Number(m.valor),0);
 const opening=Object.values(data?.openingBalances||{}).reduce((s,v)=>s+v,0),closing=opening+income-expense;
 const accountRows=(data?.accounts||[]).map(a=>{const rows=confirmedAll.filter(m=>m.conta_id===a.id);const inc=rows.filter(m=>m.tipo==="receita").reduce((s,m)=>s+Number(m.valor),0);const out=rows.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+Number(m.valor),0);return{id:a.id,name:a.nome,bank:a.banco,opening:data?.openingBalances[a.id]||0,income:inc,expense:out,closing:(data?.openingBalances[a.id]||0)+inc-out};});
 const projects=useMemo(()=>[...new Set((data?.movements||[]).map(m=>m.projeto_atividade?.trim()).filter((v):v is string=>!!v))].sort((a,b)=>a.localeCompare(b,"pt-BR")),[data]);
 const detailRows=(data?.movements||[]).filter(m=>(!project||m.projeto_atividade===project)&&(!department||m.departamento===department)&&(status==="todos"||m.status===status));
 const projectRows=useMemo(()=>{const map=new Map<string,{income:number;expense:number;count:number}>();for(const m of confirmed){const name=m.projeto_atividade?.trim()||"Não informado";const v=map.get(name)||{income:0,expense:0,count:0};v[m.tipo==="receita"?"income":"expense"]+=Number(m.valor);v.count++;map.set(name,v);}return [...map.entries()].sort((a,b)=>(b[1].income+b[1].expense)-(a[1].income+a[1].expense));},[data]);
 const categoryRows=useMemo(()=>{const map=new Map<string,{income:number;expense:number}>();for(const m of confirmed){const name=data?.categories.find(c=>c.id===m.categoria_id)?.nome||"Sem categoria";const v=map.get(name)||{income:0,expense:0};v[m.tipo==="receita"?"income":"expense"]+=Number(m.valor);map.set(name,v);}return [...map.entries()].sort((a,b)=>(b[1].income+b[1].expense)-(a[1].income+a[1].expense));},[data]);
 const departmentRows=useMemo(()=>{const map=new Map<string,{income:number;expense:number;count:number}>();for(const m of confirmed){const name=m.departamento?.trim()||"Não informado";const v=map.get(name)||{income:0,expense:0,count:0};v[m.tipo==="receita"?"income":"expense"]+=Number(m.valor);v.count++;map.set(name,v);}return [...map.entries()].sort((a,b)=>(b[1].income+b[1].expense)-(a[1].income+a[1].expense));},[data]);
 const monthlyRows=useMemo(()=>{const map=new Map<string,{income:number;expense:number}>();for(const m of confirmed){const month=m.data_movimento.slice(0,7);const v=map.get(month)||{income:0,expense:0};v[m.tipo==="receita"?"income":"expense"]+=Number(m.valor);map.set(month,v);}return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0]));},[data]);
 const departments=[...new Set((data?.movements||[]).map(m=>m.departamento?.trim()).filter((v):v is string=>!!v))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 const averageIncome=confirmed.filter(m=>m.tipo==="receita").length?income/confirmed.filter(m=>m.tipo==="receita").length:0;
 const margin=income?((income-expense)/income)*100:0;
 const health=income-expense>0?"Resultado operacional positivo":income-expense<0?"Atenção: resultado operacional negativo":"Resultado operacional equilibrado";
 const maxBar=Math.max(income,expense,1);
 return <section className="finance-panel cash-report-panel">
  <div className="finance-panel-heading"><div><span className="eyebrow">RELATÓRIOS FINANCEIROS</span><h2>Fluxo de caixa — relatório gerencial</h2></div><div className="cash-report-actions no-print"><button className="finance-refresh" onClick={()=>{if(data)void downloadCashFlowExcel(data,start,end);}} disabled={!generated||loading}>Baixar relatório Excel</button><button className="finance-confirm-button" onClick={()=>window.print()} disabled={!generated||loading}>Imprimir / salvar PDF</button></div></div>
  <p className="finance-help">Documento estruturado em Dashboard Executivo, Resumo por Projeto/Atividade e Base do Fluxo de Caixa. Os indicadores consideram apenas movimentações confirmadas; rascunhos e estornos permanecem identificados na base.</p>
  {error&&<div className="finance-alert error">{error}</div>}
  <div className="statement-upload-grid cash-report-filters no-print">
   <label className="statement-field">Data inicial<input type="date" value={start} onChange={e=>{setStart(e.target.value);setError("");}}/></label>
   <label className="statement-field">Data final<input type="date" value={end} onChange={e=>{setEnd(e.target.value);setError("");}}/></label>
   <label className="statement-field">Conta<select value={account} onChange={e=>setAccount(e.target.value)}><option value="">Todas as contas</option>{(data?.accounts||[]).map(a=><option key={a.id} value={a.id}>{a.nome} · {a.banco}</option>)}</select></label>
   <button className="finance-refresh" onClick={()=>void load()} disabled={loading}>{loading?"Gerando…":"Gerar relatório"}</button>
  </div>
  {loading&&!data?<div className="finance-empty">Preparando relatório…</div>:generated&&data&&<>
   <DocumentoTimbrado paisagem titulo="Relatório de Fluxo de Caixa" subtitulo={date(start)+" a "+date(end)} copiarDe="#cash-flow-print"/>
   <div className="cash-report-document" id="cash-flow-print">
    <section className="cash-report-page">
     <header className="cash-report-title"><span>FARMÁCIA JR. · VICE-PRESIDÊNCIA</span><h2>Dashboard Executivo</h2><p>Relatório de fluxo de caixa · {date(start)} a {date(end)} · {accountRows.length===1?accountRows[0].name:"Consolidado de todas as contas"}</p></header>
     <div className="cash-report-summary">
      <div><span>Total de receitas confirmadas</span><strong className="statement-credit">{money(income)}</strong></div><div><span>Total de despesas confirmadas</span><strong className="statement-debit">{money(expense)}</strong></div><div><span>Saldo operacional</span><strong>{money(income-expense)}</strong></div><div><span>Registros confirmados</span><strong>{confirmed.length}</strong></div><div><span>Ticket médio de receita</span><strong>{money(averageIncome)}</strong></div><div><span>Margem operacional</span><strong>{margin.toLocaleString("pt-BR",{maximumFractionDigits:1})}%</strong></div><div><span>Saldo inicial consolidado</span><strong>{money(opening)}</strong></div><div><span>Saldo final estimado</span><strong>{money(closing)}</strong></div>
     </div>
     <div className="cash-report-health"><strong>Análise automática:</strong> {health}. {transferIds.size?transferIds.size+" movimentações foram identificadas como transferências internas e excluídas das receitas e despesas consolidadas. ":""}{expense>income?"As despesas superaram as receitas no período; recomenda-se revisar os principais grupos de gastos.":income===0&&expense===0?"Não houve movimentações confirmadas suficientes para avaliar o resultado.":"Acompanhe a evolução das receitas e despesas e compare com o orçamento aprovado."}</div>
     <h3>Entradas x saídas</h3>
     <div className="cash-report-chart"><div className="cash-report-bar-row"><span>Receitas</span><div><i className="income" style={{width:`${income/maxBar*100}%`}}/></div><strong>{money(income)}</strong></div><div className="cash-report-bar-row"><span>Despesas</span><div><i className="expense" style={{width:`${expense/maxBar*100}%`}}/></div><strong>{money(expense)}</strong></div></div>
     <h3>Evolução mensal de receitas e despesas</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Competência</th><th>Receitas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>{monthlyRows.map(([month,v])=><tr key={month}><td>{month}</td><td className="statement-credit">{money(v.income)}</td><td className="statement-debit">{money(v.expense)}</td><td>{money(v.income-v.expense)}</td></tr>)}{!monthlyRows.length&&<tr><td colSpan={4}>Sem movimentações confirmadas no período.</td></tr>}</tbody></table></div>
     <h3>Resumo por conta bancária</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Conta</th><th>Saldo inicial</th><th>Entradas</th><th>Saídas</th><th>Saldo final</th></tr></thead><tbody>{accountRows.map(a=><tr key={a.id}><td><strong>{a.name}</strong><small>{a.bank}</small></td><td>{money(a.opening)}</td><td className="statement-credit">{money(a.income)}</td><td className="statement-debit">{money(a.expense)}</td><td><strong>{money(a.closing)}</strong></td></tr>)}</tbody></table></div>
     <p className="cash-report-note">O saldo final é calculado pelo saldo inicial cadastrado, ajustado pelas movimentações confirmadas anteriores ao período e pelas entradas/saídas confirmadas dentro do período.</p>
    </section>
    <section className="cash-report-page">
     <header className="cash-report-title"><span>FARMÁCIA JR. · VICE-PRESIDÊNCIA</span><h2>Resumo por Projeto / Atividade</h2><p>Período: {date(start)} a {date(end)}</p></header>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Projeto / atividade</th><th>Receitas</th><th>Despesas</th><th>Saldo líquido</th><th>Registros</th></tr></thead><tbody>{projectRows.map(([name,v])=><tr key={name}><td>{name}</td><td className="statement-credit">{money(v.income)}</td><td className="statement-debit">{money(v.expense)}</td><td>{money(v.income-v.expense)}</td><td>{v.count}</td></tr>)}{!projectRows.length&&<tr><td colSpan={5}>Nenhuma movimentação confirmada no período.</td></tr>}</tbody></table></div>
     <h3>Resumo por categoria</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Categoria</th><th>Receitas</th><th>Despesas</th><th>Saldo líquido</th></tr></thead><tbody>{categoryRows.map(([name,v])=><tr key={name}><td>{name}</td><td className="statement-credit">{money(v.income)}</td><td className="statement-debit">{money(v.expense)}</td><td>{money(v.income-v.expense)}</td></tr>)}{!categoryRows.length&&<tr><td colSpan={4}>Nenhuma movimentação confirmada no período.</td></tr>}</tbody></table></div>
     <h3>Resumo por diretoria</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Diretoria</th><th>Receitas</th><th>Despesas</th><th>Saldo líquido</th><th>Registros</th></tr></thead><tbody>{departmentRows.map(([name,v])=><tr key={name}><td>{name}</td><td className="statement-credit">{money(v.income)}</td><td className="statement-debit">{money(v.expense)}</td><td>{money(v.income-v.expense)}</td><td>{v.count}</td></tr>)}{!departmentRows.length&&<tr><td colSpan={5}>Nenhuma movimentação confirmada com diretoria no período.</td></tr>}</tbody></table></div>
     <h3>Observações / análise da Vice-Presidência</h3><div className="cash-report-observations"><p>________________________________________________________________________________________________</p><p>________________________________________________________________________________________________</p><p>________________________________________________________________________________________________</p></div>
    </section>

    <section className="cash-report-page">
     <header className="cash-report-title"><span>FARMÁCIA JR. · VICE-PRESIDÊNCIA</span><h2>Reservas, Fundos e Conciliação</h2><p>Período: {date(start)} a {date(end)}</p></header>
     <h3>Posição das reservas e fundos</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Fundo</th><th>Meta</th><th>Reserva obrigatória</th><th>Destinações e recomposições</th><th>Utilizações</th><th>Saldo reservado registrado</th></tr></thead><tbody>{(data.funds||[]).map(f=>{const rows=(data.allocations||[]).filter(a=>a.fundo_id===f.id&&a.data_destinacao<=end);const plus=rows.filter(a=>["destinacao_contabil","recomposicao"].includes(a.natureza)).reduce((s,a)=>s+Number(a.valor),0);const used=rows.filter(a=>a.natureza==="utilizacao").reduce((s,a)=>s+Number(a.valor),0);return <tr key={f.id}><td>{f.nome}</td><td>{f.meta_valor==null?"Não definida":money(Number(f.meta_valor))}</td><td>{f.obrigatoria?"Sim":"Não"}</td><td>{money(plus)}</td><td>{money(used)}</td><td><strong>{money(plus-used)}</strong></td></tr>;})}{!data.funds?.length&&<tr><td colSpan={6}>Não há fundos cadastrados.</td></tr>}</tbody></table></div>
     <h3>Orçamento previsto x realizado por categoria</h3>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Competência</th><th>Categoria</th><th>Previsto</th><th>Realizado</th><th>Desvio</th></tr></thead><tbody>{(data.budgets||[]).map(b=>{const actual=confirmed.filter(m=>m.tipo==="despesa"&&m.categoria_id===b.categoria_id&&m.data_movimento.slice(0,7)===b.competencia.slice(0,7)).reduce((s,m)=>s+Number(m.valor),0);return <tr key={b.id}><td>{b.competencia.slice(0,7)}</td><td>{data.categories.find(x=>x.id===b.categoria_id)?.nome||"Sem categoria"}</td><td>{money(Number(b.valor_previsto))}</td><td>{money(actual)}</td><td>{money(actual-Number(b.valor_previsto))}</td></tr>;})}{!data.budgets?.length&&<tr><td colSpan={5}>Não há orçamento cadastrado para o período selecionado.</td></tr>}</tbody></table></div>
     <h3>Situação da conciliação bancária</h3>
     <p>Linhas de extrato conciliadas: {(data.statementLines||[]).filter(x=>x.status==="vinculada").length} · Pendentes: {(data.statementLines||[]).filter(x=>x.status==="pendente").length} · Possíveis duplicidades: {(data.statementLines||[]).filter(x=>x.status==="duplicada").length}</p>
     <p>Vendas do aplicativo conciliadas: {(data.salesLinks||[]).filter(x=>x.status==="conciliado").length}</p>
     <p className="cash-report-note">Os valores dos fundos representam destinações registradas no sistema, não uma segunda soma do saldo bancário. Transferências internas sem identificação estruturada permanecem sujeitas à conferência.</p>
    </section>
    <section className="cash-report-page">
     <header className="cash-report-title"><span>FARMÁCIA JR. · VICE-PRESIDÊNCIA</span><h2>Base do Fluxo de Caixa</h2><p>Período: {date(start)} a {date(end)}</p></header>
     <div className="cash-report-inline-filters no-print">
      <label>Projeto / atividade<select value={project} onChange={e=>setProject(e.target.value)}><option value="">Todos</option>{projects.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
      <label>Diretoria<select value={department} onChange={e=>setDepartment(e.target.value)}><option value="">Todas</option>{departments.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
      <label>Situação do lançamento<select value={status} onChange={e=>setStatus(e.target.value)}><option value="todos">Todas</option><option value="confirmada">Confirmadas</option><option value="rascunho">Pendentes / previstos</option><option value="estornada">Estornadas</option></select></label>
     </div>
     <div className="statement-table-wrap cash-report-table"><table className="statement-table"><thead><tr><th>Data</th><th>Diretoria</th><th>Projeto / atividade</th><th>Tipo</th><th>Categoria</th><th>Descrição / finalidade</th><th>Valor líquido</th><th>Valor bruto</th><th>Taxas</th><th>Nota fiscal</th><th>Onvio</th><th>Conta bancária</th><th>Situação</th></tr></thead><tbody>{detailRows.map(m=><tr key={m.id}><td>{date(m.data_movimento)}</td><td>{m.departamento||"Não informado"}</td><td>{m.projeto_atividade||"Não informado"}</td><td>{m.tipo==="receita"?"Receita":"Despesa"}</td><td>{data.categories.find(c=>c.id===m.categoria_id)?.nome||"Sem categoria"}</td><td><strong>{m.finalidade||"Aguardando identificação"}</strong>{m.descricao_bancaria&&<small>{m.descricao_bancaria}</small>}</td><td className={m.tipo==="receita"?"statement-credit":"statement-debit"}>{money(Number(m.valor))}</td><td>{m.valor_bruto==null?"—":money(Number(m.valor_bruto))}</td><td>{m.valor_bruto==null?"—":money(Number(m.taxas||0))}</td><td>{m.nota_fiscal_status==="emitida"?"Emitida":m.nota_fiscal_status==="aguardando_emissao"?"Aguardando":"Não se aplica"}</td><td>{m.status_contabil==="enviado"?"Enviado":"Não enviado"}</td><td>{m.vp_contas_bancarias?.nome||data.accounts.find(a=>a.id===m.conta_id)?.nome||"—"}</td><td>{m.status==="confirmada"?"Confirmada":m.status==="estornada"?"Estornado":"Pendente / previsto"}{m.status_identificacao==="aguardando_identificacao"?" · Identificação pendente":""}</td></tr>)}{!detailRows.length&&<tr><td colSpan={13}>Nenhum registro para os filtros selecionados.</td></tr>}</tbody></table></div>
     <div className="cash-report-document-notes"><strong>Pendências de identificação</strong><p>{data.pending.length?data.pending.length+" movimentação(ões) confirmada(s) aguardam identificação.":"Não há movimentações aguardando identificação no período."}</p></div>
     <footer className="cash-report-footer">Documento gerado pelo sistema da Vice-Presidência da Farmácia Jr. · {new Date().toLocaleString("pt-BR")}</footer>
    </section>
   </div>
  </>}
 </section>;
}
