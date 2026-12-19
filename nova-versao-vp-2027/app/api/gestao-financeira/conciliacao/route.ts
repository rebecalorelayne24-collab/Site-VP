import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [pr, perm] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await pr.json(); const permissions = await perm.json();
  if (!pr.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  if (!perm.ok) return { response: NextResponse.json({ error: "Não foi possível consultar permissões." }, { status: 503 }) };
  const admin = (session.user as { role?: string }).role === "admin" || profiles[0].cargo === "vice_presidente";
  const allowed = (action: string) => admin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}
async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const r = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await r.text();
  if (!r.ok) throw new Error(raw || "Falha ao acessar a conciliação financeira.");
  return raw ? JSON.parse(raw) : null;
}
const day = (value: string) => Math.round((Date.parse(value + "T12:00:00Z")) / 86400000);

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar a conciliação." }, { status: 403 });
  try {
    const [imports, movements] = await Promise.all([
      db(ctx, "/vp_importacoes_extrato?select=id,nome_arquivo,conta_id,status,periodo_inicio,periodo_fim&status=in.(em_conferencia,parcial,confirmada)&conta_id=not.is.null&order=criado_em.desc&limit=100"),
      db(ctx, "/vp_movimentacoes?select=id,conta_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,status,origem,linha_extrato_id&origem=eq.manual&status=eq.confirmada&linha_extrato_id=is.null&order=data_movimento.desc&limit=1000"),
    ]);
    const importList = Array.isArray(imports) ? imports : [];
    const movementList = Array.isArray(movements) ? movements : [];
    const ids = importList.map((item: any) => item.id);
    let lines: any[] = [];
    if (ids.length) {
      lines = await db(ctx, "/vp_linhas_extrato?select=id,importacao_id,data_movimento,descricao_original,valor,tipo,status,movimentacao_id&importacao_id=in.(" + ids.map((id: string) => encodeURIComponent(id)).join(",") + ")&status=in.(pendente,vinculada)&order=data_movimento.asc&limit=3000");
    }
    const linkedIds = (Array.isArray(lines) ? lines : []).filter((line: any) => line.status === "vinculada" && line.movimentacao_id).map((line: any) => line.movimentacao_id);
    let linkedMovements: any[] = [];
    if (linkedIds.length) {
      linkedMovements = await db(ctx, "/vp_movimentacoes?select=id,finalidade,descricao_bancaria,valor,tipo,data_movimento,status& id=in.(" + linkedIds.map((id: string) => encodeURIComponent(id)).join(",") + ")".replace("& ", "&"));
    }
    const linkedById = new Map((Array.isArray(linkedMovements) ? linkedMovements : []).map((movement: any) => [movement.id, movement]));
    const importById = new Map(importList.map((item: any) => [item.id, item]));
    const suggestions = (Array.isArray(lines) ? lines : []).map((line: any) => {
      const imported: any = importById.get(line.importacao_id);
      const candidates = movementList
        .filter((movement: any) => movement.conta_id === imported?.conta_id && movement.tipo === line.tipo
          && Math.round(Number(movement.valor) * 100) === Math.round(Number(line.valor) * 100)
          && Math.abs(day(movement.data_movimento) - day(line.data_movimento)) <= 2)
        .map((movement: any) => ({ ...movement, differenceDays: Math.abs(day(movement.data_movimento) - day(line.data_movimento)) }))
        .sort((a: any, b: any) => a.differenceDays - b.differenceDays);
      return { line, importacao: imported, candidates, linkedMovement: line.status === "vinculada" ? linkedById.get(line.movimentacao_id) || null : null };
    });
    return NextResponse.json({ suggestions: suggestions.filter((item: any) => item.line.status === "pendente"), reconciled: suggestions.filter((item: any) => item.line.status === "vinculada"), pendingLines: suggestions.filter((item: any) => item.line.status === "pendente").length, canReconcile: ctx.allowed("editar") || ctx.allowed("conciliar") });
  } catch (e) {
    console.error("[financeiro][conciliacao] Falha ao carregar sugestões:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível carregar sugestões de conciliação." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar") && !ctx.allowed("conciliar")) return NextResponse.json({ error: "Você não tem permissão para confirmar conciliações." }, { status: 403 });
  try {
    const body = await request.json();
    const lineId = typeof body.lineId === "string" ? body.lineId : "";
    const movementId = typeof body.movementId === "string" ? body.movementId : "";
    if (!lineId || !movementId) return NextResponse.json({ error: "Selecione a linha do extrato e a movimentação correspondente." }, { status: 400 });
    const result = await db(ctx, "/rpc/vp_link_statement_line_to_manual_movement", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ p_line_id: lineId, p_movement_id: movementId, p_actor: ctx.session.user.id }),
    });
    if (!result) throw new Error("O banco não confirmou a conciliação.");
    return NextResponse.json({ ok: true, movementId: result, message: "Movimentação vinculada ao extrato. Nenhum novo lançamento foi criado." });
  } catch (e) {
    console.error("[financeiro][conciliacao] Falha ao vincular:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível confirmar a conciliação." }, { status: 409 });
  }
}
