"use client";
import ExcelJS from "exceljs";
type A={id:string;nome:string;banco:string};type C={id:string;nome:string};type M={id:string;conta_id:string;data_movimento:string;finalidade:string|null;descricao_bancaria:string|null;tipo:"receita"|"despesa";valor:number|string;valor_bruto:number|string|null;taxas:number|string;departamento:string|null;nota_fiscal_status:string;status_contabil:string;categoria_id:string|null;projeto_atividade:string|null;status:string;status_identificacao:string;vp_contas_bancarias?:{nome:string;banco:string}};type Fund={id:string;codigo:string;nome:string;tipo:string;meta_valor:number|string|null;percentual_excedente:number|string|null;obrigatoria:boolean};type Allocation={id:string;fundo_id:string;conta_origem_id:string;conta_destino_id:string|null;movimentacao_id:string|null;movimentacao_destino_id:string|null;valor:number|string;data_destinacao:string;natureza:string;justificativa:string};type Budget={id:string;competencia:string;categoria_id:string;valor_previsto:number|string;justificativa:string|null};type Line={id:string;data_movimento:string;descricao_original:string;valor:number|string;tipo:string;status:string;movimentacao_id:string|null};type SaleLink={id:string;movimentacao_id:string;valor_venda:number|string;data_venda:string|null;descricao_venda:string|null;status:string;valor_conciliado:number|string};type D={accounts:A[];categories:C[];movements:M[];openingBalances:Record<string,number>;pending:M[];funds:Fund[];allocations:Allocation[];budgets:Budget[];statementLines:Line[];salesLinks:SaleLink[]};
const P="FFC71585",R="FFFF1493",G="FF2E7D32",GB="FFE8F5E9",RD="FFC62828",RB="FFFFEBEE";
const br=(s:string)=>s?new Date(s+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const money=(c:ExcelJS.Cell,color?:string)=>{c.numFmt='"R$" #,##0.00';if(color)c.font={bold:true,color:{argb:color}}};
function title(w:ExcelJS.Worksheet,t:string,sub:string,n:number){w.mergeCells(1,1,1,n);w.mergeCells(2,1,2,n);for(const [r,v] of [[1,t],[2,sub]] as [number,string][]){const c=w.getCell(r,1);c.value=v;c.fill={type:"pattern",pattern:"solid",fgColor:{argb:P}};c.font={name:"Arial",bold:r===1,size:r===1?17:10,color:{argb:"FFFFFFFF"}};c.alignment={horizontal:"center",vertical:"middle"};}w.getRow(1).height=32;}
function head(r:ExcelJS.Row){r.eachCell(c=>{c.font={bold:true,color:{argb:"FFFFFFFF"},name:"Arial"};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:R}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border={bottom:{style:"thin",color:{argb:"FFD3D3D3"}}};});}
export async function downloadCashFlowExcel(d:D,start:string,end:string){
 const w=new ExcelJS.Workbook();w.creator="Vice-Presidência Farmácia Jr.";
 const confirmed=d.movements.filter(m=>m.status==="confirmada");
 const transferIds=new Set<string>();
 const transferWord=(m:M)=>/\b(transf|transfer[eê]ncia|entre contas)\b/i.test((m.finalidade||"")+" "+(m.descricao_bancaria||""));
 for(let i=0;i<confirmed.length;i++){const x=confirmed[i];if(!transferWord(x)||transferIds.has(x.id))continue;const match=confirmed.find(y=>y.id!==x.id&&!transferIds.has(y.id)&&y.conta_id!==x.conta_id&&y.tipo!==x.tipo&&Number(y.valor)===Number(x.valor)&&Math.abs(new Date(y.data_movimento+"T12:00:00").getTime()-new Date(x.data_movimento+"T12:00:00").getTime())<=86400000&&transferWord(y));if(match){transferIds.add(x.id);transferIds.add(match.id);}}for(const a of d.allocations||[]){if(a.natureza==="transferencia_real"){if(a.movimentacao_id)transferIds.add(a.movimentacao_id);if(a.movimentacao_destino_id)transferIds.add(a.movimentacao_destino_id);}}
 const ok=confirmed.filter(m=>!transferIds.has(m.id)),inc=ok.filter(m=>m.tipo==="receita").reduce((s,m)=>s+ +m.valor,0),out=ok.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+ +m.valor,0),net=inc-out,open=Object.values(d.openingBalances).reduce((s,v)=>s+v,0),close=open+net,sub=`Período: ${br(start)} a ${br(end)} | Gerado em ${new Date().toLocaleString("pt-BR")}`;
 const dash=w.addWorksheet("Dashboard Executivo");dash.views=[{showGridLines:false}];dash.pageSetup={orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1};title(dash,"RELATÓRIO FINANCEIRO GERENCIAL — FARMÁCIA JR.",sub,9);dash.getCell("A4").value="INDICADORES-CHAVE DA OPERAÇÃO";dash.getCell("A4").font={bold:true,color:{argb:P}};
 const k=[["RECEITAS EXTERNAS",inc,G,GB],["DESPESAS EXTERNAS",out,RD,RB],["SALDO OPERACIONAL",net,net>=0?G:RD,net>=0?GB:RB],["TICKET MÉDIO REC.",ok.filter(m=>m.tipo==="receita").length?inc/ok.filter(m=>m.tipo==="receita").length:0,G,GB],["TOTAL REGISTROS",ok.length,"FF1F2937","FFFFFFFF"],["MARGEM OPERACIONAL",inc?net/inc*100:0,"FF1F2937","FFFFFFFF"]];
 const pos=[["A5","B5"],["C5","D5"],["E5","F5"],["G5","H5"],["A8","B8"],["C8","D8"]];k.forEach((v,i)=>{const a=dash.getCell(pos[i][0]),b=dash.getCell(pos[i][1]);a.value=v[0] as string;a.font={bold:true,size:9,color:{argb:"FF555555"}};a.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF3F4F6"}};a.alignment={horizontal:"center",wrapText:true};b.value=v[1] as number;b.font={bold:true,size:13,color:{argb:v[2] as string}};b.fill={type:"pattern",pattern:"solid",fgColor:{argb:v[3] as string}};b.alignment={horizontal:"center"};if(i===5)b.numFmt='0.0"%"';else if(i!==4)money(b);});
 dash.getCell("A11").value="RESUMO DE CAIXA";dash.getCell("A11").font={bold:true,color:{argb:P}};const h=dash.addRow([]);const sh=dash.addRow(["Métrica","Valor (R$)"]);head(sh);[["Entradas (Receitas)",inc],["Saídas (Despesas)",out],["Resultado Líquido",net],["Saldo inicial consolidado",open],["Saldo final estimado",close]].forEach(x=>dash.addRow(x));for(let r=13;r<=17;r++)money(dash.getCell(r,2));dash.getCell("D11").value="COMPARATIVO ENTRADAS X SAÍDAS";dash.getCell("D11").font={bold:true,color:{argb:P}};dash.getCell("D13").value="Receitas";dash.getCell("E13").value=inc;dash.getCell("D14").value="Despesas";dash.getCell("E14").value=out;money(dash.getCell("E13"),G);money(dash.getCell("E14"),RD);dash.getCell("F13").value="█".repeat(Math.round(inc/Math.max(inc,out,1)*20));dash.getCell("F13").font={color:{argb:G}};dash.getCell("F14").value="█".repeat(Math.round(out/Math.max(inc,out,1)*20));dash.getCell("F14").font={color:{argb:RD}};
 dash.getCell("A18").value="Transferências internas identificadas (não compõem receitas/despesas): "+transferIds.size;dash.getCell("A18").font={italic:true,color:{argb:"FF555555"}};dash.getCell("A20").value="ANÁLISE E PARECER FINANCEIRO";dash.getCell("A20").font={bold:true,color:{argb:P}};dash.mergeCells("A21:I23");dash.getCell("A21").value=net>0?`SAÚDE FINANCEIRA POSITIVA: saldo de ${net.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} e margem operacional de ${(inc?net/inc*100:0).toFixed(1)}%.`:net<0?`ALERTA DE DÉFICIT: despesas superaram receitas em ${Math.abs(net).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}.`:"Resultado operacional equilibrado ou sem movimentações confirmadas.";dash.getCell("A21").alignment={wrapText:true,vertical:"middle"};dash.getCell("A21").fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF8FAFC"}};for(let i=1;i<=9;i++)dash.getColumn(i).width=18;
 const s=w.addWorksheet("Resumo por Projeto");s.views=[{showGridLines:false}];s.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(s,"RESUMO POR PROJETO / ATIVIDADE",sub,5);
 const pm=new Map<string,{i:number;o:number;n:number}>();for(const m of ok){const x=m.projeto_atividade?.trim()||"Não informado",v=pm.get(x)||{i:0,o:0,n:0};v[m.tipo==="receita"?"i":"o"]+=+m.valor;v.n++;pm.set(x,v);}const ph=s.addRow(["Projeto / Atividade","Receita","Despesa","Saldo Líquido","Registros"]);head(ph);for(const [name,v] of pm){const r=s.addRow([name,v.i,v.o,v.i-v.o,v.n]);money(r.getCell(2),G);money(r.getCell(3),RD);money(r.getCell(4),v.i-v.o>=0?G:RD);}
 s.addRow([]);const ch=s.addRow(["Categoria","Receita","Despesa","Saldo Líquido"]);head(ch);const cm=new Map<string,{i:number;o:number}>();for(const m of ok){const x=d.categories.find(c=>c.id===m.categoria_id)?.nome||"Sem categoria",v=cm.get(x)||{i:0,o:0};v[m.tipo==="receita"?"i":"o"]+=+m.valor;cm.set(x,v);}for(const [name,v] of cm){const r=s.addRow([name,v.i,v.o,v.i-v.o]);money(r.getCell(2),G);money(r.getCell(3),RD);money(r.getCell(4),v.i-v.o>=0?G:RD);} [34,20,20,20,14].forEach((v,i)=>s.getColumn(i+1).width=v);
 const b=w.addWorksheet("Base Fluxo de Caixa");b.views=[{state:"frozen",ySplit:3,xSplit:1}];b.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(b,"BASE COMPLETA DO FLUXO DE CAIXA",sub,17);const cols=["ID","Mês","Data","Diretoria","Projeto / Atividade","Tipo","Categoria","Descrição da Operação","Valor Líquido na Conta","Valor Bruto","Taxas","Conta Bancária","Status Pagamento","Nota Fiscal","Status Onvio","Identificação","Classificação"];const bh=b.addRow(cols);head(bh);const months=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];for(const m of [...d.movements].sort((a,z)=>a.data_movimento.localeCompare(z.data_movimento))){const r=b.addRow([m.id,months[+m.data_movimento.slice(5,7)-1],br(m.data_movimento),m.departamento||"Não informado",m.projeto_atividade||"Não informado",m.tipo==="receita"?"Receita":"Despesa",d.categories.find(c=>c.id===m.categoria_id)?.nome||"Sem categoria",m.finalidade||m.descricao_bancaria||"Aguardando identificação",+m.valor,m.valor_bruto==null?null:+m.valor_bruto,m.valor_bruto==null?null:(+m.taxas||0),d.accounts.find(a=>a.id===m.conta_id)?.nome||m.vp_contas_bancarias?.nome||"—",m.status==="confirmada"?"Confirmada":m.status==="estornada"?"Estornado":"Pendente / previsto",m.nota_fiscal_status==="emitida"?"Emitida":m.nota_fiscal_status==="aguardando_emissao"?"Aguardando emissão":"Não se aplica",m.status_contabil==="enviado"?"Enviado":"Não enviado",m.status_identificacao==="aguardando_identificacao"?"Aguardando identificação":"Identificada",transferIds.has(m.id)?"Transferência interna identificada":"Movimentação"]);const credit=m.tipo==="receita";r.getCell(6).font={bold:true,color:{argb:credit?G:RD}};r.getCell(6).fill={type:"pattern",pattern:"solid",fgColor:{argb:credit?GB:RB}};money(r.getCell(9),credit?G:RD);if(m.valor_bruto!=null)money(r.getCell(10));money(r.getCell(11));}
 b.autoFilter={from:{row:3,column:1},to:{row:Math.max(3,b.rowCount),column:17}};[38,14,14,18,25,13,24,48,19,18,14,24,20,20,18,25,30].forEach((v,i)=>b.getColumn(i+1).width=v);

 // Análise por banco e conta: saldo inicial, fluxo do período e saldo final estimado.
 const bank=w.addWorksheet("Análise por Banco");bank.views=[{showGridLines:false}];bank.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(bank,"ANÁLISE POR BANCO E CONTA BANCÁRIA",sub,7);
 const bh2=bank.addRow(["Banco","Conta","Saldo inicial","Entradas","Saídas","Resultado","Saldo final estimado"]);head(bh2);
 for(const a of d.accounts){const rows=confirmed.filter(m=>m.conta_id===a.id);const ri=rows.filter(m=>m.tipo==="receita").reduce((s,m)=>s+ +m.valor,0);const ro=rows.filter(m=>m.tipo==="despesa").reduce((s,m)=>s+ +m.valor,0);const ob=Number(d.openingBalances[a.id]||0);const r=bank.addRow([a.banco,a.nome,ob,ri,ro,ri-ro,ob+ri-ro]);for(let j=3;j<=7;j++)money(r.getCell(j),j===4?G:j===5?RD:undefined);}
 const totalBank=bank.addRow(["TOTAL CONSOLIDADO","",open,inc,out,net,close]);totalBank.font={bold:true};for(let j=3;j<=7;j++)money(totalBank.getCell(j));bank.addRow([]);bank.addRow(["Nota","Saldo final estimado = saldo inicial ajustado pelas movimentações confirmadas do período. Não representa necessariamente o saldo bancário em tempo real."]);[22,30,20,20,20,20,23].forEach((v,i)=>bank.getColumn(i+1).width=v);
 // Reservas e fundos: saldo contábil pelas destinações registradas até o fim do período.
 const fs=w.addWorksheet("Reservas e Fundos");fs.views=[{showGridLines:false}];fs.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(fs,"RESERVAS E FUNDOS",sub,8);const fh=fs.addRow(["Fundo","Tipo","Meta","Reserva obrigatória","Destinações / recomposições","Utilizações","Saldo reservado registrado","Progresso da meta"]);head(fh);
 for(const fund of d.funds||[]){const rows=(d.allocations||[]).filter(x=>x.fundo_id===fund.id&&x.data_destinacao<=end);const positive=rows.filter(x=>["destinacao_contabil","recomposicao"].includes(x.natureza)).reduce((s,x)=>s+ +x.valor,0);const used=rows.filter(x=>x.natureza==="utilizacao").reduce((s,x)=>s+ +x.valor,0);const bal=positive-used;const goal=fund.meta_valor==null?null:+fund.meta_valor;const r=fs.addRow([fund.nome,fund.tipo,goal,fund.obrigatoria?"Sim":"Não",positive,used,bal,goal&&goal>0?bal/goal: null]);for(const j of [3,5,6,7])money(r.getCell(j));if(goal&&goal>0)r.getCell(8).numFmt="0.0%";}
 fs.addRow([]);fs.addRow(["Detalhamento das destinações"]);const ah=fs.addRow(["Data","Fundo","Natureza","Conta de origem","Valor","Justificativa"]);head(ah);for(const a of (d.allocations||[]).filter(x=>x.data_destinacao>=start&&x.data_destinacao<=end)){const fund=d.funds.find(f=>f.id===a.fundo_id);const account=d.accounts.find(x=>x.id===a.conta_origem_id);const r=fs.addRow([br(a.data_destinacao),fund?.nome||"—",a.natureza,account?.nome||"—",+a.valor,a.justificativa]);money(r.getCell(5));}[18,28,24,28,18,50,20].forEach((v,i)=>fs.getColumn(i+1).width=v);
 // Indicadores: compara orçamento mensal por categoria com despesas confirmadas no período.
 const ind=w.addWorksheet("Indicadores e Metas");ind.views=[{showGridLines:false}];ind.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(ind,"INDICADORES, ORÇAMENTO E METAS",sub,6);const ih=ind.addRow(["Competência","Categoria","Previsto","Realizado","Desvio (R$)","Desvio (%)"]);head(ih);
 const keys=new Set((d.budgets||[]).map(x=>x.competencia.slice(0,7)+"|"+x.categoria_id));for(const key of keys){const [month,cat]=key.split("|");const planned=(d.budgets||[]).filter(x=>x.competencia.slice(0,7)===month&&x.categoria_id===cat).reduce((s,x)=>s+ +x.valor_previsto,0);const actual=ok.filter(m=>m.tipo==="despesa"&&m.categoria_id===cat&&m.data_movimento.slice(0,7)===month).reduce((s,m)=>s+ +m.valor,0);const variance=actual-planned;const r=ind.addRow([month,d.categories.find(x=>x.id===cat)?.nome||"Sem categoria",planned,actual,variance,planned?variance/planned:null]);for(let j=3;j<=5;j++)money(r.getCell(j));if(planned)r.getCell(6).numFmt="0.0%";}
 if(!(d.budgets||[]).length)ind.addRow(["—","Não há orçamento cadastrado para o período selecionado."]);ind.addRow([]);ind.addRow(["Indicador","Valor","Critério / observação"]);ind.addRow(["Resultado operacional",net,"Receitas confirmadas menos despesas confirmadas."]);ind.addRow(["Margem operacional",inc?net/inc:null,"Resultado operacional dividido pelas receitas."]);ind.addRow(["Cobertura de caixa","Não calculada","Depende da média de despesas fixas identificadas."]);ind.addRow(["Fundo de Desenvolvimento","10% do excedente elegível","Conforme regra cadastrada; não equivale a valor já destinado."]);[18,32,18,18,18,18].forEach((v,i)=>ind.getColumn(i+1).width=v);
 // Conciliação: situação das linhas de extrato e vínculos com vendas, sem duplicar movimentos.
 const rec=w.addWorksheet("Conciliação");rec.views=[{showGridLines:false}];rec.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(rec,"CONCILIAÇÃO BANCÁRIA E VENDAS",sub,6);const rh=rec.addRow(["Indicador","Quantidade","Valor (R$)","Status / critério"]);head(rh);
 const lines=d.statementLines||[];for(const status of ["vinculada","pendente","duplicada","ignorada"]){const rows=lines.filter(x=>x.status===status);rec.addRow(["Linhas de extrato — "+status,rows.length,rows.reduce((s,x)=>s+Math.abs(+x.valor),0),"Linhas do extrato bancário no período."]);money(rec.getCell(rec.rowCount,3));}
 const links=(d.salesLinks||[]).filter(x=>x.status==="conciliado");rec.addRow(["Vendas conciliadas",links.length,links.reduce((s,x)=>s+ +x.valor_conciliado,0),"Vínculos existentes com vendas do aplicativo."]);money(rec.getCell(rec.rowCount,3));rec.addRow(["Movimentações aguardando identificação",(d.pending||[]).length,(d.pending||[]).reduce((s,x)=>s+ +x.valor,0),"Movimentações confirmadas sem finalidade identificada."]);money(rec.getCell(rec.rowCount,3));[38,18,20,62,20,20].forEach((v,i)=>rec.getColumn(i+1).width=v);
 const dept=w.addWorksheet("Resumo por Diretoria");dept.views=[{showGridLines:false}];dept.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(dept,"RESUMO FINANCEIRO POR DIRETORIA",sub,5);const dh=dept.addRow(["Diretoria","Receitas","Despesas","Saldo Líquido","Registros"]);head(dh);const dm=new Map<string,{i:number;o:number;n:number}>();for(const m of ok){const name=m.departamento?.trim()||"Não informado",v=dm.get(name)||{i:0,o:0,n:0};v[m.tipo==="receita"?"i":"o"]+=+m.valor;v.n++;dm.set(name,v);}for(const [name,v] of dm){const r=dept.addRow([name,v.i,v.o,v.i-v.o,v.n]);money(r.getCell(2),G);money(r.getCell(3),RD);money(r.getCell(4),v.i-v.o>=0?G:RD);}[28,20,20,20,14].forEach((v,i)=>dept.getColumn(i+1).width=v);
 const trend=w.addWorksheet("Evolução Mensal");trend.views=[{showGridLines:false}];trend.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1};title(trend,"EVOLUÇÃO MENSAL DO FLUXO DE CAIXA",sub,4);const th=trend.addRow(["Competência","Receitas","Despesas","Resultado"]);head(th);const tm=new Map<string,{i:number;o:number}>();for(const m of ok){const month=m.data_movimento.slice(0,7),v=tm.get(month)||{i:0,o:0};v[m.tipo==="receita"?"i":"o"]+=+m.valor;tm.set(month,v);}for(const [month,v] of [...tm.entries()].sort((a,b)=>a[0].localeCompare(b[0]))){const r=trend.addRow([month,v.i,v.o,v.i-v.o]);money(r.getCell(2),G);money(r.getCell(3),RD);money(r.getCell(4),v.i-v.o>=0?G:RD);}[20,22,22,22].forEach((v,i)=>trend.getColumn(i+1).width=v);

 // Padronização visual e usabilidade de todas as abas do arquivo.
 w.subject="Relatório gerencial de fluxo de caixa";
 w.title="Relatório Financeiro Gerencial — Farmácia Jr.";
 w.company="Farmácia Jr. — Vice-Presidência";
 w.created=new Date();
 const headerWords=new Set(["Métrica","Projeto / Atividade","Categoria","ID","Banco","Fundo","Competência","Indicador","Diretoria","Data","Conta","Natureza","Indicador","Mês"]);
 for(const ws of w.worksheets){
  ws.views=[{showGridLines:false,...(ws.views?.[0]||{})}];
  ws.properties.tabColor={argb:"FFD96A91"};
  ws.pageSetup={...ws.pageSetup,orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.25,right:0.25,top:0.5,bottom:0.5,header:0.2,footer:0.2}};
  ws.headerFooter={oddHeader:"&B&CFarmácia Jr. | Vice-Presidência",oddFooter:"&LRelatório gerencial&C Página &P de &N&RConfidencial"};
  ws.eachRow((row,rowNumber)=>{
   if(rowNumber>2){
    row.height=Math.max(row.height||0,20);
    row.eachCell({includeEmpty:false},cell=>{
     cell.font={name:"Aptos",size:10,...(cell.font||{})};
     cell.alignment={vertical:"middle",wrapText:true,...(cell.alignment||{})};
     cell.border={bottom:{style:"hair",color:{argb:"FFEADDE3"}},...(cell.border||{})};
    });
   }
  });
  // Localiza cabeçalhos das tabelas para filtros e leitura rápida.
  const headerRows:number[]=[];
  ws.eachRow((row,rowNumber)=>{
   if(rowNumber<3)return;
   const values=row.values as unknown[];
   const strings=values.filter(v=>typeof v==="string") as string[];
   if(strings.length>=2&&strings.some(v=>headerWords.has(v.trim()))&&row.cellCount>=3){
    headerRows.push(rowNumber);
    row.height=30;
    row.eachCell(cell=>{
     cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF9D4568"}};
     cell.font={name:"Aptos",bold:true,size:10,color:{argb:"FFFFFFFF"}};
     cell.alignment={horizontal:"center",vertical:"middle",wrapText:true};
     cell.border={top:{style:"thin",color:{argb:"FF9D4568"}},bottom:{style:"medium",color:{argb:"FF7D3151"}}};
    });
   }
  });
  // Faixas alternadas sem remover destaques semânticos de receitas/despesas.
  for(const hr of headerRows){
   for(let rn=hr+1;rn<=ws.rowCount;rn++){
    const row=ws.getRow(rn);
    if(rn%2===0)row.eachCell(cell=>{
     if(!cell.fill||cell.fill.type!=="pattern"||!cell.fill.fgColor?.argb||cell.fill.fgColor.argb==="00000000"){
      cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFF8FB"}};
     }
    });
   }
   const last=ws.getRow(ws.rowCount);
   const lastCol=Math.max(rowWidth(ws,hr),1);
   if(!ws.autoFilter)ws.autoFilter={from:{row:hr,column:1},to:{row:Math.max(hr,ws.rowCount),column:lastCol}};
  }
  if(ws.name!=="Dashboard Executivo")ws.views=[{showGridLines:false,state:"frozen",ySplit:headerRows[0]||2}];
 }
 // Realce da leitura executiva: títulos, indicadores e avisos com hierarquia consistente.
 const executive=w.getWorksheet("Dashboard Executivo");
 if(executive){
  executive.getRow(4).height=24;
  for(const address of ["A4","A11","D11","A20"]){
   const c=executive.getCell(address);c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF9EAF0"}};c.font={name:"Aptos Display",bold:true,size:11,color:{argb:"FF873B5B"}};c.alignment={vertical:"middle"};
  }
  executive.getRow(21).height=32;executive.getRow(22).height=24;executive.getRow(23).height=24;
  for(let r=21;r<=23;r++)for(let c=1;c<=9;c++)executive.getCell(r,c).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFF6F9"}};
  executive.getCell("A21").font={name:"Aptos",bold:true,size:11,color:{argb:net>=0?"FF286B43":"FFB42332"}};
  executive.getCell("A21").alignment={wrapText:true,vertical:"middle"};
  executive.getColumn(1).width=24;executive.getColumn(2).width=19;executive.getColumn(3).width=4;executive.getColumn(4).width=22;executive.getColumn(5).width=19;executive.getColumn(6).width=22;executive.getColumn(7).width=21;executive.getColumn(8).width=19;executive.getColumn(9).width=18;
 }
 // Totais e legibilidade para abas analíticas.
 for(const name of ["Resumo por Projeto","Resumo por Diretoria","Evolução Mensal","Análise por Banco"]){
  const ws=w.getWorksheet(name);if(!ws)continue;
  ws.eachRow((row)=>{let hasTotal=false;row.eachCell(cell=>{if(typeof cell.value==="string"&&cell.value.toUpperCase().includes("TOTAL CONSOLIDADO"))hasTotal=true;});if(hasTotal){row.font={bold:true,color:{argb:"FF65364C"}};row.eachCell(cell=>{cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF8E8EF"}};cell.border={top:{style:"medium",color:{argb:"FFD9A2B7"}}};});}});
 }
 function rowWidth(ws:ExcelJS.Worksheet,rn:number){let last=0;ws.getRow(rn).eachCell((cell,col)=>{if(cell.value!==null&&cell.value!==undefined)last=col;});return last;}

 const buf=await w.xlsx.writeBuffer();const blob=new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`Relatorio_Financeiro_FarmaciaJr_${start}_a_${end}.xlsx`;a.click();URL.revokeObjectURL(url);
}
