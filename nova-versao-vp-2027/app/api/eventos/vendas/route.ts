import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime="nodejs";
async function context(){
 const {data:s}=await auth.getSession();if(!s?.user)return {response:NextResponse.json({error:"Sessão expirada."},{status:401})};
 const t=await (auth as unknown as {token:()=>Promise<{data?:{token?:string}|null;error?:unknown}>}).token(),token=t.data?.token,apiUrl=process.env.NEON_DATA_API_URL;
 if(t.error||!token||!apiUrl)return {response:NextResponse.json({error:"Não foi possível validar a sessão."},{status:503})};
 const h={Authorization:"Bearer "+token};
 const [pr,pm]=await Promise.all([fetch(apiUrl+"/vp_perfis?select=status,cargo&user_id=eq."+encodeURIComponent(s.user.id),{headers:h,cache:"no-store"}),fetch(apiUrl+"/vp_permissoes?select=acao,permitido&modulo=eq.eventos&user_id=eq."+encodeURIComponent(s.user.id),{headers:h,cache:"no-store"})]);
 const p=await pr.json(),perms=await pm.json();
 if(!pr.ok||!p?.[0]||p[0].status!=="ativo"||!["vice_presidente","assessora"].includes(p[0].cargo))return {response:NextResponse.json({error:"Acesso exclusivo à VP."},{status:403})};
 if(!pm.ok)return {response:NextResponse.json({error:"Falha ao consultar permissões."},{status:503})};
 if(p[0].cargo!=="vice_presidente"&&(s.user as {role?:string}).role!=="admin"&&!perms.some((x:{acao:string;permitido:boolean})=>x.acao==="cadastrar"&&x.permitido))return {response:NextResponse.json({error:"Você não tem permissão para cadastrar vendas."},{status:403})};
 return {s,token,apiUrl};
}
export async function POST(req:NextRequest){
 const c=await context();if("response"in c)return c.response;
 try{const b=await req.json(),produto=String(b.produto||"").trim(),evento_id=String(b.evento_id||"").trim(),quantidade=Number(b.quantidade),valor_unitario=Number(b.valor_unitario);
 if(!evento_id||!produto||!Number.isFinite(quantidade)||quantidade<=0||!Number.isFinite(valor_unitario)||valor_unitario<0)return NextResponse.json({error:"Informe produto, quantidade positiva e preço unitário válido."},{status:400});
 const h={Authorization:"Bearer "+c.token,"Content-Type":"application/json"};
 const ev=await fetch(c.apiUrl+"/vp_eventos?select=id&id=eq."+encodeURIComponent(evento_id)+"&limit=1",{headers:h,cache:"no-store"});if(!ev.ok||!(await ev.json()).length)return NextResponse.json({error:"Evento não encontrado."},{status:404});
 const r=await fetch(c.apiUrl+"/vp_eventos_vendas",{method:"POST",headers:{...h,Prefer:"return=representation"},body:JSON.stringify({evento_id,produto,quantidade,valor_unitario,data_venda:b.data_venda||null,observacoes:String(b.observacoes||"").trim()||null,criado_por:c.s.user.id})});
 const raw=await r.text();if(!r.ok)throw new Error(raw||"Falha ao registrar a venda.");
 const row=JSON.parse(raw);return NextResponse.json({sale:Array.isArray(row)?row[0]:row});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Não foi possível registrar a venda."},{status:422});}
}
