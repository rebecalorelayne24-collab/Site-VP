import {AlignmentType,BorderStyle,Document,Footer,Header,HorizontalPositionRelativeFrom,ImageRun,Packer,PageNumber,Paragraph,ShadingType,Table,TableCell,TableRow,TextRun,VerticalPositionRelativeFrom,WidthType} from "docx";

const LARGURA=9070;
const AZUL="135C7E";
type Bloco=Paragraph|Table;
type Ler=(nome:string)=>Promise<Uint8Array>;

async function carregar(nome:string){
  const r=await fetch("/timbrado/"+nome+".png");
  if(!r.ok)throw new Error("Imagem do papel timbrado não encontrada: "+nome+".png");
  return new Uint8Array(await r.arrayBuffer());
}
/** Mantém a proporção original do PNG. */
function imagem(data:Uint8Array,largura:number,pos?:{x:number;y:number}){
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const height=Math.round(largura*v.getUint32(20)/v.getUint32(16));
  return new ImageRun({type:"png",data,transformation:{width:largura,height},
    ...(pos?{floating:{behindDocument:true,
      horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,offset:pos.x*9525},
      verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,offset:pos.y*9525}}}:{})});
}
export const texto=(partes:[string,boolean?][]|string,alinhamento:(typeof AlignmentType)[keyof typeof AlignmentType]=AlignmentType.JUSTIFIED)=>
  new Paragraph({alignment:alinhamento,spacing:{line:360,lineRule:"auto",after:140},children:(typeof partes==="string"?[[partes]] as [string,boolean?][]:partes).map(([t,b])=>new TextRun({text:t,bold:b}))});
export const titulo=(t:string)=>new Paragraph({keepNext:true,spacing:{before:240,after:160},children:[new TextRun({text:t,bold:true,size:28})]});
export const tituloCentral=(t:string)=>new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:240,after:240},children:[new TextRun({text:t,bold:true,size:28})]});
export const servico=(t:string)=>new Paragraph({keepNext:true,spacing:{after:200},children:[new TextRun({text:t.toUpperCase(),bold:true,underline:{},size:26})]});

export function caixaValidade(data:string){
  const b={style:BorderStyle.SINGLE,size:8,color:"000000"};
  return new Table({alignment:AlignmentType.RIGHT,width:{size:3600,type:WidthType.DXA},columnWidths:[3600],
    rows:[new TableRow({children:[new TableCell({width:{size:3600,type:WidthType.DXA},borders:{top:b,bottom:b,left:b,right:b},margins:{top:100,bottom:100},
      children:["Validade precificação:",data].map(t=>new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({text:t,size:22})]}))})]})]});
}
export function tabelaPreco(nome:string,unitario:string,quantidade:number,total:string){
  const w=[2770,2000,2600,1700];
  const linha=(valores:string[],cabecalho:boolean)=>new TableRow({cantSplit:true,tableHeader:cabecalho,children:valores.map((t,i)=>new TableCell({
    width:{size:w[i],type:WidthType.DXA},margins:{top:100,bottom:100,left:100,right:100},
    shading:cabecalho?{type:ShadingType.CLEAR,fill:AZUL}:undefined,
    children:[new Paragraph({alignment:AlignmentType.CENTER,keepNext:cabecalho,children:[new TextRun({text:t,size:22,color:cabecalho?"FFFFFF":"000000"})]})]}))});
  return new Table({width:{size:LARGURA,type:WidthType.DXA},columnWidths:w,rows:[linha(["Serviços","Valor unitário","Quantidade proposta","Total"],true),linha([nome,unitario,String(quantidade),total],false)]});
}

export async function gerarTimbrado({corpo,capa,ler=carregar}:{corpo:Bloco[];capa?:{subtitulo:string;titulo:string;secoes:string[]};ler?:Ler}){
  const [logo,simbolo,ondas,marca]=await Promise.all(["logo","simbolo","ondas","marca-dagua"].map(ler));
  const dep=()=>[new TextRun("Departamento de Vice-Presidência"),new TextRun({text:"Farmácia Jr. Consultoria",bold:true,break:1})];
  const nada={style:BorderStyle.NONE,size:0,color:"FFFFFF"};
  const cinza={style:BorderStyle.SINGLE,size:6,color:"999999",space:6};
  const header=new Header({children:[
    new Table({width:{size:LARGURA,type:WidthType.DXA},columnWidths:[6270,2800],
      borders:{top:nada,left:nada,right:nada,insideHorizontal:nada,insideVertical:nada,bottom:cinza},
      rows:[new TableRow({children:[
        new TableCell({width:{size:6270,type:WidthType.DXA},children:[new Paragraph({children:dep()})]}),
        new TableCell({width:{size:2800,type:WidthType.DXA},children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[imagem(logo,113)]})]}),
      ]})]}),
    new Paragraph({children:[imagem(marca,460,{x:167,y:236})]}),
  ]});
  const footer=new Footer({children:[
    new Paragraph({alignment:AlignmentType.CENTER,border:{top:cinza},children:[
      new TextRun({text:"Farmácia Jr. Consultoria - Formulando soluções",size:20}),
      new TextRun({text:"Acesse nosso site em farmaciajr.com",size:20,break:1}),
      new TextRun({text:"Entre em contato conosco através do telefone (31) 97211-0517",size:20,break:1}),
    ]}),
    new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({children:[PageNumber.CURRENT],size:20})]}),
  ]});
  const page={size:{width:11906,height:16838},margin:{top:1700,right:1134,bottom:1800,left:1701,header:567,footer:454}};
  const centro=(children:(TextRun|ImageRun)[],before=0)=>new Paragraph({alignment:AlignmentType.CENTER,spacing:{before},children});
  const regua={style:BorderStyle.SINGLE,size:16,color:"000000",space:8};
  const paginasCapa=capa?[{properties:{page},children:[
    centro([imagem(ondas,794,{x:0,y:0})]),
    centro(dep()),
    centro([imagem(simbolo,144)],1200),
    new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:1600},border:{top:regua},children:[new TextRun({text:capa.subtitulo,bold:true})]}),
    new Paragraph({alignment:AlignmentType.CENTER,border:{bottom:regua},children:[new TextRun({text:capa.titulo,bold:true,size:40})]}),
    centro([new TextRun({text:new Date().toLocaleDateString("pt-BR",{day:"2-digit",month:"long",year:"numeric"}),bold:true})],4800),
  ]}]:[];
  const sumario=capa?[titulo("Sumário"),...capa.secoes.map(s=>texto([[s,true]])),new Paragraph({pageBreakBefore:true,children:[]})]:[];
  return Packer.toBlob(new Document({
    styles:{default:{document:{run:{font:"Arial",size:24,color:"000000"}}}},
    sections:[...paginasCapa,{properties:{page:{...page,pageNumbers:{start:1}}},headers:{default:header},footers:{default:footer},children:[...sumario,...corpo]}],
  }));
}
export async function baixarTimbrado(nome:string,opcoes:Parameters<typeof gerarTimbrado>[0]){
  const url=URL.createObjectURL(await gerarTimbrado(opcoes));
  const a=document.createElement("a");
  a.href=url;a.download=nome.replace(/[\\/:*?"<>|]/g,"-");
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
