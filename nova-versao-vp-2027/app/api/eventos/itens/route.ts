import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime="nodejs";
async function ctxFor(action:"cadastrar"|"editar"){
 const {data:session}=await auth.getSession(); if(!session?.user)return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const tr=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token(); const token=tr.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(tr.error||!token||!apiUrl)return {response:NextResponse.json({error:"Não foi possível validar a sessão."},{status:503})};
 const h={Authorization:"Bearer "+token};
 const [pr,pm]=await Promise.all([fetch(apiUrl+"/vp_perfis?select=status,cargo&user_id=eq."+encodeURIComponent(session.user.id),{headers:h,cache:"no-store"}),fetch(apiUrl+"/vp_permissoes?select=acao,permitido&modulo=eq.eventos&user_id=eq."+encodeURIComponent(session.user.id),{headers:h,cache:"no-store"})]);
 const p=await pr.json(), perms=await pm.json();
 if(!pr.ok||!p?.[0]||p[0].status!=="ativo"||!["vice_presidente","assessora"].includes(p[0].cargo))return {response:NextResponse.json({error:"Acesso exclusivo à VP."},{status:403})};
 if(!pm.ok)return {response:NextResponse.json({error:"Falha ao consultar permissões."},{status:503})};
 if(p[0].cargo!=="vice_presidente"&&(session.user as {role?:string}).role!=="admin"&&!perms.some((x:{acao:string;permitido:boolean})=>x.acao===action&&x.permitido))return {response:NextResponse.json({error:"Você não tem permissão para esta ação."},{status:403})};
 return {session,token,apiUrl};
}
async function db(c:{token:string;apiUrl:string},path:string,init:RequestInit={}){const r=await fetch(c.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json",...(init.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t||"Falha ao acessar os registros.");return t?JSON.parse(t):null;}
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function POST(req:NextRequest){
 const c=await ctxFor("cadastrar");if("response"in c)return c.response;
 try{const b=await req.json(),evento_id=clean(b.evento_id),titulo=clean(b.titulo),tipo=clean(b.tipo);
 if(!evento_id||!titulo||!["gasto_previsto","contratacao","compra","despesa","documento","pendencia"].includes(tipo))return NextResponse.json({error:"Informe o evento, o título e uma categoria válida."},{status:400});
 const num=(v:unknown)=>v===""||v==null?null:Number(v),vp=num(b.valor_previsto),vr=num(b.valor_realizado);
 if([vp,vr].some(v=>v!==null&&(!Number.isFinite(v)||v<0)))return NextResponse.json({error:"Os valores devem ser não negativos."},{status:400});
 const ev=await db(c,"/vp_eventos?select=id&id=eq."+encodeURIComponent(evento_id)+"&limit=1");if(!ev?.length)return NextResponse.json({error:"Evento não encontrado."},{status:404});
 const movementId=clean(b.movimentacao_id);
 if(movementId){
  const perms=await db(c,"/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq."+encodeURIComponent(c.session.user.id));
  const financeAllowed=(c.session.user as {role?:string}).role==="admin"||perms.some((p:{acao:string;permitido:boolean})=>p.acao==="visualizar"&&p.permitido)&&(perms.some((p:{acao:string;permitido:boolean})=>p.acao==="conciliar"&&p.permitido)||perms.some((p:{acao:string;permitido:boolean})=>p.acao==="editar"&&p.permitido));
  if(!financeAllowed)return NextResponse.json({error:"Sem permissão para conciliar movimentações financeiras."},{status:403});
  const found=await db(c,"/vp_movimentacoes?select=id,tipo,status,valor&id=eq."+encodeURIComponent(movementId));
  const m=Array.isArray(found)?found[0]:null;
  if(!m||m.tipo!=="despesa"||m.status!=="confirmada")return NextResponse.json({error:"Selecione uma despesa confirmada existente."},{status:400});
  if(vr===null||Math.abs(Number(m.valor)-vr)>0.01)return NextResponse.json({error:"O valor realizado deve corresponder ao valor da movimentação selecionada."},{status:400});
  const [usedEvent,usedPurchase]=await Promise.all([db(c,"/vp_eventos_itens?select=id&movimentacao_id=eq."+encodeURIComponent(movementId)),db(c,"/vp_compras_solicitacoes?select=id&movimentacao_id=eq."+encodeURIComponent(movementId))]);
  if(usedEvent.length||usedPurchase.length)return NextResponse.json({error:"Esta movimentação já está vinculada a outro registro."},{status:409});
 }
 const rows=await db(c,"/vp_eventos_itens",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({evento_id,tipo,titulo,fornecedor:clean(b.fornecedor)||null,valor_previsto:vp,valor_realizado:vr,movimentacao_id:movementId||null,data_prevista:b.data_prevista||null,status:["pendente","em_andamento","concluido","cancelado"].includes(b.status)?b.status:"pendente",referencia_documento:clean(b.referencia_documento)||null,observacoes:clean(b.observacoes)||null,criado_por:c.session.user.id})});
 const item=Array.isArray(rows)?rows[0]:rows;
 await db(c,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:c.session.user.id,acao:"item_evento_cadastrado",entidade:"vp_eventos_itens",entidade_id:item.id,detalhes:{evento_id,tipo,titulo}})});
 return NextResponse.json({item});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível cadastrar o registro."},{status:422});}
}
export async function PATCH(req:NextRequest){
 const c=await ctxFor("editar");if("response"in c)return c.response;
 try{const b=await req.json(),id=clean(b.id);if(!id)return NextResponse.json({error:"Registro não identificado."},{status:400});
 const found=await db(c,"/vp_eventos_itens?select=id&id=eq."+encodeURIComponent(id)+"&limit=1");if(!found?.length)return NextResponse.json({error:"Registro não encontrado."},{status:404});
 const patch:Record<string,unknown>={atualizado_em:new Date().toISOString()};
 for(const k of ["status","valor_realizado","referencia_documento","observacoes","fornecedor","data_prevista"])if(b[k]!==undefined)patch[k]=typeof b[k]==="string"?b[k].trim()||null:b[k];
 await db(c,"/vp_eventos_itens?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)});
 await db(c,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:c.session.user.id,acao:"item_evento_atualizado",entidade:"vp_eventos_itens",entidade_id:id,detalhes:{campos:Object.keys(patch)}})});
 return NextResponse.json({ok:true});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível atualizar o registro."},{status:422});}
}