"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {useParams} from "next/navigation";
import "./event-report.module.css";
type EventData={id:string;nome:string;tipo:string;data_inicio:string|null;data_fim:string|null;local:string|null;coordenador:string|null;diretoria_setor:string|null;assessora_responsavel:string|null;assessora_suplente:string|null;assessora_responsavel_nome?:string|null;assessora_suplente_nome?:string|null;publico_estimado:number|null;orcamento_limite:number|null;receita_prevista:number|null;objetivos:string|null;status:string};
type Item={id:string;tipo:string;titulo:string;fornecedor:string|null;valor_previsto:number|null;valor_realizado:number|null;data_prevista:string|null;status:string;referencia_documento:string|null;observacoes:string|null};
type Sale={id:string;produto:string;quantidade:number;valor_unitario:number;total:number;data_venda:string|null};
type Snapshot={event:EventData;items:Item[];sales:Sale[];etapa:string;gerado_em:string};
type Version={id:string;versao:number;etapa:string;criado_em:string;snapshot:Snapshot};
const money=(v:number|null|undefined)=>Number(v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const date=(v:string|null|undefined)=>v?new Date(v.length===10?v+"T12:00:00":v).toLocaleDateString("pt-BR"):"Não informado";
const stages:Record<string,string>={planejamento:"Planejamento inicial",acompanhamento:"Acompanhamento",final:"Fechamento final"};
const categories:Record<string,string>={gasto_previsto:"Cronograma de gastos",contratacao:"Contratações e fornecedores",compra:"Compras",despesa:"Despesas",documento:"Documentos e comprovantes",pendencia:"Pendências"};
function BrandMark(){return <svg viewBox="0 0 72 72" aria-label="Símbolo Farmácia Jr." role="img"><path d="M11 48 48 13c2-2 5-1 6 1l7 10-10-3-7 8 15 16-12 18c-2 3-5 3-8 1L12 54c-3-2-4-4-1-6Z" fill="none" stroke="#168ee0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><path d="m39 31 15-8" stroke="#25b8ed" strokeWidth="4" strokeLinecap="round"/></svg>}
function downloadEditableDocument(eventData:EventData){
 const content=document.querySelector('.event-report-content');
 if(!content)return;
 const title=String(eventData.nome||'Evento').replace(/[^a-z0-9-_]+/gi,'_');
 const html='<!DOCTYPE html><html><head><meta charset="utf-8"><title>Relatório do evento</title><style>@page{size:A4;margin:2.5cm}body{font-family:Arial,sans-serif;font-size:12pt;line-height:1.5;color:#000}h1{font-size:18pt;text-align:center;margin:35pt 0}h2{font-size:14pt;margin:24pt 0 10pt}h3,h4{font-size:12pt;margin:18pt 0 8pt}p{text-align:justify;margin:8pt 0}table{width:100%;border-collapse:collapse;margin:12pt 0 18pt;font-size:10pt}th,td{border:1px solid #777;padding:6pt;text-align:left;vertical-align:top}th{background:#eee}.cover{height:700pt;display:flex;flex-direction:column;justify-content:space-between;text-align:center;page-break-after:always}.cover h1{margin:auto 0}.cover .dept{margin-top:30pt}.cover .date{margin-bottom:30pt}.signature-grid{margin-top:50pt}</style></head><body><section class="cover"><div class="dept">Departamento de Vice-Presidência<br>Farmácia Jr. Consultoria</div><h1>PLANEJAMENTO, ACOMPANHAMENTO E RESULTADOS DO EVENTO<br>'+eventData.nome+'</h1><div class="date">'+new Date().toLocaleDateString('pt-BR')+'</div></section>'+content.innerHTML+'</body></html>';
 const blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
 const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='Relatorio_'+title+'.doc';document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
}
export default function EventReportPage(){
 const params=useParams<{id:string}>(),id=params.id;
 const [data,setData]=useState<{event:EventData;items:Item[];sales:Sale[];versions:Version[]}|null>(null),[selected,setSelected]=useState("atual"),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const load=useCallback(async()=>{setLoading(true);try{const r=await fetch("/api/eventos/documentos?evento_id="+encodeURIComponent(id),{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível carregar o relatório.");setData(d);}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar.");}finally{setLoading(false);}},[id]);
 useEffect(()=>{void load();},[load]);
 const current=useMemo(()=>{if(!data)return null;if(selected==="atual")return {event:data.event,items:data.items,sales:data.sales,etapa:"atual",gerado_em:new Date().toISOString()} as Snapshot;return data.versions.find(v=>String(v.versao)===selected)?.snapshot||null;},[data,selected]);
 const planned=current?.items.reduce((s,i)=>s+Number(i.valor_previsto||0),0)||0,actual=current?.items.reduce((s,i)=>s+Number(i.valor_realizado||0),0)||0,revenue=current?.sales.reduce((s,v)=>s+Number(v.total||0),0)||0,expenses=current?.items.filter(i=>["despesa","compra","contratacao"].includes(i.tipo)).reduce((s,i)=>s+Number(i.valor_realizado||0),0)||0;
 async function createVersion(etapa:string){setSaving(true);setError("");try{const r=await fetch("/api/eventos/documentos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({evento_id:id,etapa})}),d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar a versão.");await load();setSelected(String(d.document.versao));}catch(e){setError(e instanceof Error?e.message:"Falha ao salvar versão.");}finally{setSaving(false);}}
 if(loading)return <main className="event-report-loading">Preparando documento...</main>;
 if(!data||!current)return <main className="event-report-loading">{error||"Relatório não encontrado."}</main>;
 const e=current.event;
 return <main className="event-report-shell">
  <div className="event-report-toolbar"><a href="/eventos">← Voltar ao Planejamento de Eventos</a><div className="event-report-actions"><label>Versão <select value={selected} onChange={ev=>setSelected(ev.target.value)}><option value="atual">Dados atuais (não salvos)</option>{data.versions.map(v=><option key={v.id} value={String(v.versao)}>v{v.versao} · {stages[v.etapa]||v.etapa} · {date(v.criado_em)}</option>)}</select></label><button onClick={()=>void createVersion("planejamento")} disabled={saving}>Salvar planejamento</button><button onClick={()=>void createVersion("acompanhamento")} disabled={saving}>Salvar acompanhamento</button><button onClick={()=>void createVersion("final")} disabled={saving}>Salvar fechamento</button><button onClick={()=>downloadEditableDocument(e)}>Baixar documento editável (.doc)</button><button className="event-report-print" onClick={()=>window.print()}>Exportar / imprimir PDF</button></div></div>
  {error&&<p className="event-report-error">{error}</p>}
  <article className="event-report-document">
   <header className="event-report-cover">
    <div className="event-report-cover-dept">Departamento de Vice-Presidência</div>
    <div className="event-report-cover-brand"><BrandMark/><div><strong>Farmácia Jr. Consultoria</strong><span>Formulando soluções</span></div></div>
    <div className="event-report-cover-title"><span>RELATÓRIO INSTITUCIONAL</span><h1>Planejamento, Acompanhamento<br/>e Resultados do Evento</h1><h2>{e.nome}</h2></div>
    <div className="event-report-cover-date">{date(current.gerado_em)}</div>
    <svg className="event-report-wave" viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden="true">{Array.from({length:9},(_,i)=><path key={i} d={`M ${-100+i*20} 400 C ${120+i*14} 260 ${250+i*15} 360 ${400+i*13} 190 S ${650+i*12} 50 820 -30`} fill="none" stroke="#aeb5bb" strokeWidth="1.2" opacity=".7"/>)}</svg>
   </header>
   <div className="event-report-running-head"><span>Departamento de Vice-Presidência<br/><b>Farmácia Jr. Consultoria</b></span><span className="event-report-wordmark">Farmácia<span>Jr.</span><small>consultoria</small></span></div>
   <div className="event-report-running-foot"><span>Farmácia Jr. Consultoria — Formulando soluções</span><span>farmaciajr.com · (31) 97211-0517</span></div>
   <section className="event-report-content">
    <h2>1. Identificação do evento</h2><p>Este documento consolida as informações de planejamento, execução e resultados do evento, com base nos registros mantidos pela Vice-Presidência.</p>
    <div className="event-report-highlight"><span>Etapa do documento</span><strong>{stages[current.etapa]||"Dados atuais"}</strong><small>Emitido em {date(current.gerado_em)}</small></div>
    <table className="event-report-identification"><tbody><tr><th>Evento</th><td>{e.nome}</td><th>Tipo</th><td>{e.tipo}</td></tr><tr><th>Data</th><td>{date(e.data_inicio)}{e.data_fim?" a "+date(e.data_fim):""}</td><th>Local</th><td>{e.local||"Não informado"}</td></tr><tr><th>Coordenador(a)</th><td>{e.coordenador||"Não informado"}</td><th>Setor responsável</th><td>{e.diretoria_setor||"Não informado"}</td></tr><tr><th>Público estimado</th><td>{e.publico_estimado??"Não informado"}</td><th>Status</th><td>{e.status}</td></tr><tr><th>Orçamento limite</th><td>{money(e.orcamento_limite)}</td><th>Receita prevista</th><td>{money(e.receita_prevista)}</td></tr></tbody></table>
    <h3>Responsáveis pelo acompanhamento da VP</h3><table><tbody><tr><th>Assessora responsável</th><td>{e.assessora_responsavel_nome||"Não informada"}</td></tr><tr><th>Assessora suplente</th><td>{e.assessora_suplente_nome||"Não informada"}</td></tr></tbody></table>
    <h3>Objetivos e metas</h3><p className="event-report-prose">{e.objetivos||"Não foram registrados objetivos e metas."}</p>
    <h2>2. Planejamento e acompanhamento financeiro</h2>
    <div className="event-report-metrics"><div><small>Limite de orçamento</small><b>{money(e.orcamento_limite)}</b></div><div><small>Valores previstos registrados</small><b>{money(planned)}</b></div><div><small>Valores realizados registrados</small><b>{money(actual)}</b></div><div><small>Receita de vendas registrada</small><b>{money(revenue)}</b></div></div>
    <h3>Registros de execução</h3>
    {Object.entries(categories).map(([key,label])=>{const rows=current.items.filter(i=>i.tipo===key);return rows.length?<div className="event-report-group" key={key}><h4>{label}</h4><table><thead><tr><th>Descrição</th><th>Fornecedor</th><th>Previsto</th><th>Realizado</th><th>Situação</th></tr></thead><tbody>{rows.map(i=><tr key={i.id}><td>{i.titulo}{i.observacoes?<small>{i.observacoes}</small>:null}</td><td>{i.fornecedor||"—"}</td><td>{money(i.valor_previsto)}</td><td>{money(i.valor_realizado)}</td><td>{i.status}</td></tr>)}</tbody></table></div>:null})}
    {!current.items.length&&<p>Nenhum registro de execução cadastrado até esta emissão.</p>}
    <h2>3. Produtos e vendas</h2>{current.sales.length?<table><thead><tr><th>Produto</th><th>Quantidade</th><th>Valor unitário</th><th>Total</th><th>Data</th></tr></thead><tbody>{current.sales.map(v=><tr key={v.id}><td>{v.produto}</td><td>{v.quantidade}</td><td>{money(v.valor_unitario)}</td><td>{money(v.total)}</td><td>{date(v.data_venda)}</td></tr>)}</tbody><tfoot><tr><th colSpan={3}>Total registrado em vendas</th><th>{money(revenue)}</th><th/></tr></tfoot></table>:<p>Nenhuma venda foi registrada até esta emissão.</p>}
    <h2>4. Resultado financeiro preliminar</h2><div className="event-report-metrics"><div><small>Receita de vendas</small><b>{money(revenue)}</b></div><div><small>Despesas realizadas (compras, contratações e despesas)</small><b>{money(expenses)}</b></div><div><small>Saldo preliminar de vendas menos despesas</small><b>{money(revenue-expenses)}</b></div></div>
    <p className="event-report-note">O resultado apresentado é preliminar e considera apenas vendas e despesas registradas neste módulo. Não representa lançamento ou conciliação automática na Gestão Financeira.</p>
    <h2>5. Observações e pendências</h2>{current.items.filter(i=>i.tipo==="pendencia"&&i.status!=="concluido"&&i.status!=="cancelado").length?<ul>{current.items.filter(i=>i.tipo==="pendencia"&&i.status!=="concluido"&&i.status!=="cancelado").map(i=><li key={i.id}>{i.titulo} — {i.status}</li>)}</ul>:<p>Não há pendências abertas registradas.</p>}
    <h2>6. Considerações finais</h2><p>Este relatório reflete os dados registrados no sistema até a data de sua emissão. A versão final deve ser revisada pela Vice-Presidência e pela coordenação do evento antes de sua utilização como documento institucional definitivo.</p>
    <div className="event-report-signature-grid"><div><span/>{e.coordenador||"Coordenador(a) do evento"}</div><div><span/>Assessora responsável pelo acompanhamento da VP</div><div><span/>Vice-Presidência</div></div>
   </section>
  </article>
 </main>;
}
