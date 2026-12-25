import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function context(action:"visualizar"|"cadastrar"){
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
async function db(c:{token:string;apiUrl:string},path:string,init:RequestInit={}){const r=await fetch(c.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json",...(init.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t||"Falha ao acessar os eventos.");return t?JSON.parse(t):null;}
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function GET(req:NextRequest){
 const c=await context("visualizar");if("response"in c)return c.response;
 const id=clean(req.nextUrl.searchParams.get("evento_id"));if(!id)return NextResponse.json({error:"Evento não informado."},{status:400});
 try{
  const [events,items,sales,versions,profiles]=await Promise.all([
   db(c,"/vp_eventos?select=*&id=eq."+encodeURIComponent(id)+"&limit=1"),
   db(c,"/vp_eventos_itens?select=*&evento_id=eq."+encodeURIComponent(id)+"&order=criado_em.asc"),
   db(c,"/vp_eventos_vendas?select=*&evento_id=eq."+encodeURIComponent(id)+"&order=criado_em.asc"),
   db(c,"/vp_eventos_documentos?select=id,versao,etapa,criado_em,snapshot&evento_id=eq."+encodeURIComponent(id)+"&order=versao.desc")
  ]);
  if(!events?.length)return NextResponse.json({error:"Evento não encontrado."},{status:404});
  const names=new Map((profiles||[]).map((p:{user_id:string;nome_exibicao:string})=>[p.user_id,p.nome_exibicao]));\n  const event={...events[0],assessora_responsavel_nome:names.get(events[0].assessora_responsavel)||null,assessora_suplente_nome:names.get(events[0].assessora_suplente)||null};\n  return NextResponse.json({event,items,sales,versions});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível montar o relatório."},{status:502});}
}
export async function POST(req:NextRequest){
 const c=await context("cadastrar");if("response"in c)return c.response;
 try{
  const b=await req.json(),id=clean(b.evento_id),etapa=["planejamento","acompanhamento","final"].includes(b.etapa)?b.etapa:"acompanhamento";
  if(!id)return NextResponse.json({error:"Evento não informado."},{status:400});
  const [events,items,sales,profiles]=await Promise.all([
   db(c,"/vp_eventos?select=*&id=eq."+encodeURIComponent(id)+"&limit=1"),
   db(c,"/vp_eventos_itens?select=*&evento_id=eq."+encodeURIComponent(id)+"&order=criado_em.asc"),
   db(c,"/vp_eventos_vendas?select=*&evento_id=eq."+encodeURIComponent(id)+"&order=criado_em.asc")
  ]);
  if(!events?.length)return NextResponse.json({error:"Evento não encontrado."},{status:404});
  const prior=await db(c,"/vp_eventos_documentos?select=versao&evento_id=eq."+encodeURIComponent(id)+"&order=versao.desc&limit=1");
  const versao=Number(prior?.[0]?.versao||0)+1;
  const names=new Map((profiles||[]).map((p:{user_id:string;nome_exibicao:string})=>[p.user_id,p.nome_exibicao]));\n  const event={...events[0],assessora_responsavel_nome:names.get(events[0].assessora_responsavel)||null,assessora_suplente_nome:names.get(events[0].assessora_suplente)||null};\n  const snapshot={event,items,sales,etapa,gerado_em:new Date().toISOString()};
  const rows=await db(c,"/vp_eventos_documentos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({evento_id:id,versao,etapa,snapshot,criado_por:c.session.user.id})});
  const document=Array.isArray(rows)?rows[0]:rows;
  return NextResponse.json({document});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível salvar a versão do relatório."},{status:422});}
}
