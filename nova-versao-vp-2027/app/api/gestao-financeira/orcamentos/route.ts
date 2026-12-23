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
  const raw = await r.text(); if (!r.ok) throw new Error(raw || "Falha ao acessar o orçamento.");
  return raw ? JSON.parse(raw) : null;
}
export async function GET() {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar o orçamento." }, { status: 403 });
  try {
    const [budgets, categories, movements] = await Promise.all([
      db(ctx, "/vp_orcamentos?select=id,competencia,categoria_id,valor_previsto,justificativa,criado_em,atualizado_em&order=competencia.desc&limit=1000"),
      db(ctx, "/vp_categorias_financeiras?select=id,nome,tipo,ativa&ativa=eq.true&order=ordem.asc,nome.asc"),
      db(ctx, "/vp_movimentacoes?select=id,data_movimento,tipo,valor,categoria_id,status&status=eq.confirmada&order=data_movimento.asc&limit=10000"),
    ]);
    return NextResponse.json({ budgets: budgets || [], categories: categories || [], movements: movements || [], canEdit: ctx.allowed("editar") });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível carregar o orçamento." }, { status: 502 }); }
}
export async function POST(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para editar o orçamento." }, { status: 403 });
  try {
    const body = await request.json();
    const categoryId = typeof body.categoria_id === "string" ? body.categoria_id : "";
    const competence = typeof body.competencia === "string" ? body.competencia : "";
    const value = Number(body.valor_previsto);
    const reason = typeof body.justificativa === "string" ? body.justificativa.trim() : "";
    if (!categoryId || !/^\d{4}-\d{2}-01$/.test(competence) || !Number.isFinite(value) || value < 0) return NextResponse.json({ error: "Informe categoria, competência (primeiro dia do mês) e valor igual ou maior que zero." }, { status: 400 });
    const categories = await db(ctx, "/vp_categorias_financeiras?select=id,tipo,ativa&id=eq." + encodeURIComponent(categoryId) + "&limit=1");
    if (!Array.isArray(categories) || !categories[0]?.ativa || categories[0].tipo === "receita") return NextResponse.json({ error: "O orçamento deve usar uma categoria de despesa ativa." }, { status: 400 });
    const rows = await db(ctx, "/vp_orcamentos?on_conflict=competencia,categoria_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: JSON.stringify({ competencia: competence, categoria_id: categoryId, valor_previsto: Math.round(value * 100) / 100, justificativa: reason || null, criado_por: ctx.session.user.id, atualizado_em: new Date().toISOString() }) });
    const budget = Array.isArray(rows) ? rows[0] : rows;
    let auditWarning = false;
    if (budget?.id) {
      try { await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ entidade: "vp_orcamentos", entidade_id: budget.id, acao: "orcamento_salvo", ator_user_id: ctx.session.user.id, detalhes: { competencia: competence, categoria_id: categoryId, valor_previsto: value } }) }); }
      catch (auditError) { auditWarning = true; console.error("[financeiro][orcamento] Histórico não foi registrado:", auditError); }
    }
    return NextResponse.json({ budget, auditWarning });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível salvar o orçamento." }, { status: 422 }); }
}
