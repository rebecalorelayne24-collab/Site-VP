"use client";
import { useEffect, useMemo, useState } from "react";
import { AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, PageNumber, Paragraph, Packer, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { downloadBrandedDocx } from "@/lib/documents/branded-docx";
type Quote={id:string;nome_lead:string;email_lead:string|null;modalidade:string;nome_servico:string;quantidade:number;valor_bruto:number;percentual_desconto:number;valor_final:number;prazo_execucao:number|null;unidade_prazo:string;condicao_pagamento:string|null;status:string;data_precificacao:string;contrato_id:string|null;link_documento:string|null};
const prices:Record<string,number>={"Rotulagem Nutricional":130,"Tabela Nutricional":90,"Revisão Bibliográfica":1100,"Formulação Cosmética":250};
const discounts=[["Microempreendedor com CNPJ",2.5],["Empresa nova no mercado",2.5],["Cliente antigo da EJ",5],["Primeira compra / Novo cliente",1.25],["Liderança feminina / Mulheres",1.75],["Combo / Mais de um serviço",5],["Quantidade progressiva de produtos",5],["Lead por indicação de cliente",5],["Ex-aluno ou familiar UFMG",2.5]] as const;
const money=(v:number)=>Number(v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const date=(v:string)=>v?new Date(v+"T12:00:00").toLocaleDateString("pt-BR"):"—";
function addBusinessDays(start:Date,days:number){const d=new Date(start);let n=0;while(n<days){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)n++;}return d;}
function parcelamento(service:string,total:number){if(service==="Revisão Bibliográfica")return "Consulte o diretor";let n=1;if(["Rotulagem Nutricional","Rotulagem de cosméticos","Tabela Nutricional"].includes(service)){if(total<200)n=1;else if(total<600)n=2;else if(total<800)n=3;else if(total<=1000)n=4;else return service==="Tabela Nutricional"?"Parcelamento especial (Presidência/Diretoria)":"Consulte o diretor";}return n===1?"À vista ("+money(total)+")":"À vista ("+money(total)+") ou "+n+"x de "+money(total/n);}
const labels:Record<string,string>={rascunho:"Rascunho",em_analise:"Em análise",enviada:"Enviada",aceita:"Aceita",recusada:"Recusada",expirada:"Expirada",convertida:"Convertida em contrato"};
export default function PricingManagement(){
 const [quotes,setQuotes]=useState<Quote[]>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [tab,setTab]=useState("calculadora"),[lead,setLead]=useState(""),[email,setEmail]=useState(""),[mode,setMode]=useState("autoral"),[service,setService]=useState("Rotulagem Nutricional"),[qty,setQty]=useState("1"),[criteria,setCriteria]=useState<string[]>([]);
 const [lab,setLab]=useState(""),[labDays,setLabDays]=useState("7"),[labName,setLabName]=useState("Análise Microbiológica de Água"),[collection,setCollection]=useState(false),[collectionValue,setCollectionValue]=useState("0"),[parameters,setParameters]=useState("Presença/Ausência de bactérias do grupo Coliformes Totais e Termotolerantes (E. coli)."),[method,setMethod]=useState("Contagem de bactérias heterotróficas conforme padrões laboratoriais.");
 const [serviceDescription,setServiceDescription]=useState(""),[serviceScope,setServiceScope]=useState(""),[serviceDeliverables,setServiceDeliverables]=useState(""),[companyCommitments,setCompanyCommitments]=useState(""),[clientResponsibilities,setClientResponsibilities]=useState(""),[serviceExclusions,setServiceExclusions]=useState("");
 const [quoteStatus,setQuoteStatus]=useState("rascunho"),[filter,setFilter]=useState("todos"),[uploading,setUploading]=useState(false),[uploadedFile,setUploadedFile]=useState(""),[generatingBrief,setGeneratingBrief]=useState(false);
 const quantity=Math.max(1,Number(qty)||1),base=prices[service]||0,authorGross=base*quantity,discountPct=Math.min(15,discounts.reduce((s,[n,v])=>s+(criteria.includes(n)?v:0),0)),authorFinal=authorGross*(1-discountPct/100);
 const labCost=Math.max(0,Number(lab)||0),collectionCost=collection?Math.max(0,Number(collectionValue)||0):0,labGross=(labCost+110)*1.18;
 const gross=mode==="autoral"?authorGross:labGross,final=mode==="autoral"?authorFinal:labGross,pct=mode==="autoral"?discountPct:0;
 const days=mode==="autoral"?(service==="Rotulagem Nutricional"?(quantity<=1?10:quantity*6):service==="Tabela Nutricional"?(quantity<=1?7:quantity*4):service==="Revisão Bibliográfica"?quantity*60:quantity*5):Math.round(Math.max(1,Number(labDays)||7)+20);
 const due=mode==="autoral"?addBusinessDays(new Date(),days):new Date(Date.now()+days*86400000);
 const pay=parcelamento(mode==="autoral"?service:"Tabela Nutricional",final);
 const filtered=useMemo(()=>quotes.filter(q=>filter==="todos"||q.status===filter),[quotes,filter]);
 async function load(){setLoading(true);try{const r=await fetch("/api/precificacoes",{cache:"no-store"}),d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao carregar.");setQuotes(d.precificacoes||[]);}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function save(){if(!lead.trim()){setError("Informe o nome do lead.");return;}if(mode==="terceirizado"&&!labName.trim()){setError("Informe o serviço laboratorial.");return;}setSaving(true);setError("");setNotice("");try{const payload={nome_lead:lead,email_lead:email,modalidade:mode,nome_servico:mode==="autoral"?service:labName,quantidade:mode==="autoral"?quantity:1,valor_base:mode==="autoral"?base:null,valor_bruto:gross,percentual_desconto:pct,valor_final:final,prazo_execucao:days,unidade_prazo:mode==="autoral"?"dias_uteis":"dias_corridos",condicao_pagamento:pay,criterios_desconto:mode==="autoral"?criteria:[],parametros:mode==="terceirizado"?parameters:"",metodologia:mode==="terceirizado"?method:"",valor_laboratorio:mode==="terceirizado"?labCost:null,valor_coleta:collectionCost,margem_fixa:mode==="terceirizado"?110:null,percentual_taxas:mode==="terceirizado"?18:null,status:quoteStatus,validade_ate:addBusinessDays(new Date(),15).toISOString().slice(0,10)};
 const r=await fetch("/api/precificacoes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao salvar.");await load();setNotice("Precificação registrada no histórico.");setTab("historico");}catch(e){setError(e instanceof Error?e.message:"Falha ao salvar.");}finally{setSaving(false);}}
 async function readLabQuote(file:File){if(file.type!=="application/pdf"){setError("Envie um arquivo PDF.");return;}if(file.size>12*1024*1024){setError("O PDF deve ter até 12 MB.");return;}setUploading(true);setError("");setNotice("");try{const form=new FormData();form.append("file",file);const r=await fetch("/api/precificacoes/extrair-orcamento",{method:"POST",body:form}),d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível ler o orçamento.");setLab(String(d.valor_total));if(typeof d.nome_servico==="string"&&d.nome_servico.trim())setLabName(d.nome_servico.trim());if(typeof d.parametros_analisados==="string"&&d.parametros_analisados.trim())setParameters(d.parametros_analisados.trim());if(typeof d.metodologia==="string"&&d.metodologia.trim())setMethod(d.metodologia.trim());setUploadedFile(file.name);setNotice("Orçamento analisado. Valor, serviço, parâmetros e metodologia identificados foram preenchidos quando constavam no PDF. Confira todos os campos antes de salvar.");}catch(e){setError(e instanceof Error?e.message:"Falha ao analisar o PDF.");}finally{setUploading(false);}}
 async function updateStatus(q:Quote,status:string){setError("");try{const r=await fetch("/api/precificacoes",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:q.id,action:"status",status})}),d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao atualizar.");await load();setNotice("Status atualizado.");}catch(e){setError(e instanceof Error?e.message:"Falha ao atualizar.");}}
 async function convert(q:Quote){setError("");try{const r=await fetch("/api/precificacoes",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:q.id,action:"converter"})}),d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao converter.");await load();setNotice("Proposta convertida em contrato. O cadastro foi vinculado sem duplicar a precificação.");}catch(e){setError(e instanceof Error?e.message:"Falha ao converter.");}}
 async function exportProposal(){
  setError("");
  try {
   const validity=date(addBusinessDays(new Date(),15).toISOString().slice(0,10));
   const contentWidth=9026;
   const widths=[2600,1900,2300,2226];
   const border={style:BorderStyle.SINGLE,size:5,color:"7A7A7A"};
   const textRun=(text:string,opts:{bold?:boolean;color?:string;size?:number}={})=>new TextRun({text,font:"Arial",size:opts.size??20,bold:opts.bold,color:opts.color??"202020"});
   const paragraph=(text:string,opts:{bold?:boolean;color?:string;size?:number;align?:typeof AlignmentType[keyof typeof AlignmentType];before?:number;after?:number;underline?:boolean}={})=>new Paragraph({
    alignment:opts.align??AlignmentType.LEFT,
    spacing:{before:opts.before??0,after:opts.after??120,line:300},
    children:[new TextRun({text,font:"Arial",size:opts.size??22,bold:opts.bold,color:opts.color??"202020",underline:opts.underline?{}:undefined})]
   });
   const cell=(value:string,index:number,header=false)=>new TableCell({
    width:{size:widths[index],type:WidthType.DXA},
    margins:{top:130,bottom:130,left:100,right:100},
    shading:header?{type:ShadingType.CLEAR,fill:"17657D"}:undefined,
    borders:{top:border,bottom:border,left:border,right:border},
    children:[new Paragraph({
     alignment:AlignmentType.CENTER,
     spacing:{before:0,after:0,line:260},
     children:[textRun(value,{bold:header||index===0,color:header?"FFFFFF":index===0?"C62828":"202020",size:header?19:20})]
    })]
   });
   const optionTable=(unit:string,qty:string,total:string)=>new Table({
    width:{size:contentWidth,type:WidthType.DXA},
    columnWidths:widths,
    rows:[
     new TableRow({cantSplit:true,children:["Serviços","Valor unitário","Quantidade proposta","Total"].map((v,i)=>cell(v,i,true))}),
     new TableRow({cantSplit:true,children:[serviceName,unit,qty,total].map((v,i)=>cell(v,i,false))})
    ]
   });
   const heading=(label:string)=>paragraph(label,{bold:true,color:"C62828",size:23,before:220,after:130,underline:true});
   const labelValue=(label:string,value:string)=>new Paragraph({
    spacing:{before:140,after:170,line:320},
    children:[textRun(label,{bold:true,size:21}),textRun(value,{size:21})]
   });
   const serviceName=mode==="autoral"?service:labName;
   const children:(Paragraph|Table)[]=[
    new Paragraph({alignment:AlignmentType.RIGHT,spacing:{after:160},children:[textRun("Validade da proposta: "+validity,{bold:true,size:18,color:"555555"})]}),
    new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:80,after:260},children:[textRun("Precificação – "+lead,{bold:true,size:30})]}),
    heading("SERVIÇO 1"),
    paragraph("1° opção – Precificação cheia",{bold:true,size:23,after:140}),
    optionTable(mode==="autoral"?money(base):money(labGross),String(mode==="autoral"?quantity:1),money(mode==="autoral"?authorGross:labGross)),
    labelValue("Prazo de execução: ",days+(mode==="autoral"?" dias úteis":" dias corridos")),
    labelValue("Formas de pagamento: ",pay)
   ];
   if(mode==="autoral"&&pct>0){
    children.push(
     paragraph("2° opção – desconto de acordo com os critérios comerciais aplicados",{bold:true,size:23,before:220,after:140}),
     optionTable(money(authorFinal/quantity),String(quantity),money(authorFinal)),
     labelValue("Prazo de execução: ",days+" dias úteis"),
     labelValue("Formas de pagamento: ",parcelamento(service,authorFinal)),
     paragraph("Critérios de desconto: "+(criteria.join("; ")||"Não informado"),{size:19,color:"555555",after:160})
    );
   }
   if(mode==="terceirizado"){
    children.push(
     paragraph("Parâmetros analisados:",{bold:true,size:22,before:260,after:100}),
     paragraph(parameters.trim()||"Não informado.",{size:20,after:220}),
     paragraph("Metodologia:",{bold:true,size:22,before:220,after:100}),
     paragraph(method.trim()||"Não informada.",{size:20,after:220}),
     new Paragraph({spacing:{before:220,after:180,line:320},children:[
      textRun("Valor da coleta: ",{bold:true,size:21}),
      textRun(collection?"Oferecida pela Farmácia Jr. — "+money(collectionCost):"Não é oferecido o serviço de coleta, ficando a critério do cliente a disponibilização da amostra.",{size:21,color:collection?"202020":"C62828"})
     ]})
    );
   }
   children.push(
    paragraph("Condições gerais",{bold:true,size:22,before:260,after:100}),
    paragraph("Esta proposta é válida até "+validity+". A execução será iniciada após o aceite formal e o alinhamento das condições de pagamento e das informações necessárias à realização do serviço.",{size:19,after:260}),
    paragraph("Farmácia Jr. Consultoria",{bold:true,size:22,align:AlignmentType.CENTER,after:60}),
    paragraph("Departamento de Vice-Presidência",{size:19,align:AlignmentType.CENTER,after:0})
   );
   const header=new Header({children:[new Paragraph({
    alignment:AlignmentType.RIGHT,
    border:{bottom:{style:BorderStyle.SINGLE,size:6,color:"C85C91",space:6}},
    spacing:{after:80},
    children:[textRun("FARMÁCIA JR. CONSULTORIA  |  VICE-PRESIDÊNCIA",{bold:true,size:17,color:"555555"})]
   })]});
   const footer=new Footer({children:[new Paragraph({
    alignment:AlignmentType.CENTER,
    border:{top:{style:BorderStyle.SINGLE,size:4,color:"D9A8BF",space:5}},
    spacing:{before:70},
    children:[textRun("farmaciajr.com  |  (31) 97211-0517  •  Página ",{size:15,color:"666666"}),new TextRun({children:[PageNumber.CURRENT],font:"Arial",size:15,color:"666666"})]
   })]});
   const doc=new Document({
    creator:"Farmácia Jr. Consultoria",
    title:"Proposta comercial – "+lead,
    description:"Proposta comercial emitida pela Vice-Presidência.",
    styles:{default:{document:{run:{font:"Arial",size:22,color:"202020"},paragraph:{spacing:{line:300,after:120}}}}},
    sections:[{
     properties:{page:{size:{width:11906,height:16838},margin:{top:1250,bottom:1250,left:1440,right:1440}}},
     headers:{default:header},footers:{default:footer},children
    }]
   });
   const blob=await Packer.toBlob(doc);
   const url=URL.createObjectURL(blob);
   const link=document.createElement("a");
   link.href=url;
   link.download="Proposta comercial - "+lead.replace(/[\\/:*?"<>|]/g,"-")+".docx";
   document.body.appendChild(link);link.click();link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch(e) {
   setError(e instanceof Error?e.message:"Não foi possível gerar a proposta comercial.");
  }
 }
 async function generateServiceBrief(){
  setGeneratingBrief(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/precificacoes/gerar-descritivo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    modalidade:mode,servico:mode==="autoral"?service:labName,quantidade:mode==="autoral"?quantity:1,
    prazo:days,unidade_prazo:mode==="autoral"?"dias úteis":"dias corridos",cliente:lead,
    parametros:mode==="terceirizado"?parameters:"",metodologia:mode==="terceirizado"?method:"",
    coleta:mode==="terceirizado"&&collection,contexto:{
     sobre:serviceDescription,escopo:serviceScope,entregaveis:serviceDeliverables,
     compromissos:companyCommitments,responsabilidades:clientResponsibilities,limitacoes:serviceExclusions
    }
   })}),d=await r.json();
   if(!r.ok)throw Error(d.error||"Não foi possível gerar o descritivo.");
   setServiceDescription(d.sobre||"");setServiceScope(d.escopo||"");setServiceDeliverables(d.entregaveis||"");
   setCompanyCommitments(d.compromissos||"");setClientResponsibilities(d.responsabilidades||"");setServiceExclusions(d.limitacoes||"");
   setNotice("Descritivo técnico gerado pela IA. Revise e ajuste todas as seções antes de emitir o documento.");
  }catch(e){setError(e instanceof Error?e.message:"Falha ao gerar o descritivo técnico.");}
  finally{setGeneratingBrief(false);}
 }
 async function exportServiceBrief(){
  setError("");setNotice("");setGeneratingBrief(true);
  try{
   const required=[serviceDescription,serviceScope,serviceDeliverables,companyCommitments,clientResponsibilities,serviceExclusions];
   if(required.some(value=>!value.trim()))throw new Error("Complete os seis campos do descritivo técnico antes de gerar o documento para o cliente.");
   if(!lead.trim())throw new Error("Informe o nome do cliente antes de gerar o documento.");
   const section=(title:string,value:string)=>[new Paragraph({text:title,heading:HeadingLevel.HEADING_2,spacing:{before:260,after:100}}),new Paragraph({text:value,spacing:{after:160}})];
   const children:Paragraph[]=[
    new Paragraph({text:"Apresentação do serviço",heading:HeadingLevel.TITLE,alignment:AlignmentType.CENTER,spacing:{after:180}}),
    new Paragraph({text:lead,alignment:AlignmentType.CENTER,spacing:{after:260}}),
    ...section("1. Sobre o serviço",serviceDescription),...section("2. Escopo de execução",serviceScope),
    ...section("3. Entregáveis",serviceDeliverables),...section("4. Compromissos da Farmácia Jr.",companyCommitments),
    ...section("5. Responsabilidades do cliente",clientResponsibilities),...section("6. Limitações e itens não incluídos",serviceExclusions),
    ...section("7. Prazo e condições","Prazo estimado: "+days+(mode==="autoral"?" dias úteis":" dias corridos")+". Condição de pagamento: "+pay+". Os detalhes comerciais e financeiros são apresentados separadamente na proposta comercial.")
   ];
   if(mode==="terceirizado")children.splice(3,0,new Paragraph({text:"Parâmetros e metodologia",heading:HeadingLevel.HEADING_2,spacing:{before:260,after:100}}),new Paragraph({text:"Parâmetros: "+parameters+"\nMetodologia: "+method,spacing:{after:160}}));
   await downloadBrandedDocx({title:"Apresentação do serviço",subtitle:(mode==="autoral"?service:labName)+" · "+lead,filename:"Apresentacao do servico - "+lead.replace(/[\\/:*?"<>|]/g,"-")+".docx",children});
   setNotice("Documento do cliente gerado. Se o download não aparecer, verifique se o navegador bloqueou downloads.");
  }catch(e){
   console.error("Falha ao exportar descritivo do cliente:",e);
   setError(e instanceof Error?e.message:"Não foi possível gerar o documento para o cliente.");
  }finally{setGeneratingBrief(false);}
 }
 return <main className="shell"><aside className="sidebar"><a className="brand" href="/"><div className="brand-mark">🦩</div><div><strong>Farmácia Jr.</strong><span>VICE-PRESIDÊNCIA</span></div></a><div className="side-label">VISÃO GERAL</div><a className="nav-item" href="/">⌂ Página inicial</a><div className="side-label">COMERCIAL</div><a className="nav-item active" href="/precificacao">▤ Precificação</a><a className="nav-item" href="/contratos">▣ Gestão de Contratos</a><div className="sidebar-bottom"><div className="mini-flamingo">🦩</div><p>Propostas comerciais e cálculos oficiais da VP.</p><span>GESTÃO 2027</span></div></aside><section className="workspace"><header className="topbar"><div className="crumb"><a href="/">Vice-Presidência</a> / Comercial / Precificação</div><a className="finance-back" href="/">Voltar ao início</a></header><div className="content"><div className="finance-module-intro"><span className="eyebrow">MÓDULO COMERCIAL · USO INTERNO DA VP</span><h1>Precificação Comercial</h1><p>Calcule propostas autorais e terceirizadas, aplique critérios comerciais e mantenha o histórico de cada lead.</p><p className="pricing-hint"><b>Prazo interno para preparar a precificação:</b> até 2 dias úteis para serviços autorais e até 5 dias úteis para serviços laboratoriais. Esse prazo é diferente do prazo de execução informado na proposta.</p></div>{error&&<div className="error-banner" role="alert">{error}</div>}{notice&&<div className="success-banner" role="status">{notice}</div>}<div className="contract-tabs"><button className={tab==="calculadora"?"active":""} onClick={()=>setTab("calculadora")}>Calculadora</button><button className={tab==="historico"?"active":""} onClick={()=>setTab("historico")}>Histórico de propostas ({quotes.length})</button></div>
 {tab==="calculadora"?<><section className="panel pricing-panel"><div className="panel-heading"><div><span className="eyebrow">NOVA PROPOSTA</span><h2>Dados do lead</h2></div></div><div className="pricing-grid pricing-lead-fields"><label>Nome do lead / empresa<input value={lead} onChange={e=>setLead(e.target.value)} placeholder="Ex.: Mika Doces Artesanais"/></label><label>E-mail do lead<input value={email} onChange={e=>setEmail(e.target.value)} placeholder="contato@empresa.com"/></label><label>Modalidade<select value={mode} onChange={e=>setMode(e.target.value)}><option value="autoral">Serviço Autoral (Farmácia Jr.)</option><option value="terceirizado">Serviço Terceirizado (Laboratório)</option></select></label><label>Status inicial<select value={quoteStatus} onChange={e=>setQuoteStatus(e.target.value)}><option value="rascunho">Rascunho</option><option value="em_analise">Em análise</option><option value="enviada">Enviada</option></select></label></div>
 {mode==="autoral"?<><h3>Serviço autoral</h3><div className="pricing-grid pricing-authoral-fields"><label>Serviço<select value={service} onChange={e=>setService(e.target.value)}>{Object.entries(prices).map(([k,v])=><option key={k} value={k}>{k} — {money(v)}</option>)}</select></label><label>Quantidade<input type="number" min="1" value={qty} onChange={e=>setQty(e.target.value)}/></label></div><p className="pricing-hint">Prazo de execução calculado: <b>{days} dias úteis</b>. Entrega estimada: <b>{date(due.toISOString().slice(0,10))}</b>.</p><h3>Critérios de desconto (limite máximo de 15%)</h3><div className="discount-grid">{discounts.map(([name,value])=><label key={name} className="discount-option"><input type="checkbox" checked={criteria.includes(name)} onChange={e=>setCriteria(old=>e.target.checked?[...old,name]:old.filter(x=>x!==name))}/><span>{name} ({String(value).replace(".",",")}%)</span></label>)}</div><p className="pricing-hint">Soma dos critérios: {discounts.reduce((s,[n,v])=>s+(criteria.includes(n)?v:0),0).toLocaleString("pt-BR")}% · Desconto aplicado: <b>{pct.toLocaleString("pt-BR")}%</b></p></>:<><h3>Serviço terceirizado</h3><div className="panel-heading"><div><b>Upload do orçamento do laboratório</b><p className="subtle">Envie o PDF para a IA identificar o valor total. A leitura é uma sugestão e deve ser conferida pela assessora.</p></div></div><div className="pricing-grid pricing-lab-fields"><label>Arquivo PDF do orçamento<input type="file" accept="application/pdf,.pdf" disabled={uploading} onChange={e=>{const f=e.target.files?.[0];if(f)void readLabQuote(f);e.currentTarget.value="";}}/>{uploadedFile&&<small>Arquivo analisado: {uploadedFile}</small>}</label></div><div className="pricing-grid"><label>Serviço laboratorial<input value={labName} onChange={e=>setLabName(e.target.value)}/></label><label>Orçamento do laboratório (R$)<input type="number" min="0" step="0.01" value={lab} onChange={e=>setLab(e.target.value)}/></label><label>Prazo original do laboratório (dias corridos)<input type="number" min="1" value={labDays} onChange={e=>setLabDays(e.target.value)}/></label><label className="discount-option"><input type="checkbox" checked={collection} onChange={e=>setCollection(e.target.checked)}/> Coleta oferecida pela Farmácia Jr.</label>{collection&&<label>Valor da coleta (R$)<input type="number" min="0" step="0.01" value={collectionValue} onChange={e=>setCollectionValue(e.target.value)}/></label>}</div><div className="pricing-grid pricing-lab-details"><label>Parâmetros analisados<textarea value={parameters} onChange={e=>setParameters(e.target.value)}/></label><label>Metodologia aplicada<textarea value={method} onChange={e=>setMethod(e.target.value)}/></label></div><p className="pricing-hint">Cálculo: (orçamento do laboratório + R$ 110,00 de margem fixa) × 1,18. A coleta é informada separadamente e não compõe esse cálculo. Prazo inclui 20 dias corridos de segurança. Estimativa: <b>{days} dias corridos</b>.</p></>}
 <section className="panel pricing-panel pricing-documents-panel"><div className="panel-heading"><div><span className="eyebrow">DOCUMENTO PARA O CLIENTE</span><h3>Descritivo técnico do serviço</h3><p className="subtle">A IA pode preparar uma primeira versão com base no serviço e nos dados informados. Revise o conteúdo técnico antes de apresentar ao cliente. Este documento não apresenta os cálculos internos da precificação.</p></div></div><div className="pricing-actions"><button type="button" className="secondary-button" onClick={()=>void generateServiceBrief()} disabled={generatingBrief}>{generatingBrief?"Gerando descritivo...":"✦ Gerar descritivo com IA"}</button></div><div className="pricing-grid"><label>Sobre o serviço<textarea value={serviceDescription} onChange={e=>setServiceDescription(e.target.value)} placeholder="Explique o que é o serviço e sua finalidade."/></label><label>Escopo de execução<textarea value={serviceScope} onChange={e=>setServiceScope(e.target.value)} placeholder="Descreva as atividades incluídas."/></label><label>Entregáveis<textarea value={serviceDeliverables} onChange={e=>setServiceDeliverables(e.target.value)} placeholder="Informe o que será entregue ao cliente."/></label><label>Compromissos da Farmácia Jr.<textarea value={companyCommitments} onChange={e=>setCompanyCommitments(e.target.value)} placeholder="Registre o que a equipe se compromete a realizar."/></label><label>Responsabilidades do cliente<textarea value={clientResponsibilities} onChange={e=>setClientResponsibilities(e.target.value)} placeholder="Informe os dados, documentos ou materiais que o cliente deverá fornecer."/></label><label>Limitações e itens não incluídos<textarea value={serviceExclusions} onChange={e=>setServiceExclusions(e.target.value)} placeholder="Esclareça o que não faz parte do serviço."/></label></div><div className="pricing-actions"><button type="button" className="secondary-button" onClick={()=>void exportServiceBrief()} disabled={!lead.trim()||generatingBrief}>{generatingBrief?"Gerando documento...":"Gerar apresentação do serviço para o cliente (.docx)"}</button></div></section><div className="pricing-result"><div><span>Valor bruto</span><strong>{money(gross)}</strong></div><div><span>Desconto</span><strong>{pct}%</strong></div><div><span>Valor final</span><strong>{money(final)}</strong></div><div><span>Condição de pagamento</span><strong>{pay}</strong></div></div><div className="pricing-actions"><button className="primary-button" onClick={()=>void save()} disabled={saving}>{saving?"Salvando...":"Salvar no histórico"}</button><button className="secondary-button" onClick={exportProposal} disabled={!lead.trim()}>Gerar proposta para o cliente (.docx)</button></div></section></>:<section className="panel"><div className="panel-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Histórico de propostas</h2></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todos os status</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>{loading?"Carregando...":filtered.length?filtered.map(q=><article className="pricing-quote-row" key={q.id}><div><strong>{q.nome_lead}</strong><span>{q.nome_servico} · {q.modalidade==="autoral"?"Autoral":"Terceirizado"} · {date(q.data_precificacao)}</span><small>{q.condicao_pagamento||"Condição não registrada"}</small></div><div className="pricing-quote-value"><strong>{money(Number(q.valor_final))}</strong><span>{labels[q.status]||q.status}</span></div><div className="pricing-quote-actions">{q.status!=="convertida"&&<select value={q.status} onChange={e=>void updateStatus(q,e.target.value)}><option value={q.status}>{labels[q.status]||q.status}</option>{["rascunho","em_analise","enviada","aceita","recusada","expirada"].filter(s=>s!==q.status).map(s=><option key={s} value={s}>{labels[s]}</option>)}</select>}{q.status==="aceita"&&!q.contrato_id&&<button className="primary-button small" onClick={()=>void convert(q)}>Converter em contrato</button>}{q.contrato_id&&<a href="/contratos">Ver contrato vinculado</a>}</div></article>):<p className="subtle">Nenhuma proposta encontrada.</p>}</section>}</div></section></main>;
}
