import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context(action: "visualizar" | "editar") {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token, apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [pr, perm] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.precificacao&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  if (!pr.ok || !perm.ok) return { response: NextResponse.json({ error: "Não foi possível consultar seu acesso." }, { status: 503 }) };
  const profile = (await pr.json())?.[0], permissions = await perm.json();
  if (!profile || profile.status !== "ativo" || !["vice_presidente", "assessora"].includes(profile.cargo))
    return { response: NextResponse.json({ error: "Módulo exclusivo das integrantes ativas da VP." }, { status: 403 }) };
  const isVP = profile.cargo === "vice_presidente" || (session.user as { role?: string }).role === "admin";
  if (!isVP && !permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido))
    return { response: NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 }) };
  return { session, token, apiUrl };
}
async function db(ctx: { apiUrl:string; token:string }, path:string, init:RequestInit={}) {
 const r=await fetch(ctx.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+ctx.token,"Content-Type":"application/json",...(init.headers||{})}});
 const raw=await r.text(); if(!r.ok) throw new Error(raw||"Falha ao acessar precificações."); return raw?JSON.parse(raw):null;
}
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
const money=(v:unknown)=>v===""||v==null?null:Number(v);
export async function GET(){
 const ctx=await context("visualizar"); if("response" in ctx)return ctx.response;
 try { const rows=await db(ctx,"/vp_precificacoes?select=*&order=data_precificacao.desc,criado_em.desc"); return NextResponse.json({precificacoes:rows}); }
 catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível carregar."},{status:502});}
}
export async function POST(req:NextRequest){
 const ctx=await context("editar"); if("response" in ctx)return ctx.response;
 try{
  const b=await req.json(), lead=clean(b.nome_lead), service=clean(b.nome_servico), bruto=money(b.valor_bruto), final=money(b.valor_final), modalidade=b.modalidade;
  if(!lead||!service||!["autoral","terceirizado"].includes(modalidade)||bruto===null||final===null||!Number.isFinite(bruto)||!Number.isFinite(final)||bruto<0||final<0||final>bruto)
   return NextResponse.json({error:"Confira cliente, serviço e valores da proposta."},{status:400});
  const desconto=Number(b.percentual_desconto||0);
  if(!Number.isFinite(desconto)||desconto<0||desconto>15)return NextResponse.json({error:"O desconto não pode ultrapassar 15%."},{status:400});
  const status=["rascunho","em_analise","enviada","aceita","recusada","expirada"].includes(b.status)?b.status:"rascunho";
  const rows=await db(ctx,"/vp_precificacoes",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({
   nome_lead:lead,email_lead:clean(b.email_lead)||null,modalidade,nome_servico:service,quantidade:Math.max(1,Math.floor(Number(b.quantidade)||1)),
   valor_base:money(b.valor_base),valor_bruto:bruto,percentual_desconto:desconto,valor_final:final,prazo_execucao:money(b.prazo_execucao),
   unidade_prazo:b.unidade_prazo==="dias_corridos"?"dias_corridos":"dias_uteis",condicao_pagamento:clean(b.condicao_pagamento)||null,
   criterios_desconto:Array.isArray(b.criterios_desconto)?b.criterios_desconto:[],parametros:clean(b.parametros)||null,metodologia:clean(b.metodologia)||null,
   valor_laboratorio:money(b.valor_laboratorio),valor_coleta:money(b.valor_coleta)||0,margem_fixa:money(b.margem_fixa),percentual_taxas:money(b.percentual_taxas),
   link_documento:clean(b.link_documento)||null,status,data_precificacao:b.data_precificacao||new Date().toISOString().slice(0,10),
   validade_ate:b.validade_ate||null,criado_por:ctx.session.user.id
  })});
  const item=Array.isArray(rows)?rows[0]:rows;
  await db(ctx,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:ctx.session.user.id,acao:"precificacao_cadastrada",entidade:"vp_precificacoes",entidade_id:item.id,detalhes:{nome_lead:lead,valor_final:final,modalidade}})});
  return NextResponse.json({precificacao:item});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível salvar."},{status:422});}
}
export async function PATCH(req:NextRequest){
 const ctx=await context("editar"); if("response" in ctx)return ctx.response;
 try{
  const b=await req.json(),id=clean(b.id); if(!id)return NextResponse.json({error:"Proposta não identificada."},{status:400});
  const found=await db(ctx,"/vp_precificacoes?select=*&id=eq."+encodeURIComponent(id)+"&limit=1"),p=Array.isArray(found)?found[0]:null;
  if(!p)return NextResponse.json({error:"Precificação não encontrada."},{status:404});
  if(b.action==="status"){
   const allowed=["rascunho","em_analise","enviada","aceita","recusada","expirada"];
   if(!allowed.includes(b.status))return NextResponse.json({error:"Status inválido."},{status:400});
   if(p.status==="convertida")return NextResponse.json({error:"Uma proposta convertida em contrato não pode ser alterada."},{status:409});
   await db(ctx,"/vp_precificacoes?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:b.status,atualizado_em:new Date().toISOString()})});
   await db(ctx,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:ctx.session.user.id,acao:"status_precificacao_alterado",entidade:"vp_precificacoes",entidade_id:id,detalhes:{status_anterior:p.status,status_novo:b.status}})});
   return NextResponse.json({ok:true});
  }
  if(b.action==="converter"){
   if(p.status!=="aceita")return NextResponse.json({error:"Somente propostas aceitas podem ser convertidas em contrato."},{status:400});
   if(p.contrato_id)return NextResponse.json({error:"Esta proposta já está vinculada a um contrato."},{status:409});
   const existing=await db(ctx,"/vp_contratos?select=id&id=eq."+encodeURIComponent(p.contrato_id||"00000000-0000-0000-0000-000000000000"));
   if(Array.isArray(existing)&&existing.length)return NextResponse.json({error:"Já existe contrato vinculado."},{status:409});
   const contractRows=await db(ctx,"/vp_contratos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({
    cliente:p.nome_lead,servico:p.nome_servico,descricao:"Contrato originado da precificação "+(p.codigo||p.id),valor_total:p.valor_final,status:"rascunho",responsavel_user_id:null,precificacao_id:p.id,criado_por:ctx.session.user.id
   })});
   const contract=Array.isArray(contractRows)?contractRows[0]:contractRows;
   await db(ctx,"/vp_precificacoes?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"convertida",contrato_id:contract.id,atualizado_em:new Date().toISOString()})});
   await db(ctx,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:ctx.session.user.id,acao:"precificacao_convertida_em_contrato",entidade:"vp_precificacoes",entidade_id:id,detalhes:{contrato_id:contract.id}})});
   return NextResponse.json({contract});
  }
  return NextResponse.json({error:"Ação inválida."},{status:400});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível atualizar."},{status:422});}
}
