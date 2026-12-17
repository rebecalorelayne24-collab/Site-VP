import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  const permissionsResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.reembolsos&user_id=eq." + encodeURIComponent(session.user.id), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
  const permissions = await permissionsResponse.json();
  if (!permissionsResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const role = (session.user as { role?: string }).role || "user";
  const isAdmin = role === "admin";
  const allowed = (action: string) => isAdmin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function requestData(apiUrl: string, token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const body = await response.text();
  if (!response.ok) throw new Error(body || "Falha ao acessar os dados.");
  return body ? JSON.parse(body) : null;
}

export async function GET(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Você não tem permissão para visualizar os reembolsos." }, { status: 403 });
  try {
    const month = request.nextUrl.searchParams.get("month");
    let path = "/vp_reembolsos?select=*&order=data_cadastro.desc";
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const start = month + "-01";
      const endDate = new Date(Number(month.slice(0,4)), Number(month.slice(5,7)), 1);
      const end = endDate.toISOString().slice(0,10);
      path += "&and=(data_cadastro.gte." + start + "T00:00:00-03:00,data_cadastro.lt." + end + "T00:00:00-03:00)";
    }
    const rows = await requestData(ctx.apiUrl, ctx.token, path);
    return NextResponse.json({ rows, canCreate: ctx.allowed("cadastrar"), canEdit: ctx.allowed("editar"), canApprove: ctx.allowed("aprovar") });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erro ao carregar reembolsos." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("cadastrar")) return NextResponse.json({ error: "Você não tem permissão para cadastrar reembolsos." }, { status: 403 });
  try {
    const body = await request.json();
    const membro_nome = typeof body.membro_nome === "string" ? body.membro_nome.trim() : "";
    const descricao = typeof body.descricao === "string" ? body.descricao.trim() : "";
    const valor = Number(body.valor_solicitado);
    if (!membro_nome || !descricao || !Number.isFinite(valor) || valor <= 0) return NextResponse.json({ error: "Informe membro, descrição e um valor válido." }, { status: 400 });
    const complete = Boolean(body.completo);
    const row = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos", {
      method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ membro_nome, membro_email: body.membro_email || null, descricao, valor_solicitado: valor, data_despesa: body.data_despesa || null, observacoes: body.observacoes || null, status: complete ? "completo" : "pendente_complemento", data_completo: complete ? new Date().toISOString() : null, cadastrado_por: ctx.session.user.id }),
    });
    const created = Array.isArray(row) ? row[0] : row;
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: created.id, ator_user_id: ctx.session.user.id, acao: "reembolso_cadastrado", detalhes: { status: created.status } }) });
    return NextResponse.json({ row: created });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível cadastrar." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const action = body.action;
    if (!id) return NextResponse.json({ error: "Reembolso inválido." }, { status: 400 });
    const approveAction = action === "aprovar" || action === "recusar";
    if (approveAction ? !ctx.allowed("aprovar") : !ctx.allowed("editar")) return NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 });
    let patch: Record<string, unknown> = {};
    let audit = action;
    if (action === "marcar_completo") patch = { status: "completo", data_completo: new Date().toISOString() };
    else if (action === "aprovar") {
      const amount = Number(body.valor_aprovado);
      if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Informe o valor aprovado." }, { status: 400 });
      patch = { status: "aprovado", valor_aprovado: amount, data_decisao: new Date().toISOString(), decisao_por: ctx.session.user.id, justificativa_decisao: body.justificativa || null };
    } else if (action === "recusar") {
      const reason = typeof body.justificativa === "string" ? body.justificativa.trim() : "";
      if (!reason) return NextResponse.json({ error: "Informe o motivo da recusa." }, { status: 400 });
      patch = { status: "recusado", data_decisao: new Date().toISOString(), decisao_por: ctx.session.user.id, justificativa_decisao: reason };
    } else if (action === "pagar") {
      patch = { status: "pago", data_pagamento: new Date().toISOString(), pago_por: ctx.session.user.id, comprovante_drive_file_id: body.drive_file_id || null, comprovante_drive_url: body.drive_url || null };
    } else return NextResponse.json({ error: "Ação não reconhecida." }, { status: 400 });
    const rows = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    if (!Array.isArray(rows) || !rows[0]) return NextResponse.json({ error: "Reembolso não encontrado." }, { status: 404 });
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: id, ator_user_id: ctx.session.user.id, acao: "reembolso_" + audit, detalhes: patch }) });
    return NextResponse.json({ row: rows[0] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar." }, { status: 500 });
  }
}
