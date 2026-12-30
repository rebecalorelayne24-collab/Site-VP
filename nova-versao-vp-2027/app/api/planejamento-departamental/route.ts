import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCurrentAccess, hasModulePermission } from "@/lib/auth/permissions";
export const runtime="nodejs"; export const dynamic="force-dynamic";
async function context(){
 const {data:session}=await auth.getSession();
 if(!session?.user)return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const access=await getCurrentAccess();
 if(!access||access.profileStatus!=="ativo"||!hasModulePermission(access,"planejamento_departamental","visualizar"))return {response:NextResponse.json({error:"Você não tem permissão para visualizar os planejamentos departamentais."},{status:403})};
 const tr=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token();
 const token=tr.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(tr.error||!token||!apiUrl)return {response:NextResponse.json({error:"Não foi possível validar o acesso ao banco."},{status:503})};
 return {session,access,token,apiUrl};
}
async function db(c:{apiUrl:string;token:string},path:string,init:RequestInit={}){const r=await fetch(c.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json",...(init.headers||{})}});const raw=await r.text();if(!r.ok)throw new Error(raw||"Falha ao consultar o planejamento.");return raw?JSON.parse(raw):null;}
export async function GET(){const c=await context();if("response" in c)return c.response;try{
 const plans=await db(c,"/vp_planejamentos_departamentais?select=*&order=ano.desc,departamento.asc");
 const ids=(plans||[]).map((p:{id:string})=>p.id);
 const items=ids.length?await db(c,"/vp_planejamento_departamental_itens?select=*&planejamento_id=in.("+ids.join(",")+")&order=competencia.asc,tipo.asc,categoria.asc"):[];
 const actuals=[];
 for(const p of plans||[]){const start=p.ano+"-01-01",end=p.ano+"-12-31";const links=await db(c,"/vp_compras_solicitacoes?select=movimentacao_id,planejamento_item_id&planejamento_id=eq."+encodeURIComponent(p.id)+"&movimentacao_id=not.is.null");const linkByMovement=new Map((links||[]).filter((x:{movimentacao_id?:string|null})=>!!x.movimentacao_id).map((x:{movimentacao_id:string;planejamento_item_id:string|null})=>[x.movimentacao_id,x.planejamento_item_id]));const rows=await db(c,"/vp_movimentacoes?select=id,data_movimento,tipo,valor,departamento,categoria_id,categoria:vp_categorias_financeiras(nome),finalidade,projeto_atividade&departamento=eq."+encodeURIComponent(p.departamento)+"&status=eq.confirmado&data_movimento=gte."+start+"&data_movimento=lte."+end);actuals.push(...(rows||[]).map((x:Record<string,unknown>)=>({...x,planejamento_id:p.id,planejamento_item_id:linkByMovement.get(String(x.id))||null})));}
 const history=ids.length?await db(c,"/vp_planejamento_departamental_historico?select=*&planejamento_id=in.("+ids.join(",")+")&order=ocorrido_em.desc&limit=300"):[];
 return NextResponse.json({plans:plans||[],items:items||[],actuals,history:history||[]});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível carregar os planejamentos."},{status:502});}}
export async function POST(req:NextRequest){const c=await context();if("response" in c)return c.response;try{const b=await req.json();const action=String(b.action||"");
 if(action==="plan"){if(!hasModulePermission(c.access,"planejamento_departamental","cadastrar"))return NextResponse.json({error:"Você não tem permissão para cadastrar planejamentos."},{status:403});const departamento=String(b.departamento||"").trim(),ano=Number(b.ano);if(!departamento||departamento.length>120||!Number.isInteger(ano)||ano<2026||ano>2100)return NextResponse.json({error:"Informe departamento e ano válidos."},{status:400});const saved=await db(c,"/vp_planejamentos_departamentais",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({departamento,ano,objetivo:String(b.objetivo||"").trim(),criado_por:c.session.user.id,atualizado_por:c.session.user.id})});const created=Array.isArray(saved)?saved[0]:saved;await db(c,"/vp_planejamento_departamental_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({planejamento_id:created.id,ator_user_id:c.session.user.id,acao:"planejamento_criado",detalhes:{departamento,ano,objetivo:String(b.objetivo||"").trim()}})});return NextResponse.json({plan:created});}
 if(action==="item"){if(!hasModulePermission(c.access,"planejamento_departamental","cadastrar"))return NextResponse.json({error:"Você não tem permissão para cadastrar itens."},{status:403});const planejamento_id=String(b.planejamento_id||""),competencia=String(b.competencia||""),tipo=String(b.tipo||""),categoria=String(b.categoria||"").trim(),valor=Number(b.valor_previsto);if(!planejamento_id||!/^[0-9]{4}-[0-9]{2}-01$/.test(competencia)||!["receita","despesa"].includes(tipo)||!categoria||!Number.isFinite(valor)||valor<0)return NextResponse.json({error:"Confira competência, tipo, categoria e valor previsto."},{status:400});const saved=await db(c,"/vp_planejamento_departamental_itens",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify({planejamento_id,competencia,tipo,categoria,descricao:String(b.descricao||"").trim(),valor_previsto:valor,atualizado_em:new Date().toISOString()})});const created=Array.isArray(saved)?saved[0]:saved;await db(c,"/vp_planejamento_departamental_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({planejamento_id:planejamento_id,item_id:created.id,ator_user_id:c.session.user.id,acao:"previsao_adicionada",detalhes:{competencia,tipo,categoria,descricao:String(b.descricao||"").trim(),valor_previsto:valor}})});return NextResponse.json({item:created});}
 if(action==="plan_update"){
  if(!hasModulePermission(c.access,"planejamento_departamental","editar"))return NextResponse.json({error:"Você não tem permissão para editar planejamentos."},{status:403});
  const id=String(b.id||""),departamento=String(b.departamento||"").trim(),ano=Number(b.ano),objetivo=String(b.objetivo||"").trim(),observacoes=String(b.observacoes||"").trim();
  if(!id||departamento.length<2||departamento.length>120||!Number.isInteger(ano)||ano<2026||ano>2100)return NextResponse.json({error:"Confira departamento e ano."},{status:400});
  const before=await db(c,"/vp_planejamentos_departamentais?select=id,departamento,ano,objetivo,observacoes&id=eq."+encodeURIComponent(id));
  if(!Array.isArray(before)||!before.length)return NextResponse.json({error:"Planejamento não encontrado."},{status:404});
  const saved=await db(c,"/vp_planejamentos_departamentais?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({departamento,ano,objetivo,observacoes,atualizado_por:c.session.user.id,atualizado_em:new Date().toISOString()})});
  await db(c,"/vp_planejamento_departamental_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({planejamento_id:id,ator_user_id:c.session.user.id,acao:"planejamento_editado",detalhes:{anterior:before[0],novo:{departamento,ano,objetivo,observacoes}}})});
  return NextResponse.json({plan:saved?.[0]||saved});
 }
 if(action==="item_update"){
  if(!hasModulePermission(c.access,"planejamento_departamental","editar"))return NextResponse.json({error:"Você não tem permissão para editar itens."},{status:403});
  const id=String(b.id||""),competencia=String(b.competencia||""),tipo=String(b.tipo||""),categoria=String(b.categoria||"").trim(),descricao=String(b.descricao||"").trim(),valor=Number(b.valor_previsto);
  if(!id||!/^[0-9]{4}-[0-9]{2}-01$/.test(competencia)||!["receita","despesa"].includes(tipo)||!categoria||!Number.isFinite(valor)||valor<0)return NextResponse.json({error:"Confira competência, tipo, categoria e valor."},{status:400});
  const before=await db(c,"/vp_planejamento_departamental_itens?select=id,planejamento_id,competencia,tipo,categoria,descricao,valor_previsto&id=eq."+encodeURIComponent(id));
  if(!Array.isArray(before)||!before.length)return NextResponse.json({error:"Item não encontrado."},{status:404});
  const saved=await db(c,"/vp_planejamento_departamental_itens?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({competencia,tipo,categoria,descricao,valor_previsto:valor,atualizado_em:new Date().toISOString()})});
  await db(c,"/vp_planejamento_departamental_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({planejamento_id:before[0].planejamento_id,item_id:id,ator_user_id:c.session.user.id,acao:"item_editado",detalhes:{anterior:before[0],novo:{competencia,tipo,categoria,descricao,valor_previsto:valor}}})});
  return NextResponse.json({item:saved?.[0]||saved});
 }
 if(action==="status"){if(!hasModulePermission(c.access,"planejamento_departamental","editar"))return NextResponse.json({error:"Você não tem permissão para alterar planejamentos."},{status:403});const id=String(b.id||""),status=String(b.status||"");if(!id||!["rascunho","enviado","aprovado","devolvido"].includes(status))return NextResponse.json({error:"Situação inválida."},{status:400});const saved=await db(c,"/vp_planejamentos_departamentais?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status,observacoes:String(b.observacoes||"").trim(),atualizado_por:c.session.user.id,atualizado_em:new Date().toISOString()})});await db(c,"/vp_planejamento_departamental_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({planejamento_id:id,ator_user_id:c.session.user.id,acao:"status_alterado",detalhes:{status}})});return NextResponse.json({plan:saved?.[0]||saved});}
 return NextResponse.json({error:"Ação não reconhecida."},{status:400});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível salvar."},{status:422});}}
