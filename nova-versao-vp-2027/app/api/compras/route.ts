import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function normalizeDepartment(value:unknown){const normalized=String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");return normalized==="vp"||normalized==="vicepresidencia"?"vice-presidencia":normalized;}
async function context(){
 const {data:session}=await auth.getSession();
 if(!session?.user)return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const tr=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token();
 const token=tr.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(tr.error||!token||!apiUrl)return {response:NextResponse.json({error:"Não foi possível validar o acesso ao banco."},{status:503})};
 const [p,f]=await Promise.all([
  fetch(apiUrl+"/vp_permissoes?select=acao,permitido&modulo=eq.compras&user_id=eq."+encodeURIComponent(session.user.id),{headers:{Authorization:"Bearer "+token},cache:"no-store"}),
  fetch(apiUrl+"/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq."+encodeURIComponent(session.user.id),{headers:{Authorization:"Bearer "+token},cache:"no-store"})
 ]);
 if(!p.ok||!f.ok)return {response:NextResponse.json({error:"Não foi possível consultar as permissões."},{status:503})};
 const cp=await p.json(),fp=await f.json(),isAdmin=(session.user as {role?:string}).role==="admin";
 const allowed=(action:string)=>isAdmin||cp.some((x:{acao:string;permitido:boolean})=>x.acao===action&&x.permitido);
 const financeAllowed=(action:string)=>isAdmin||fp.some((x:{acao:string;permitido:boolean})=>x.acao===action&&x.permitido);
 if(!allowed("visualizar"))return {response:NextResponse.json({error:"Você não tem permissão para visualizar Compras e Solicitações."},{status:403})};
 return {session,token,apiUrl,allowed,financeAllowed,isAdmin};
}
async function db(c:{apiUrl:string;token:string},path:string,init:RequestInit={}){const r=await fetch(c.apiUrl+path,{...init,cache:"no-store",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json",...(init.headers||{})}});const raw=await r.text();if(!r.ok)throw new Error(raw||"Falha ao acessar Compras e Solicitações.");return raw?JSON.parse(raw):null;}
async function history(c:{apiUrl:string;token:string;session:{user:{id:string}}},id:string,acao:string,detalhes:Record<string,unknown>={}){await db(c,"/vp_compras_historico",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({solicitacao_id:id,ator_user_id:c.session.user.id,acao,detalhes})});}
export async function GET(){
 const c=await context();if("response" in c)return c.response;
 try{
  const requests=await db(c,"/vp_compras_solicitacoes?select=*&order=criado_em.desc");
  const ids=(requests||[]).map((x:{id:string})=>x.id),filter=ids.length?"&solicitacao_id=in.("+ids.join(",")+")":"";
  const [quotes,events]=ids.length?await Promise.all([db(c,"/vp_compras_orcamentos?select=*&order=valor.asc"+filter),db(c,"/vp_compras_historico?select=*&order=ocorrido_em.desc&limit=500"+filter)]):[[],[]];
  const canLinkMovement=c.financeAllowed("visualizar")&&(c.financeAllowed("conciliar")||c.financeAllowed("editar"))&&(c.allowed("editar")||c.allowed("aprovar"));
  let movements:Record<string,unknown>[]=[];
  if(canLinkMovement){
   const [linked,eventLinked]=await Promise.all([db(c,"/vp_compras_solicitacoes?select=movimentacao_id&movimentacao_id=not.is.null"),db(c,"/vp_eventos_itens?select=movimentacao_id&movimentacao_id=not.is.null")]);
   const used=new Set([...(linked||[]),...(eventLinked||[])].map((x:{movimentacao_id:string})=>x.movimentacao_id));
   const all=await db(c,"/vp_movimentacoes?select=id,data_movimento,descricao_bancaria,finalidade,valor,departamento,conta_id,status,tipo&tipo=eq.despesa&status=eq.confirmada&order=data_movimento.desc&limit=500");
   const accounts=await db(c,"/vp_contas_bancarias?select=id,nome,banco");
   const accountMap=new Map((accounts||[]).map((a:{id:string;nome:string;banco:string})=>[a.id,a]));
   movements=(all||[]).filter((m:{id:string})=>!used.has(m.id)).map((m:{conta_id:string;[k:string]:unknown})=>({...m,conta:accountMap.get(m.conta_id)||null}));
  }
  return NextResponse.json({requests:requests||[],quotes:quotes||[],history:events||[],movements,canCreate:c.allowed("cadastrar"),canEdit:c.allowed("editar"),canApprove:c.allowed("aprovar"),canLinkMovement});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível carregar as solicitações."},{status:502});}
}
export async function POST(req:NextRequest){
 const c=await context();if("response" in c)return c.response;
 try{
  const b=await req.json(),action=String(b.action||"");
  if(action==="create"){
   if(!c.allowed("cadastrar"))return NextResponse.json({error:"Você não tem permissão para cadastrar solicitações."},{status:403});
   const titulo=String(b.titulo||"").trim(),departamento=String(b.departamento||"").trim(),justificativa=String(b.justificativa||"").trim(),valor=Number(b.valor_estimado);
   if(titulo.length<3||titulo.length>180||departamento.length<2||departamento.length>120||justificativa.length<8||!Number.isFinite(valor)||valor<=0)return NextResponse.json({error:"Informe título, departamento, justificativa e valor estimado válidos."},{status:400});
   const prioridade=String(b.prioridade||"normal"),documentoUrl=String(b.documento_url||"").trim();if(!["baixa","normal","alta","urgente"].includes(prioridade))return NextResponse.json({error:"Prioridade inválida."},{status:400});if(documentoUrl&&!/^https:\/\//i.test(documentoUrl))return NextResponse.json({error:"O link do documento deve começar com https://."},{status:400});
   const planejamentoId=String(b.planejamento_id||"")||null,planejamentoItemId=String(b.planejamento_item_id||"")||null;
   if(planejamentoItemId&&!planejamentoId)return NextResponse.json({error:"Selecione o planejamento antes de escolher o item previsto."},{status:400});
   if(planejamentoId){
    const plans=await db(c,"/vp_planejamentos_departamentais?select=id,departamento&id=eq."+encodeURIComponent(planejamentoId));
    const plan=Array.isArray(plans)?plans[0]:null;
    if(!plan)return NextResponse.json({error:"Planejamento não encontrado ou sem permissão de acesso."},{status:400});
    if(normalizeDepartment(plan.departamento)!==normalizeDepartment(departamento))return NextResponse.json({error:"O departamento da solicitação deve corresponder ao planejamento selecionado."},{status:400});
    if(planejamentoItemId){const items=await db(c,"/vp_planejamento_departamental_itens?select=id,planejamento_id&id=eq."+encodeURIComponent(planejamentoItemId)+"&planejamento_id=eq."+encodeURIComponent(planejamentoId));if(!Array.isArray(items)||!items.length)return NextResponse.json({error:"O item selecionado não pertence ao planejamento informado."},{status:400});}
   }
   const row=await db(c,"/vp_compras_solicitacoes",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({titulo,descricao:String(b.descricao||"").trim(),justificativa,departamento,solicitante:String(b.solicitante||"").trim(),responsavel:String(b.responsavel||"").trim(),documento_url:documentoUrl,prioridade,data_necessidade:String(b.data_necessidade||"")||null,valor_estimado:valor,planejamento_id:planejamentoId,planejamento_item_id:planejamentoItemId,status:"enviada",criado_por:c.session.user.id,atualizado_por:c.session.user.id})});
   const created=Array.isArray(row)?row[0]:row;await history(c,created.id,"solicitacao_enviada",{codigo:created.codigo,valor_estimado:valor,departamento,planejamento_id:planejamentoId,planejamento_item_id:planejamentoItemId});return NextResponse.json({request:created});
  }
  const id=String(b.id||"");if(!id)return NextResponse.json({error:"Solicitação não identificada."},{status:400});
  if(action==="quote"){
   if(!c.allowed("cadastrar")&&!c.allowed("editar"))return NextResponse.json({error:"Sem permissão para cadastrar orçamentos."},{status:403});
   const fornecedor=String(b.fornecedor||"").trim(),valor=Number(b.valor),link=String(b.link_orcamento||"").trim();
   if(fornecedor.length<2||!Number.isFinite(valor)||valor<=0)return NextResponse.json({error:"Informe fornecedor e valor válidos."},{status:400});
   if(link&&!/^https:\/\//i.test(link))return NextResponse.json({error:"O link do orçamento deve começar com https://."},{status:400});
   const row=await db(c,"/vp_compras_orcamentos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({solicitacao_id:id,fornecedor,valor,prazo_entrega:String(b.prazo_entrega||"").trim(),link_orcamento:link,observacoes:String(b.observacoes||"").trim(),criado_por:c.session.user.id})});
   await history(c,id,"orcamento_adicionado",{fornecedor,valor});return NextResponse.json({quote:Array.isArray(row)?row[0]:row});
  }
  if(action==="status"){
   const next=String(b.status||""),approval=["aprovada","recusada","em_analise"],operational=["em_compra","pedido_realizado","recebida","cancelada"];
   if(approval.includes(next)&&!c.allowed("aprovar"))return NextResponse.json({error:"Somente a Vice-Presidência ou pessoa autorizada pode decidir a solicitação."},{status:403});
   if(operational.includes(next)&&!c.allowed("editar")&&!c.allowed("aprovar"))return NextResponse.json({error:"Você não tem permissão para atualizar a etapa da compra."},{status:403});
   if(!approval.includes(next)&&!operational.includes(next))return NextResponse.json({error:"Situação inválida."},{status:400});
   const old=await db(c,"/vp_compras_solicitacoes?select=id,status&id=eq."+encodeURIComponent(id));
   if(!Array.isArray(old)||!old.length)return NextResponse.json({error:"Solicitação não encontrada."},{status:404});
   if(["recusada","cancelada"].includes(old[0].status))return NextResponse.json({error:"Solicitação recusada ou cancelada não pode avançar."},{status:409});
   if(["em_compra","pedido_realizado","recebida"].includes(next)&&!["aprovada","em_compra","pedido_realizado","recebida"].includes(old[0].status))return NextResponse.json({error:"A solicitação precisa estar aprovada antes de avançar para compra."},{status:409});
   const payload:Record<string,unknown>={status:next,atualizado_por:c.session.user.id,atualizado_em:new Date().toISOString()};
   if(next==="aprovada"){const v=b.valor_aprovado===undefined?null:Number(b.valor_aprovado);if(v!==null&&(!Number.isFinite(v)||v<=0))return NextResponse.json({error:"Valor aprovado inválido."},{status:400});payload.valor_aprovado=v;payload.aprovado_por=c.session.user.id;payload.aprovado_em=new Date().toISOString();}
   if(b.valor_final!==undefined){const v=Number(b.valor_final);if(!Number.isFinite(v)||v<=0)return NextResponse.json({error:"Valor final inválido."},{status:400});payload.valor_final=v;}
   if(b.observacoes!==undefined)payload.observacoes=String(b.observacoes||"").trim();
   const saved=await db(c,"/vp_compras_solicitacoes?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(payload)});
   await history(c,id,"status_alterado",{de:old[0].status,para:next,valor_aprovado:payload.valor_aprovado??null,valor_final:payload.valor_final??null});return NextResponse.json({request:Array.isArray(saved)?saved[0]:saved});
  }
  if(action==="link_planning"){
   if(!c.allowed("editar")&&!c.allowed("aprovar"))return NextResponse.json({error:"Você não tem permissão para vincular a compra a um planejamento."},{status:403});
   const planningId=String(b.planejamento_id||"")||null,planningItemId=String(b.planejamento_item_id||"")||null;
   if(!planningId)return NextResponse.json({error:"Selecione um planejamento."},{status:400});
   const existing=await db(c,"/vp_compras_solicitacoes?select=id,departamento,planejamento_id&id=eq."+encodeURIComponent(id));
   if(!Array.isArray(existing)||!existing.length)return NextResponse.json({error:"Solicitação não encontrada."},{status:404});
   const plans=await db(c,"/vp_planejamentos_departamentais?select=id,departamento&id=eq."+encodeURIComponent(planningId));
   const plan=Array.isArray(plans)?plans[0]:null;
   if(!plan)return NextResponse.json({error:"Planejamento não encontrado ou sem permissão de acesso."},{status:400});
   if(normalizeDepartment(plan.departamento)!==normalizeDepartment(existing[0].departamento))return NextResponse.json({error:"O departamento do planejamento não corresponde ao da solicitação."},{status:400});
   if(planningItemId){const items=await db(c,"/vp_planejamento_departamental_itens?select=id,planejamento_id&id=eq."+encodeURIComponent(planningItemId)+"&planejamento_id=eq."+encodeURIComponent(planningId));if(!Array.isArray(items)||!items.length)return NextResponse.json({error:"O item selecionado não pertence ao planejamento informado."},{status:400});}
   const saved=await db(c,"/vp_compras_solicitacoes?id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({planejamento_id:planningId,planejamento_item_id:planningItemId,atualizado_por:c.session.user.id,atualizado_em:new Date().toISOString()})});
   await history(c,id,"planejamento_vinculado",{planejamento_id:planningId,planejamento_item_id:planningItemId});
   return NextResponse.json({request:Array.isArray(saved)?saved[0]:saved});
  }
  if(action==="link_movement"){
   if(!c.financeAllowed("visualizar")||(!c.financeAllowed("conciliar")&&!c.financeAllowed("editar"))||(!c.allowed("editar")&&!c.allowed("aprovar")))return NextResponse.json({error:"É necessária permissão de edição/aprovação em Compras e de conciliação na Gestão Financeira para vincular o pagamento."},{status:403});
   const movementId=String(b.movimentacao_id||"");if(!movementId)return NextResponse.json({error:"Selecione uma movimentação."},{status:400});
   const existing=await db(c,"/vp_compras_solicitacoes?select=id,status,departamento,valor_estimado,valor_aprovado,valor_final,movimentacao_id&id=eq."+encodeURIComponent(id));
   if(!Array.isArray(existing)||!existing.length)return NextResponse.json({error:"Solicitação não encontrada."},{status:404});
   if(existing[0].movimentacao_id)return NextResponse.json({error:"Esta solicitação já possui movimentação vinculada."},{status:409});
   const rows=await db(c,"/vp_movimentacoes?select=id,data_movimento,tipo,valor,departamento,status&id=eq."+encodeURIComponent(movementId));
   const m=Array.isArray(rows)?rows[0]:null;if(!m)return NextResponse.json({error:"Movimentação não encontrada."},{status:404});
   if(m.tipo!=="despesa"||m.status!=="confirmada")return NextResponse.json({error:"Vincule apenas uma despesa confirmada na Gestão Financeira."},{status:400});
   const usedElsewhere=await db(c,"/vp_eventos_itens?select=id&movimentacao_id=eq."+encodeURIComponent(movementId));
   if(usedElsewhere.length)return NextResponse.json({error:"Esta movimentação já está vinculada a um item de evento."},{status:409});
   if(normalizeDepartment(m.departamento)!==normalizeDepartment(existing[0].departamento))return NextResponse.json({error:"O departamento da movimentação não corresponde ao da solicitação."},{status:400});
   const expected=Number(existing[0].valor_final??existing[0].valor_aprovado??existing[0].valor_estimado);
   if(Math.abs(Number(m.valor)-expected)>0.01)return NextResponse.json({error:"O valor da movimentação não corresponde ao valor final/aprovado/estimado da solicitação. Confira os valores antes de vincular."},{status:400});
   const saved=await db(c,"/vp_compras_solicitacoes?id=eq."+encodeURIComponent(id)+"&movimentacao_id=is.null",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({movimentacao_id:movementId,atualizado_por:c.session.user.id,atualizado_em:new Date().toISOString()})});
   if(!Array.isArray(saved)||!saved.length)return NextResponse.json({error:"Não foi possível vincular. A solicitação pode já ter sido conciliada."},{status:409});
   await history(c,id,"movimentacao_financeira_vinculada",{movimentacao_id:movementId,valor:m.valor,data_movimento:m.data_movimento});return NextResponse.json({request:saved[0]});
  }
  return NextResponse.json({error:"Ação não reconhecida."},{status:400});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível salvar a solicitação."},{status:422});}
}
