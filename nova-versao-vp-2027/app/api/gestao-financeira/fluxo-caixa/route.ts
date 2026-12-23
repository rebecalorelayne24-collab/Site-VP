import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeDate(value:string){
 const iso=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(iso)return iso[1]+"-"+iso[2]+"-"+iso[3];
 const br=value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
 if(br)return br[3]+"-"+br[2]+"-"+br[1];
 return "";
}
async function db(apiUrl:string,token:string,path:string){
 const r=await fetch(apiUrl+path,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
 const raw=await r.text();if(!r.ok)throw new Error(raw||"Falha ao consultar dados financeiros.");return raw?JSON.parse(raw):null;
}
export async function GET(request:NextRequest){
 const {data:session}=await auth.getSession();
 if(!session?.user)return NextResponse.json({error:"Sessão expirada."},{status:401});
 const tokenResult=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token();
 const token=tokenResult.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(tokenResult.error||!token||!apiUrl)return NextResponse.json({error:"Não foi possível validar o acesso ao banco."},{status:503});
 try{
  const [profiles,permissions]=await Promise.all([
   db(apiUrl,token,"/vp_perfis?select=status,cargo&user_id=eq."+encodeURIComponent(session.user.id)),
   db(apiUrl,token,"/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq."+encodeURIComponent(session.user.id))
  ]);
  if(profiles?.[0]?.status!=="ativo")return NextResponse.json({error:"Perfil inativo ou não cadastrado."},{status:403});
  const admin=(session.user as {role?:string}).role==="admin"||profiles[0].cargo==="vice_presidente";
  if(!admin&&!permissions.some((p:{acao:string;permitido:boolean})=>p.acao==="visualizar"&&p.permitido))return NextResponse.json({error:"Sem permissão para visualizar o fluxo de caixa."},{status:403});
  const q=request.nextUrl.searchParams,start=normalizeDate(q.get("inicio")||""),end=normalizeDate(q.get("fim")||""),accountId=q.get("conta")||"";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)return NextResponse.json({error:"Informe um período válido."},{status:400});
  const [accounts,categories,allMovements,funds,allocations,budgets,statementLines,salesLinks]=await Promise.all([
   db(apiUrl,token,"/vp_contas_bancarias?select=id,nome,banco,saldo_inicial,data_saldo_inicial,ativa&order=nome.asc"),
   db(apiUrl,token,"/vp_categorias_financeiras?select=id,nome"),
   db(apiUrl,token,"/vp_movimentacoes?select=id,conta_id,data_movimento,finalidade,descricao_bancaria,tipo,valor,valor_bruto,taxas,departamento,nota_fiscal_status,status_contabil,categoria_id,projeto_atividade,status,status_identificacao,origem,referencia_origem,linha_extrato_id,vp_contas_bancarias(nome,banco),vp_categorias_financeiras(nome)&order=data_movimento.asc&limit=10000"),
   db(apiUrl,token,"/vp_fundos?select=id,codigo,nome,tipo,meta_valor,percentual_excedente,obrigatoria,ativo&order=codigo.asc"),
   db(apiUrl,token,"/vp_fundo_destinacoes?select=id,fundo_id,conta_origem_id,conta_destino_id,movimentacao_id,movimentacao_destino_id,valor,data_destinacao,natureza,justificativa,conta:vp_contas_bancarias!vp_fundo_destinacoes_conta_origem_id_fkey(nome,banco),conta_destino:vp_contas_bancarias!vp_fundo_destinacoes_conta_destino_id_fkey(nome,banco),fundo:vp_fundos(nome)&data_destinacao=lte."+end+"&order=data_destinacao.asc&limit=10000"),
   db(apiUrl,token,"/vp_orcamentos?select=id,competencia,categoria_id,valor_previsto,justificativa&competencia=gte."+start.slice(0,7)+"-01&competencia=lte."+end.slice(0,7)+"-01&order=competencia.asc&limit=10000"),
   db(apiUrl,token,"/vp_linhas_extrato?select=id,data_movimento,descricao_original,valor,tipo,status,movimentacao_id,importacao_id,vp_importacoes_extrato(conta_id)&data_movimento=gte."+start+"&data_movimento=lte."+end+"&order=data_movimento.asc&limit=10000"),
   db(apiUrl,token,"/vp_vinculos_vendas?select=id,movimentacao_id,valor_venda,data_venda,descricao_venda,status,valor_conciliado,categoria_venda&data_venda=gte."+start+"T00:00:00Z&data_venda=lte."+end+"T23:59:59Z&order=data_venda.asc&limit=10000")
  ]);
  const selectedAccounts=(accounts||[]).filter((a:{id:string})=>!accountId||a.id===accountId);
  if(accountId&&!selectedAccounts.length)return NextResponse.json({error:"Conta não encontrada."},{status:404});
  const ids=new Set(selectedAccounts.map((a:{id:string})=>a.id));
  const movements=(allMovements||[]).filter((m:{conta_id:string;data_movimento:string})=>ids.has(m.conta_id)&&m.data_movimento>=start&&m.data_movimento<=end);
  const pending=movements.filter((m:{status:string;status_identificacao:string})=>m.status==="confirmada"&&m.status_identificacao==="aguardando_identificacao");
  const openingBalances:Record<string,number>={};
  for(const a of selectedAccounts){
   const base=Number(a.saldo_inicial||0),baseDate=a.data_saldo_inicial||"0001-01-01";
   const prior=(allMovements||[]).filter((m:{conta_id:string;data_movimento:string;status:string;tipo:string;valor:number|string})=>m.conta_id===a.id&&m.status==="confirmada"&&m.data_movimento>=baseDate&&m.data_movimento<start);
   openingBalances[a.id]=base+prior.reduce((sum:number,m:{tipo:string;valor:number|string})=>sum+(m.tipo==="receita"?1:-1)*Number(m.valor||0),0);
  }
  const selectedAllocations=allocations||[];
  const selectedLines=(statementLines||[]).filter((x:{vp_importacoes_extrato?:{conta_id:string|null}})=>!x.vp_importacoes_extrato?.conta_id||ids.has(x.vp_importacoes_extrato.conta_id));
  return NextResponse.json({accounts:selectedAccounts,categories:categories||[],movements,pending,openingBalances,funds:funds||[],allocations:selectedAllocations,budgets:budgets||[],statementLines:selectedLines,salesLinks:salesLinks||[]});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível gerar o relatório."},{status:502});}
}
