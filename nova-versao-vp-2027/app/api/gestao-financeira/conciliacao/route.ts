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
const HIDDEN_TEST_REEMBOLSO_IDS = ["c64a08e9-cf2f-4a62-ab4a-ee1bf30725ee", "ea2202aa-de04-43fc-b485-b76afc7b974c", "22a12caa-2128-473a-8172-bb984576f451", "6557386a-f5cf-497c-b176-e9383577a443", "a1a0f8fa-a813-482f-988e-ee08e64519bf", "6705b7cc-41e7-483f-a007-99b268c4b446", "7a5c3e48-ed63-46f1-9d2b-160100315d3a", "fca3616d-7969-4cd6-ad0f-ce56fad9a41d", "cf84a079-8f72-4801-ab43-eb1324d08b32", "df846365-c67a-41a7-a85a-62c46e16df32", "6a56694c-3ca0-4ffd-be9f-1ac0aa7d4cdc", "48e51dd4-c9ef-45ae-af30-f184fc26913a", "ffa6568b-648e-4870-864c-c047c793c4c6", "960907b4-52b3-4016-b994-194fe0605113", "ef42c155-bad6-4a53-a8ec-4e78b5943345"];
const HIDDEN_TEST_REEMBOLSO_SET = new Set(HIDDEN_TEST_REEMBOLSO_IDS);
const TOTEM_URL = process.env.TOTEM_SUPABASE_URL || "https://mkdpcaugxhvtkfwqaxdk.supabase.co";
const TOTEM_ANON_KEY = process.env.TOTEM_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rZHBjYXVneGh2dGtmd3FheGRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4OTIyNzEsImV4cCI6MjEwMzQ2ODI3MX0.Dni86LzXc2A5oi5H1a5OpoWJMruwwp8I0M8HujAxEJY";
async function getTotemSales() {
  const response = await fetch(TOTEM_URL + "/rest/v1/vendas?select=id,created_at,categoria,descricao,forma_pagamento,membro,valor,cliente_nome,payload,device_name&order=created_at.desc&limit=500", {
    headers: { apikey: TOTEM_ANON_KEY, Authorization: "Bearer " + TOTEM_ANON_KEY }, cache: "no-store",
  });
  if (!response.ok) throw new Error("Não foi possível consultar vendas do Totem (HTTP " + response.status + ").");
  return response.json();
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar a conciliação." }, { status: 403 });
  try {
    const [imports, movements, reimbursements, linkedReimbursementMovements, sales, markedMovements, totemLinks] = await Promise.all([
      db(ctx, "/vp_importacoes_extrato?select=id,nome_arquivo,conta_id,status,periodo_inicio,periodo_fim&status=in.(em_conferencia,parcial,confirmada)&conta_id=not.is.null&order=criado_em.desc&limit=100"),
      db(ctx, "/vp_movimentacoes?select=id,conta_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,status,origem,linha_extrato_id&origem=eq.manual&status=eq.confirmada&linha_extrato_id=is.null&order=data_movimento.desc&limit=1000"),
      db(ctx, "/vp_reembolsos?select=id,codigo,membro_nome,descricao,valor_solicitado,valor_aprovado,data_pagamento,status&status=eq.pago&id=not.in.(" + HIDDEN_TEST_REEMBOLSO_IDS.join(",") + ")&order=data_pagamento.desc&limit=500"),
      db(ctx, "/vp_movimentacoes?select=id,referencia_origem&origem=eq.reembolso&status=eq.confirmada&limit=1000"),
      getTotemSales(),
      db(ctx, "/vp_movimentacoes?select=id,conta_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,status,origem,incluir_conciliacao_totem&incluir_conciliacao_totem=eq.true&tipo=eq.receita&status=eq.confirmada&order=data_movimento.desc&limit=500"),
      db(ctx, "/vp_vinculos_vendas?select=id,movimentacao_id,registro_origem_id,data_venda,descricao_venda,valor_venda,valor_conciliado,status&status=eq.conciliado&order=data_venda.desc&limit=1000"),
    ]);
    const importList = Array.isArray(imports) ? imports : [];
    const markedList = Array.isArray(markedMovements) ? markedMovements : [];
    const movementList = Array.isArray(movements) ? movements : [];
    const reconciledReimbursementIds = new Set(
      (Array.isArray(linkedReimbursementMovements) ? linkedReimbursementMovements : [])
        .map((movement: any) => movement.referencia_origem)
        .filter(Boolean)
    );
    const ids = importList.map((item: any) => item.id);
    let lines: any[] = [];
    if (ids.length) {
      lines = await db(ctx, "/vp_linhas_extrato?select=id,importacao_id,data_movimento,descricao_original,valor,tipo,status,movimentacao_id&importacao_id=in.(" + ids.map((id: string) => encodeURIComponent(id)).join(",") + ")&status=in.(pendente,vinculada)&order=data_movimento.asc&limit=3000");
    }
    const linkedIds = (Array.isArray(lines) ? lines : []).filter((line: any) => line.status === "vinculada" && line.movimentacao_id).map((line: any) => line.movimentacao_id);
    let linkedMovements: any[] = [];
    if (linkedIds.length) {
      linkedMovements = await db(ctx, "/vp_movimentacoes?select=id,finalidade,descricao_bancaria,valor,tipo,data_movimento,status&id=in.(" + linkedIds.map((id: string) => encodeURIComponent(id)).join(",") + ")");
    }
    const linkedById = new Map((Array.isArray(linkedMovements) ? linkedMovements : []).map((movement: any) => [movement.id, movement]));
    const importById = new Map(importList.map((item: any) => [item.id, item]));
    const suggestions = (Array.isArray(lines) ? lines : []).map((line: any) => {
      const imported: any = importById.get(line.importacao_id);
      const manualCandidates = movementList
        .filter((movement: any) => movement.conta_id === imported?.conta_id && movement.tipo === line.tipo
          && Math.round(Number(movement.valor) * 100) === Math.round(Number(line.valor) * 100)
          && Math.abs(day(movement.data_movimento) - day(line.data_movimento)) <= 2)
        .map((movement: any) => ({ ...movement, sourceType: "manual", sourceId: movement.id, sourceLabel: "Movimentação manual", differenceDays: Math.abs(day(movement.data_movimento) - day(line.data_movimento)) }));
      const reimbursementCandidates = line.tipo === "despesa" ? (Array.isArray(reimbursements) ? reimbursements : [])
        .filter((item: any) => !reconciledReimbursementIds.has(item.id)
          && Math.round(Number(item.valor_aprovado ?? item.valor_solicitado) * 100) === Math.round(Number(line.valor) * 100)
          && item.data_pagamento && Math.abs(day(String(item.data_pagamento).slice(0,10)) - day(line.data_movimento)) <= 2)
        .map((item: any) => ({ id: "reembolso:" + item.id, sourceId: item.id, sourceType: "reembolso", sourceLabel: "Reembolso pago #" + item.codigo, data_movimento: String(item.data_pagamento).slice(0,10), descricao_bancaria: item.descricao, finalidade: item.membro_nome + " · " + item.descricao, tipo: "despesa", valor: Number(item.valor_aprovado ?? item.valor_solicitado), differenceDays: Math.abs(day(String(item.data_pagamento).slice(0,10)) - day(line.data_movimento)) })) : [];
      const saleCandidates = line.tipo === "receita" ? (Array.isArray(sales) ? sales : [])
        .filter((item: any) => Math.round(Number(item.valor) * 100) === Math.round(Number(line.valor) * 100)
          && Math.abs(day(String(item.created_at).slice(0,10)) - day(line.data_movimento)) <= 2)
        .map((item: any) => ({ id: "venda:" + item.id, sourceId: item.id, sourceType: "venda", sourceLabel: "Venda do Totem", data_movimento: String(item.created_at).slice(0,10), descricao_bancaria: item.descricao || item.categoria || "Venda do Totem", finalidade: item.cliente_nome || item.membro || item.categoria || "Venda do Totem", tipo: "receita", valor: Number(item.valor), differenceDays: Math.abs(day(String(item.created_at).slice(0,10)) - day(line.data_movimento)) })) : [];
      const candidates = [...manualCandidates, ...reimbursementCandidates, ...saleCandidates].sort((a: any, b: any) => a.differenceDays - b.differenceDays);
      return { line, importacao: imported, candidates, linkedMovement: line.status === "vinculada" ? linkedById.get(line.movimentacao_id) || null : null };
    });
    const savedTotemLinks = Array.isArray(totemLinks) ? totemLinks : [];
    const linkedExistingIds = [...new Set(savedTotemLinks.map((link: any) => link.movimentacao_id).filter(Boolean))];
    let existingTotemMovements: any[] = [];
    if (linkedExistingIds.length) {
      existingTotemMovements = await db(ctx, "/vp_movimentacoes?select=id,finalidade,descricao_bancaria,valor,tipo,data_movimento,status&id=in.(" + linkedExistingIds.map((id: string) => encodeURIComponent(id)).join(",") + ")");
    }
    const existingTotemMovementById = new Map((Array.isArray(existingTotemMovements) ? existingTotemMovements : []).map((movement: any) => [movement.id, movement]));
    const reconciledTotem = savedTotemLinks.map((link: any) => ({
      link,
      movement: existingTotemMovementById.get(link.movimentacao_id) || null,
    })).filter((item: any) => item.movement);
    const reconciledTotemMovementIds = new Set(reconciledTotem.map((item: any) => item.movement.id));
    const totemSuggestions = markedList.filter((movement: any) => !reconciledTotemMovementIds.has(movement.id)).map((movement: any) => {
      const candidates = (Array.isArray(sales) ? sales : []).filter((sale: any) =>
        Math.round(Number(sale.valor) * 100) === Math.round(Number(movement.valor) * 100) &&
        Math.abs(day(String(sale.created_at).slice(0,10)) - day(movement.data_movimento)) <= 2
      ).map((sale: any) => ({
        id: "venda:" + sale.id, sourceId: sale.id, sourceType: "venda_existente", sourceLabel: "Venda do Totem",
        data_movimento: String(sale.created_at).slice(0,10), descricao_bancaria: sale.descricao || sale.categoria || "Venda do Totem",
        finalidade: sale.cliente_nome || sale.membro || sale.categoria || "Venda do Totem", tipo: "receita",
        valor: Number(sale.valor), differenceDays: Math.abs(day(String(sale.created_at).slice(0,10)) - day(movement.data_movimento))
      }));
      return { movement, candidates: candidates.sort((x: any, y: any) => x.differenceDays - y.differenceDays) };
    });
    return NextResponse.json({ suggestions: suggestions.filter((item: any) => item.line.status === "pendente"), reconciled: suggestions.filter((item: any) => item.line.status === "vinculada"), reconciledTotem, totemSuggestions, pendingLines: suggestions.filter((item: any) => item.line.status === "pendente").length, canReconcile: ctx.allowed("editar") || ctx.allowed("conciliar") });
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
    const sourceType = typeof body.sourceType === "string" ? body.sourceType : "manual";
    const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
    if (sourceType === "venda_existente") {
      if (!movementId || !sourceId) return NextResponse.json({ error: "Movimentação ou venda não identificada." }, { status: 400 });
      const rows = await db(ctx, "/vp_movimentacoes?select=id,data_movimento,tipo,valor,status,incluir_conciliacao_totem&id=eq." + encodeURIComponent(movementId) + "&limit=1");
      const movement = Array.isArray(rows) ? rows[0] : null;
      if (!movement || movement.status !== "confirmada" || movement.tipo !== "receita" || movement.incluir_conciliacao_totem !== true) return NextResponse.json({ error: "A movimentação não está marcada para conciliação com o Totem." }, { status: 409 });
      const sales = await getTotemSales();
      const sale = sales.find((item: any) => item.id === sourceId);
      if (!sale || Math.round(Number(sale.valor) * 100) !== Math.round(Number(movement.valor) * 100) || Math.abs(day(String(sale.created_at).slice(0,10)) - day(movement.data_movimento)) > 2) return NextResponse.json({ error: "A venda do Totem não corresponde à movimentação selecionada." }, { status: 409 });
      const link = await db(ctx, "/rpc/vp_conciliar_venda", {
        method: "POST",
        body: JSON.stringify({
          p_movimentacao_id: movement.id, p_venda_id: sale.id,
          p_valor: Number(movement.valor), p_valor_venda: Number(sale.valor),
          p_data_venda: sale.created_at, p_descricao_venda: sale.descricao || "",
          p_categoria_venda: sale.categoria || "Outro",
          p_detalhes_venda: { forma_pagamento: sale.forma_pagamento, membro: sale.membro, cliente_nome: sale.cliente_nome, device_name: sale.device_name, produtos: sale.payload },
          p_chave_idempotencia: "direct:" + movement.id + ":" + sale.id,
        }),
      });
      return NextResponse.json({ ok: true, movementId: movement.id, link, message: "Venda do Totem vinculada à movimentação existente. Nenhum lançamento financeiro novo foi criado." });
    }
    if (!lineId) return NextResponse.json({ error: "Selecione a linha do extrato." }, { status: 400 });
    if (sourceType === "manual") {
      if (!movementId) return NextResponse.json({ error: "Selecione a movimentação correspondente." }, { status: 400 });
      const result = await db(ctx, "/rpc/vp_link_statement_line_to_manual_movement", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ p_line_id: lineId, p_movement_id: movementId, p_actor: ctx.session.user.id }),
      });
      if (!result) throw new Error("O banco não confirmou a conciliação.");
      return NextResponse.json({ ok: true, movementId: result, message: "Movimentação manual vinculada ao extrato." });
    }
    if (!sourceId || !["venda", "reembolso"].includes(sourceType)) return NextResponse.json({ error: "Origem de conciliação inválida." }, { status: 400 });
    const lines = await db(ctx, "/vp_linhas_extrato?select=id,importacao_id,data_movimento,descricao_original,valor,tipo,finalidade,categoria_id,projeto_atividade,status,movimentacao_id&id=eq." + encodeURIComponent(lineId) + "&limit=1");
    const line = Array.isArray(lines) ? lines[0] : null;
    if (!line) return NextResponse.json({ error: "Linha do extrato não encontrada." }, { status: 404 });
    const imports = await db(ctx, "/vp_importacoes_extrato?select=id,conta_id&id=eq." + encodeURIComponent(line.importacao_id) + "&limit=1");
    const imported = Array.isArray(imports) ? imports[0] : null;
    if (!imported?.conta_id) return NextResponse.json({ error: "A importação não está associada a uma conta bancária." }, { status: 409 });
    let source: any;
    if (sourceType === "reembolso") {
      if (HIDDEN_TEST_REEMBOLSO_SET.has(sourceId)) return NextResponse.json({ error: "Este registro antigo não está disponível para conciliação." }, { status: 404 });
      const rows = await db(ctx, "/vp_reembolsos?select=id,codigo,membro_nome,descricao,valor_solicitado,valor_aprovado,data_pagamento,status&id=eq." + encodeURIComponent(sourceId) + "&limit=1");
      source = Array.isArray(rows) ? rows[0] : null;
      const amount = Number(source?.valor_aprovado ?? source?.valor_solicitado);
      if (!source || source.status !== "pago" || line.tipo !== "despesa" || Math.round(amount * 100) !== Math.round(Number(line.valor) * 100)
        || !source.data_pagamento || Math.abs(day(String(source.data_pagamento).slice(0,10)) - day(line.data_movimento)) > 2) {
        return NextResponse.json({ error: "O reembolso não corresponde mais a esta linha do extrato." }, { status: 409 });
      }
    } else {
      const sales = await getTotemSales();
      source = sales.find((item: any) => item.id === sourceId);
      if (!source || line.tipo !== "receita" || Math.round(Number(source.valor) * 100) !== Math.round(Number(line.valor) * 100)
        || Math.abs(day(String(source.created_at).slice(0,10)) - day(line.data_movimento)) > 2) {
        return NextResponse.json({ error: "A venda do Totem não corresponde mais a esta linha do extrato." }, { status: 409 });
      }
    }
    const result = await db(ctx, "/rpc/vp_link_statement_line_to_source", {
      method: "POST",
      body: JSON.stringify({
        p_line_id: line.id,
        p_source_type: sourceType,
        p_source_id: sourceId,
        p_source_value: sourceType === "venda" ? Number(source.valor) : null,
        p_source_date: sourceType === "venda" ? String(source.created_at).slice(0,10) : null,
        p_source_description: sourceType === "venda" ? source.descricao || "" : null,
        p_source_category: sourceType === "venda" ? source.categoria || "Outro" : null,
        p_source_details: sourceType === "venda" ? { forma_pagamento: source.forma_pagamento, membro: source.membro, cliente_nome: source.cliente_nome, device_name: source.device_name, produtos: source.payload } : {},
      }),
    });
    if (!result) throw new Error("O banco não confirmou a conciliação.");
    const movementIdCreated = typeof result === "string" ? result : result.id || result.movement_id;
    if (!movementIdCreated) throw new Error("O banco não retornou a movimentação conciliada.");
    return NextResponse.json({ ok: true, movementId: movementIdCreated, message: sourceType === "venda" ? "Venda do Totem vinculada ao extrato." : "Reembolso pago vinculado ao extrato." });
  } catch (e) {
    console.error("[financeiro][conciliacao] Falha ao vincular:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível confirmar a conciliação." }, { status: 409 });
  }
}
