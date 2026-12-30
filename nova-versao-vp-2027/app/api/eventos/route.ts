import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context(action: "visualizar" | "cadastrar" | "editar") {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token, apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [profileResponse, permissionResponse] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.eventos&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await profileResponse.json(), permissions = await permissionResponse.json();
  if (!profileResponse.ok || !profiles?.[0] || profiles[0].status !== "ativo" || !["vice_presidente","assessora"].includes(profiles[0].cargo))
    return { response: NextResponse.json({ error: "Este módulo é exclusivo das integrantes ativas da Vice-Presidência." }, { status: 403 }) };
  if (!permissionResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const isVP = profiles[0].cargo === "vice_presidente" || (session.user as {role?:string}).role === "admin";
  const allowed = isVP || permissions.some((p: {acao:string; permitido:boolean}) => p.acao === action && p.permitido);
  if (!allowed) return { response: NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 }) };
  return { session, token, apiUrl };
}
async function db(ctx: {apiUrl:string;token:string}, path:string, init:RequestInit={}) {
  const r=await fetch(ctx.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+ctx.token,"Content-Type":"application/json",...(init.headers||{})}});
  const raw=await r.text(); if(!r.ok) throw new Error(raw || "Falha ao acessar os eventos."); return raw?JSON.parse(raw):null;
}
const clean=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function GET() {
  const ctx=await context("visualizar"); if("response" in ctx) return ctx.response;
  try {
    const [events,profiles,items]=await Promise.all([
      db(ctx,"/vp_eventos?select=*&order=data_inicio.asc.nullslast,criado_em.desc"),
      db(ctx,"/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url&status=eq.ativo&order=nome_exibicao.asc"),
      db(ctx,"/vp_eventos_itens?select=*&order=data_prevista.asc.nullslast,criado_em.desc")
    ]);
    const permissionResponse=await fetch(ctx.apiUrl+"/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq."+encodeURIComponent(ctx.session.user.id),{headers:{Authorization:"Bearer "+ctx.token},cache:"no-store"});
    const financePermissions=permissionResponse.ok?await permissionResponse.json():[];
    const financeCanLink=(ctx.session.user as {role?:string}).role==="admin"||financePermissions.some((p:{acao:string;permitido:boolean})=>p.acao==="visualizar"&&p.permitido)&&(financePermissions.some((p:{acao:string;permitido:boolean})=>p.acao==="conciliar"&&p.permitido)||financePermissions.some((p:{acao:string;permitido:boolean})=>p.acao==="editar"&&p.permitido));
    let movements=[];
    if(financeCanLink){
      const [all,usedItems,usedPurchases,accounts]=await Promise.all([
        db(ctx,"/vp_movimentacoes?select=id,data_movimento,descricao_bancaria,finalidade,valor,conta_id,tipo,status&tipo=eq.despesa&status=eq.confirmada&order=data_movimento.desc&limit=500"),
        db(ctx,"/vp_eventos_itens?select=movimentacao_id&movimentacao_id=not.is.null"),
        db(ctx,"/vp_compras_solicitacoes?select=movimentacao_id&movimentacao_id=not.is.null"),
        db(ctx,"/vp_contas_bancarias?select=id,nome,banco")
      ]);
      const used=new Set([...(usedItems||[]),...(usedPurchases||[])].map((x:{movimentacao_id:string})=>x.movimentacao_id));
      const accountMap=new Map((accounts||[]).map((a:{id:string;nome:string;banco:string})=>[a.id,a]));
      movements=(all||[]).filter((m:{id:string})=>!used.has(m.id)).map((m:{conta_id:string;[k:string]:unknown})=>({...m,conta:accountMap.get(m.conta_id)||null}));
    }
    return NextResponse.json({events,items,profiles,movements,canLinkMovement:financeCanLink,canCreate:true,canEdit:true});
  } catch(e) { return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível carregar os eventos."},{status:502}); }
}
export async function POST(request:NextRequest) {
  const ctx=await context("cadastrar"); if("response" in ctx) return ctx.response;
  try {
    const b=await request.json(), nome=clean(b.nome);
    if(!nome) return NextResponse.json({error:"Informe o nome do evento."},{status:400});
    const status=["planejamento","aprovacao","confirmado","em_execucao","encerrado","cancelado"].includes(b.status)?b.status:"planejamento";
    const numeric=(v:unknown)=>v===""||v==null?null:Number(v);
    const budget=numeric(b.orcamento_limite), revenue=numeric(b.receita_prevista), audience=numeric(b.publico_estimado);
    if([budget,revenue,audience].some(v=>v!==null&&(!Number.isFinite(v)||v<0))) return NextResponse.json({error:"Público, orçamento e receita devem ser valores não negativos."},{status:400});
    if(b.data_inicio&&b.data_fim&&b.data_fim<b.data_inicio) return NextResponse.json({error:"A data final não pode ser anterior à inicial."},{status:400});
    const rows=await db(ctx,"/vp_eventos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({
      nome,tipo:clean(b.tipo)||"outro",descricao:clean(b.descricao)||null,data_inicio:b.data_inicio||null,data_fim:b.data_fim||null,local:clean(b.local)||null,
      publico_estimado:audience,coordenador:clean(b.coordenador)||null,diretoria_setor:clean(b.diretoria_setor)||null,
      assessora_responsavel:clean(b.assessora_responsavel)||null,assessora_suplente:clean(b.assessora_suplente)||null,
      objetivos:clean(b.objetivos)||null,orcamento_limite:budget,receita_prevista:revenue,status,criado_por:ctx.session.user.id
    })});
    const event=Array.isArray(rows)?rows[0]:rows;
    await db(ctx,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:ctx.session.user.id,acao:"evento_cadastrado",entidade:"vp_eventos",entidade_id:event.id,detalhes:{nome}})});
    return NextResponse.json({event});
  } catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível cadastrar o evento."},{status:422});}
}
export async function PATCH(request:NextRequest) {
  const ctx=await context("editar"); if("response" in ctx) return ctx.response;
  try {
    const b=await request.json(), id=clean(b.id);
    if(!id) return NextResponse.json({error:"Evento não identificado."},{status:400});
    const current=await db(ctx,"/vp_eventos?select=id&id=eq."+encodeURIComponent(id)+"&limit=1");
    if(!current?.length) return NextResponse.json({error:"Evento não encontrado."},{status:404});
    const allowed=["nome","tipo","descricao","data_inicio","data_fim","local","publico_estimado","coordenador","diretoria_setor","assessora_responsavel","assessora_suplente","objetivos","orcamento_limite","receita_prevista","status"];
    const patch:Record<string,unknown>={atualizado_em:new Date().toISOString()};
    for(const key of allowed) if(b[key]!==undefined) patch[key]=typeof b[key]==="string"?b[key].trim()||null:b[key];
    await db(ctx,"/vp_eventos?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});
    await db(ctx,"/vp_auditoria",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({ator_user_id:ctx.session.user.id,acao:"evento_atualizado",entidade:"vp_eventos",entidade_id:id,detalhes:{campos:Object.keys(patch)}})});
    return NextResponse.json({ok:true});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível atualizar o evento."},{status:422});}
}