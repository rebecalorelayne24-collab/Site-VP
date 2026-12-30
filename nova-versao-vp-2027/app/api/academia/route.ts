import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context() {
 const {data:session}=await auth.getSession();
 if(!session?.user) return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const admin=(session.user as {role?:string}).role==="admin";
 const tokenResult=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token();
 const token=tokenResult.data?.token, apiUrl=process.env.NEON_DATA_API_URL;
 if(tokenResult.error||!token||!apiUrl) return {response:NextResponse.json({error:"Não foi possível validar o acesso ao banco."},{status:503})};
 const profileResponse=await fetch(apiUrl+"/vp_perfis?select=status&user_id=eq."+encodeURIComponent(session.user.id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
 if(!profileResponse.ok) return {response:NextResponse.json({error:"Não foi possível validar seu perfil."},{status:503})};
 const profiles=await profileResponse.json();
 if(!Array.isArray(profiles)||profiles[0]?.status!=="ativo") return {response:NextResponse.json({error:"Seu perfil não está ativo para acessar a Academia da VP."},{status:403})};
 return {session,admin,token,apiUrl};
}
async function db(ctx:{apiUrl:string;token:string},path:string,init:RequestInit={}) {
 const response=await fetch(ctx.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+ctx.token,"Content-Type":"application/json",...(init.headers||{})}});
 const raw=await response.text(); if(!response.ok) throw new Error(raw||"Falha ao acessar a Academia."); return raw?JSON.parse(raw):null;
}
export async function GET(){
 const ctx=await context(); if("response" in ctx)return ctx.response;
 try{
  const [contents,progress]=await Promise.all([
   db(ctx,"/vp_academia_conteudos?select=*&ativo=eq.true&order=categoria.asc,ordem.asc,criado_em.asc"),
   db(ctx,"/vp_academia_progresso?select=*&integrante_user_id=eq."+encodeURIComponent(ctx.session.user.id))
  ]);
  return NextResponse.json({contents:contents||[],progress:progress||[],isAdmin:ctx.admin});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Não foi possível carregar a Academia."},{status:502});}
}
export async function POST(request:NextRequest){
 const ctx=await context(); if("response" in ctx)return ctx.response;
 try{
  const body=await request.json();
  if(body.action==="complete"){
   const contentId=String(body.conteudo_id||"");
   if(!contentId)return NextResponse.json({error:"Conteúdo inválido."},{status:400});
   const payload={integrante_user_id:ctx.session.user.id,conteudo_id:contentId,concluido:Boolean(body.concluido),concluido_em:body.concluido?new Date().toISOString():null,atualizado_em:new Date().toISOString()};
   const saved=await db(ctx,"/vp_academia_progresso?on_conflict=integrante_user_id,conteudo_id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(payload)});
   return NextResponse.json({record:Array.isArray(saved)?saved[0]:saved});
  }
  if(!ctx.admin)return NextResponse.json({error:"Somente a Vice-Presidente pode gerenciar os conteúdos."},{status:403});
  const titulo=String(body.titulo||"").trim(),categoria=String(body.categoria||"").trim();
  if(!titulo||!categoria)return NextResponse.json({error:"Informe título e trilha."},{status:400});
  const tipo=["material","video","link","capacitacao"].includes(body.tipo)?body.tipo:"material";
  const saved=await db(ctx,"/vp_academia_conteudos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({titulo,descricao:String(body.descricao||"").trim(),categoria,tipo,url:String(body.url||"").trim(),ordem:Number(body.ordem||0),criado_por:ctx.session.user.id})});
  return NextResponse.json({record:Array.isArray(saved)?saved[0]:saved});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Não foi possível salvar."},{status:422});}
}
