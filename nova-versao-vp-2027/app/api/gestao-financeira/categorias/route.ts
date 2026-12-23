import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as any).token(), token = tokenResult.data?.token, apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [pr, pe] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await pr.json(), permissions = await pe.json();
  if (!pr.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  if (!pe.ok) return { response: NextResponse.json({ error: "Não foi possível consultar permissões." }, { status: 503 }) };
  const admin = (session.user as { role?: string }).role === "admin" || profiles[0].cargo === "vice_presidente";
  return { session, token, apiUrl, allowed: (action: string) => admin || permissions.some((p: any) => p.acao === action && p.permitido) };
}
async function db(ctx: any, path: string, init: RequestInit = {}) {
  const r = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await r.text(); if (!r.ok) throw new Error(raw || "Falha ao acessar categorias financeiras.");
  return raw ? JSON.parse(raw) : null;
}
export async function GET() {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar categorias." }, { status: 403 });
  try { return NextResponse.json({ categories: await db(ctx, "/vp_categorias_financeiras?select=id,nome,tipo,ativa,ordem&order=ativa.desc,ordem.asc,nome.asc"), canEdit: ctx.allowed("editar") }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível carregar categorias." }, { status: 502 }); }
}
export async function POST(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para cadastrar categorias." }, { status: 403 });
  try {
    const body = await request.json(), nome = typeof body.nome === "string" ? body.nome.trim() : "", tipo = body.tipo;
    if (!nome || nome.length > 80 || !["receita","despesa","ambos"].includes(tipo)) return NextResponse.json({ error: "Informe um nome de até 80 caracteres e um tipo válido." }, { status: 400 });
    const duplicate = await db(ctx, "/vp_categorias_financeiras?select=id&nome=ilike." + encodeURIComponent(nome) + "&tipo=eq." + encodeURIComponent(tipo) + "&limit=1");
    if (Array.isArray(duplicate) && duplicate.length) return NextResponse.json({ error: "Já existe uma categoria com esse nome e tipo." }, { status: 409 });
    const rows = await db(ctx, "/vp_categorias_financeiras", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ nome, tipo, ativa: true, ordem: 100 }) });
    const category = Array.isArray(rows) ? rows[0] : rows;
    return NextResponse.json({ category });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível cadastrar a categoria." }, { status: 422 }); }
}
export async function PATCH(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para editar categorias." }, { status: 403 });
  try {
    const body = await request.json(), id = typeof body.id === "string" ? body.id : "";
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    if (!id) return NextResponse.json({ error: "Categoria não identificada." }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (nome) { if (nome.length > 80) return NextResponse.json({ error: "O nome deve ter até 80 caracteres." }, { status: 400 }); patch.nome = nome; }
    if (["receita","despesa","ambos"].includes(body.tipo)) patch.tipo = body.tipo;
    if (typeof body.ativa === "boolean") patch.ativa = body.ativa;
    if (!Object.keys(patch).length) return NextResponse.json({ error: "Nenhuma alteração informada." }, { status: 400 });
    const rows = await db(ctx, "/vp_categorias_financeiras?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    const category = Array.isArray(rows) ? rows[0] : null;
    if (!category) return NextResponse.json({ error: "Categoria não encontrada." }, { status: 404 });
    return NextResponse.json({ category });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível atualizar a categoria." }, { status: 422 }); }
}
