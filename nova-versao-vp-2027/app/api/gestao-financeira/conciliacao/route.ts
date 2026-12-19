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
      db(ctx, "/vp_reembolsos?select=id,codigo,membro_nome,descricao,valor_solicitado,valor_aprovado,data_pagamento,status&status=eq.pago&order=data_pagamento.desc&limit=500"),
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
      const links = await db(ctx, "/vp_vinculos_vendas?select=id,movimentacao_id,valor_conciliado&registro_origem_id=eq." + encodeURIComponent(sourceId) + "&status=neq.desfeito");
      const linked = Array.isArray(links) ? links : [];
      const alreadyLinked = linked.reduce((sum: number, item: any) => sum + Number(item.valor_conciliado || 0), 0);
      if (alreadyLinked + 0.009 >= Number(sale.valor)) return NextResponse.json({ error: "Esta venda já está totalmente conciliada." }, { status: 409 });
      if (linked.some((item: any) => item.movimentacao_id === movement.id)) return NextResponse.json({ error: "Esta movimentação já está vinculada a essa venda." }, { status: 409 });
      await db(ctx, "/vp_vinculos_vendas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
        movimentacao_id: movement.id, sistema_origem: "app_vendas", tabela_origem: "vendas", registro_origem_id: sale.id,
        valor_venda: Number(sale.valor), valor_conciliado: Number(movement.valor), data_venda: sale.created_at,
        descricao_venda: sale.descricao || "", categoria_venda: sale.categoria || "Outro",
        detalhes_venda: { forma_pagamento: sale.forma_pagamento, membro: sale.membro, cliente_nome: sale.cliente_nome, device_name: sale.device_name, produtos: sale.payload },
        status: "conciliado", vinculado_por: ctx.session.user.id
      }) });
      await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
        entidade: "vp_movimentacoes", entidade_id: movement.id, acao: "movimentacao_existente_vinculada_venda_totem",
        ator_user_id: ctx.session.user.id, detalhes: { source_id: sale.id, valor: Number(movement.valor), sem_criar_nova_movimentacao: true }
      }) });
      return NextResponse.json({ ok: true, movementId: movement.id, message: "Venda do Totem vinculada à movimentação existente. Nenhum lançamento financeiro novo foi criado." });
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
    if (!line || line.status !== "pendente") return NextResponse.json({ error: "Esta linha do extrato não está mais pendente." }, { status: 409 });
    const imports = await db(ctx, "/vp_importacoes_extrato?select=id,conta_id&id=eq." + encodeURIComponent(line.importacao_id) + "&limit=1");
    const imported = Array.isArray(imports) ? imports[0] : null;
    if (!imported?.conta_id) return NextResponse.json({ error: "A importação não está associada a uma conta bancária." }, { status: 409 });
    let source: any;
    if (sourceType === "reembolso") {
      const rows = await db(ctx, "/vp_reembolsos?select=id,codigo,membro_nome,descricao,valor_solicitado,valor_aprovado,data_pagamento,status&id=eq." + encodeURIComponent(sourceId) + "&limit=1");
      source = Array.isArray(rows) ? rows[0] : null;
      const amount = Number(source?.valor_aprovado ?? source?.valor_solicitado);
      if (!source || source.status !== "pago" || line.tipo !== "despesa" || Math.round(amount * 100) !== Math.round(Number(line.valor) * 100)
        || !source.data_pagamento || Math.abs(day(String(source.data_pagamento).slice(0,10)) - day(line.data_movimento)) > 2) {
        return NextResponse.json({ error: "O reembolso não corresponde mais a esta linha do extrato." }, { status: 409 });
      }
      const existing = await db(ctx, "/vp_movimentacoes?select=id&referencia_origem=eq." + encodeURIComponent(sourceId) + "&origem=eq.reembolso&limit=1");
      if (Array.isArray(existing) && existing.length) return NextResponse.json({ error: "Este reembolso já está vinculado a uma movimentação financeira." }, { status: 409 });
    } else {
      const sales = await getTotemSales();
      source = sales.find((item: any) => item.id === sourceId);
      if (!source || line.tipo !== "receita" || Math.round(Number(source.valor) * 100) !== Math.round(Number(line.valor) * 100)
        || Math.abs(day(String(source.created_at).slice(0,10)) - day(line.data_movimento)) > 2) {
        return NextResponse.json({ error: "A venda do Totem não corresponde mais a esta linha do extrato." }, { status: 409 });
      }
      const links = await db(ctx, "/vp_vinculos_vendas?select=id,valor_conciliado&registro_origem_id=eq." + encodeURIComponent(sourceId) + "&status=neq.desfeito");
      const alreadyLinked = (Array.isArray(links) ? links : []).reduce((sum: number, item: any) => sum + Number(item.valor_conciliado || 0), 0);
      if (alreadyLinked + 0.009 >= Number(source.valor)) return NextResponse.json({ error: "Esta venda já está totalmente conciliada." }, { status: 409 });
    }
    const movementRows = await db(ctx, "/vp_movimentacoes", {
      method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        conta_id: imported.conta_id, importacao_id: line.importacao_id, linha_extrato_id: line.id,
        data_movimento: line.data_movimento, descricao_bancaria: line.descricao_original,
        finalidade: sourceType === "reembolso" ? "Pagamento de reembolso #" + source.codigo + " · " + source.membro_nome : "Recebimento de venda do Totem · " + (source.descricao || source.categoria || "Venda"),
        tipo: line.tipo, valor: line.valor, categoria_id: line.categoria_id || null,
        projeto_atividade: line.projeto_atividade || null, status_identificacao: "identificada",
        status: "confirmada", origem: sourceType === "reembolso" ? "reembolso" : "venda_app",
        referencia_origem: sourceId, registrado_por: ctx.session.user.id, confirmado_por: ctx.session.user.id, confirmado_em: new Date().toISOString(),
      }),
    });
    const movement = Array.isArray(movementRows) ? movementRows[0] : null;
    if (!movement?.id) throw new Error("Não foi possível criar a movimentação vinculada.");
    if (sourceType === "venda") {
      await db(ctx, "/vp_vinculos_vendas", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          movimentacao_id: movement.id, sistema_origem: "app_vendas", tabela_origem: "vendas",
          registro_origem_id: source.id, valor_venda: Number(source.valor), valor_conciliado: Number(line.valor),
          data_venda: source.created_at, descricao_venda: source.descricao || "", categoria_venda: source.categoria || "Outro",
          detalhes_venda: { forma_pagamento: source.forma_pagamento, membro: source.membro, cliente_nome: source.cliente_nome, device_name: source.device_name, produtos: source.payload },
          status: "conciliado", vinculado_por: ctx.session.user.id,
        }),
      });
    }
    await db(ctx, "/vp_linhas_extrato?id=eq." + encodeURIComponent(line.id), {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: "vinculada", movimentacao_id: movement.id }),
    });
    await db(ctx, "/vp_financeiro_historico", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ entidade: "vp_movimentacoes", entidade_id: movement.id, acao: sourceType === "venda" ? "venda_totem_conciliada_extrato" : "reembolso_conciliado_extrato", ator_user_id: ctx.session.user.id, detalhes: { line_id: line.id, source_id: sourceId, valor: Number(line.valor) } }),
    });
    return NextResponse.json({ ok: true, movementId: movement.id, message: sourceType === "venda" ? "Venda do Totem vinculada ao extrato." : "Reembolso pago vinculado ao extrato." });
  } catch (e) {
    console.error("[financeiro][conciliacao] Falha ao vincular:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível confirmar a conciliação." }, { status: 409 });
  }
}
