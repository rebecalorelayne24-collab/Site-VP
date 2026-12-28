import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function context(){
 const {data:session}=await auth.getSession();
 if(!session?.user)return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const role=(session.user as {role?:string}).role;
 if(role!=="admin")return {response:NextResponse.json({error:"O acompanhamento do plano de ação é restrito à Vice-Presidência."},{status:403})};
 const tokenResult=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token();
 const token=tokenResult.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(tokenResult.error||!token||!apiUrl)return {response:NextResponse.json({error:"Não foi possível validar o acesso ao banco."},{status:503})};
 return {session,token,apiUrl};
}
async function db(ctx:{apiUrl:string;token:string},path:string,init:RequestInit={}){
 const r=await fetch(ctx.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+ctx.token,"Content-Type":"application/json",...(init.headers||{})}});
 const raw=await r.text();if(!r.ok)throw new Error(raw||"Falha ao acessar as metas.");return raw?JSON.parse(raw):null;
}
export async function GET(){
 const ctx=await context();if("response" in ctx)return ctx.response;
 try{
  const [goals,history]=await Promise.all([
   db(ctx,"/vp_metas_plano_acao?select=*&order=frente.asc,codigo.asc"),
   db(ctx,"/vp_metas_plano_acao_historico?select=id,meta_id,valor_anterior,valor_novo,progresso_anterior,progresso_novo,status_anterior,status_novo,observacoes,ocorrido_em&order=ocorrido_em.desc&limit=200")
  ]);
  return NextResponse.json({goals:goals||[],history:history||[]});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível carregar as metas."},{status:502});}
}
export async function PATCH(request:NextRequest){
 const ctx=await context();if("response" in ctx)return ctx.response;
 try{
  const body=await request.json(),id=String(body.id||"").trim();
  if(!id)return NextResponse.json({error:"Meta não identificada."},{status:400});
  const current=await db(ctx,"/vp_metas_plano_acao?select=*&id=eq."+encodeURIComponent(id));
  if(!Array.isArray(current)||!current[0])return NextResponse.json({error:"Meta não encontrada."},{status:404});
  const before=current[0],progress=Number(body.progresso);
  const statuses=["nao_iniciada","em_andamento","concluida","atrasada","pausada"];
  if(!Number.isInteger(progress)||progress<0||progress>100||!statuses.includes(String(body.status)))return NextResponse.json({error:"Confira o progresso e a situação informados."},{status:400});
  if(body.status==="concluida"&&progress!==100)return NextResponse.json({error:"Uma meta concluída precisa estar com 100% de progresso."},{status:400});
  if(progress===100&&body.status!=="concluida")return NextResponse.json({error:"Metas com 100% de progresso devem estar concluídas."},{status:400});
  const payload={valor_atual:String(body.valor_atual||"").trim(),progresso:progress,status:String(body.status),observacoes:String(body.observacoes||"").trim(),atualizado_por:ctx.session.user.id,atualizado_em:new Date().toISOString()};
  const saved=await db(ctx,"/vp_metas_plano_acao?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(payload)});
  await db(ctx,"/vp_metas_plano_acao_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({meta_id:id,valor_anterior:before.valor_atual||"",valor_novo:payload.valor_atual,progresso_anterior:before.progresso||0,progresso_novo:progress,status_anterior:before.status||"nao_iniciada",status_novo:payload.status,observacoes:payload.observacoes,ator_user_id:ctx.session.user.id})});
  return NextResponse.json({goal:Array.isArray(saved)?saved[0]:saved});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível atualizar a meta."},{status:422});}
}