import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { session: any; token: string; apiUrl: string; allowed: (action: string) => boolean };
async function context(): Promise<Ctx | { response: NextResponse }> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as any).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [pr, pe] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await pr.json(), permissions = await pe.json();
  if (!pr.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  if (!pe.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const admin = (session.user as { role?: string }).role === "admin" || profiles[0].cargo === "vice_presidente";
  return { session, token, apiUrl, allowed: (action: string) => admin || permissions.some((p: any) => p.acao === action && p.permitido) };
}
async function db(ctx: Ctx, path: string, init: RequestInit = {}) {
  const r = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await r.text();
  if (!r.ok) throw new Error(raw || "Falha ao acessar os dados financeiros.");
  return raw ? JSON.parse(raw) : null;
}
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";
const allowedTypes = ["reserva_seguranca", "reserva_gestao_seguinte", "desenvolvimento", "reserva_evento", "outro"];
const mandatory = (fund: any) => fund?.obrigatoria === true;

async function loadSnapshot(ctx: Ctx) {
  const [accounts, funds, allocations, movements, categories, budgets] = await Promise.all([
    db(ctx, "/vp_contas_bancarias?select=id,nome,banco,saldo_inicial,data_saldo_inicial,ativa&order=nome.asc"),
    db(ctx, "/vp_fundos?select=id,codigo,nome,tipo,meta_valor,percentual_excedente,obrigatoria,ativo&order=codigo.asc"),
    db(ctx, "/vp_fundo_destinacoes?select=id,fundo_id,conta_origem_id,conta_destino_id,movimentacao_id,movimentacao_destino_id,valor,data_destinacao,natureza,justificativa,chave_idempotencia,registrado_por&order=data_destinacao.asc&limit=10000"),
    db(ctx, "/vp_movimentacoes?select=id,conta_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,status,origem&status=eq.confirmada&order=data_movimento.asc&limit=10000"),
    db(ctx, "/vp_categorias_financeiras?select=id,nome,tipo,ativa&ativa=eq.true&order=ordem.asc,nome.asc"),
    db(ctx, "/vp_orcamentos?select=id,competencia,categoria_id,valor_previsto,justificativa&order=competencia.desc&limit=1000"),
  ]);
  const accountRows = (accounts || []).map((a: any) => {
    const baseDate = a.data_saldo_inicial || "0001-01-01";
    const relevant = (movements || []).filter((m: any) => m.conta_id === a.id && m.data_movimento >= baseDate);
    const balance = round(Number(a.saldo_inicial || 0) + relevant.reduce((sum: number, m: any) => sum + (m.tipo === "receita" ? 1 : -1) * Number(m.valor || 0), 0));
    return { ...a, saldo_atual: balance };
  });
  const fundBalances = new Map<string, number>();
  const accountReserved = new Map<string, number>();
  for (const row of allocations || []) {
    const amount = Number(row.valor || 0);
    const sign = row.natureza === "utilizacao" ? -1 : row.natureza === "transferencia_real" ? 0 : 1;
    fundBalances.set(row.fundo_id, round((fundBalances.get(row.fundo_id) || 0) + sign * amount));
    if (row.natureza === "transferencia_real") {
      accountReserved.set(row.conta_origem_id, round((accountReserved.get(row.conta_origem_id) || 0) - amount));
      if (row.conta_destino_id) accountReserved.set(row.conta_destino_id, round((accountReserved.get(row.conta_destino_id) || 0) + amount));
    } else {
      accountReserved.set(row.conta_origem_id, round((accountReserved.get(row.conta_origem_id) || 0) + sign * amount));
    }
  }
  const fundsWithBalance = (funds || []).map((f: any) => ({ ...f, saldo_atual: round(fundBalances.get(f.id) || 0) }));
  const totalCash = round(accountRows.reduce((sum: number, a: any) => sum + Number(a.saldo_atual), 0));
  const mandatoryTarget = round(fundsWithBalance.filter((f: any) => mandatory(f)).reduce((sum: number, f: any) => sum + Math.max(0, Number(f.meta_valor || 0)), 0));
  const mandatoryRecorded = round(fundsWithBalance.filter((f: any) => mandatory(f)).reduce((sum: number, f: any) => sum + Math.max(0, Number(f.saldo_atual || 0)), 0));
  const optionalReserved = round(fundsWithBalance.filter((f: any) => !mandatory(f)).reduce((sum: number, f: any) => sum + Math.max(0, Number(f.saldo_atual || 0)), 0));
  const availableForAllocation = round(Math.max(0, totalCash - mandatoryTarget - optionalReserved));
  const development = fundsWithBalance.find((f: any) => f.tipo === "desenvolvimento" && f.ativo);
  const otherOptional = round(fundsWithBalance.filter((f: any) => !mandatory(f) && f.tipo !== "desenvolvimento").reduce((sum: number, f: any) => sum + Math.max(0, Number(f.saldo_atual || 0)), 0));
  const developmentBase = Math.max(0, totalCash - mandatoryTarget - otherOptional);
  const developmentTarget = development ? round(developmentBase * Number(development.percentual_excedente || 0) / 100) : 0;
  const developmentSuggestion = development ? round(Math.min(availableForAllocation, Math.max(0, developmentTarget - Number(development.saldo_atual || 0)))) : 0;
  const accountsWithAvailability = accountRows.map((a: any) => ({ ...a, reservado_no_fundo: round(accountReserved.get(a.id) || 0), disponivel_para_destinacao: round(Math.max(0, Number(a.saldo_atual) - Number(accountReserved.get(a.id) || 0))) }));
  return {
    accounts: accountsWithAvailability, funds: fundsWithBalance, allocations: allocations || [], movements: movements || [],
    categories: categories || [], budgets: budgets || [],
    summary: { saldoBancarioConsolidado: totalCash, reservaObrigatoriaAlvo: mandatoryTarget, reservaObrigatoriaRegistrada: mandatoryRecorded, lacunaReservasObrigatorias: round(Math.max(0, mandatoryTarget - mandatoryRecorded)), excedenteLivre: availableForAllocation, sugestaoDesenvolvimento: developmentSuggestion, percentualDesenvolvimento: development?.percentual_excedente == null ? null : Number(development.percentual_excedente) },
  };
}

export async function GET() {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar reservas e fundos." }, { status: 403 });
  try { return NextResponse.json(await loadSnapshot(ctx)); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível carregar reservas e fundos." }, { status: 502 }); }
}

export async function POST(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para alterar reservas e fundos." }, { status: 403 });
  try {
    const body = await request.json();
    const action = clean(body.action);
    if (action === "createFund") {
      const codigo = clean(body.codigo).toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 32);
      const nome = clean(body.nome), tipo = clean(body.tipo);
      const meta = body.meta_valor === "" || body.meta_valor == null ? null : Number(body.meta_valor);
      const pct = body.percentual_excedente === "" || body.percentual_excedente == null ? null : Number(body.percentual_excedente);
      const obrigatoria = body.obrigatoria === true;
      if (!codigo || !nome || !allowedTypes.includes(tipo)) return NextResponse.json({ error: "Informe código, nome e tipo de fundo válidos." }, { status: 400 });
      if (meta !== null && (!Number.isFinite(meta) || meta < 0)) return NextResponse.json({ error: "A meta deve ser um valor igual ou maior que zero." }, { status: 400 });
      if (obrigatoria && meta === null) return NextResponse.json({ error: "Uma reserva obrigatória precisa ter uma meta definida." }, { status: 400 });
      if (tipo === "desenvolvimento") { const existingDevelopment = await db(ctx, "/vp_fundos?select=id&tipo=eq.desenvolvimento&limit=1"); if (Array.isArray(existingDevelopment) && existingDevelopment.length) return NextResponse.json({ error: "Já existe um Fundo de Desenvolvimento ativo. Edite o fundo existente." }, { status: 409 }); }
      if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) return NextResponse.json({ error: "O percentual deve estar entre 0 e 100%." }, { status: 400 });
      const rows = await db(ctx, "/vp_fundos", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ codigo, nome, tipo, meta_valor: meta, percentual_excedente: pct, obrigatoria, ativo: true }) });
      const fund = Array.isArray(rows) ? rows[0] : rows;
      let auditWarning = false;
      try { await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ entidade: "vp_fundos", entidade_id: fund.id, acao: "fundo_cadastrado", ator_user_id: ctx.session.user.id, detalhes: { codigo, nome, tipo, meta_valor: meta, percentual_excedente: pct, obrigatoria } }) }); }
      catch (auditError) { auditWarning = true; console.error("[financeiro][fundos] Histórico de cadastro não foi registrado:", auditError); }
      return NextResponse.json({ fund, auditWarning });
    }
    if (action !== "destination") return NextResponse.json({ error: "Ação financeira não reconhecida." }, { status: 400 });

    const fundId = clean(body.fundo_id), accountId = clean(body.conta_origem_id), nature = clean(body.natureza);
    const amount = round(Number(body.valor)), reason = clean(body.justificativa);
    const date = clean(body.data_destinacao) || new Date().toISOString().slice(0, 10);
    const key = clean(body.chave_idempotencia);
    if (!fundId || !accountId || !["destinacao_contabil", "transferencia_real", "utilizacao", "recomposicao"].includes(nature) || !Number.isFinite(amount) || amount <= 0 || !reason || reason.length > 500 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !key) {
      return NextResponse.json({ error: "Informe fundo, conta, natureza, valor positivo, data, justificativa e chave de confirmação." }, { status: 400 });
    }
    const prior = await db(ctx, "/vp_fundo_destinacoes?select=id,fundo_id,valor,natureza,chave_idempotencia&chave_idempotencia=eq." + encodeURIComponent(key) + "&limit=1");
    if (Array.isArray(prior) && prior[0]) return NextResponse.json({ allocation: prior[0], alreadyRecorded: true });

    const snapshot = await loadSnapshot(ctx);
    const fund = snapshot.funds.find((f: any) => f.id === fundId && f.ativo);
    const account = snapshot.accounts.find((a: any) => a.id === accountId && a.ativa);
    if (!fund || !account) return NextResponse.json({ error: "Selecione um fundo e uma conta ativos." }, { status: 400 });

    let destinationAccountId: string | null = null, sourceMovementId: string | null = null, destinationMovementId: string | null = null;
    if (nature === "utilizacao") {
      sourceMovementId = clean(body.movimentacao_id);
      const rows = sourceMovementId ? await db(ctx, "/vp_movimentacoes?select=id,conta_id,tipo,valor,status,data_movimento&id=eq." + encodeURIComponent(sourceMovementId) + "&limit=1") : [];
      const movement = Array.isArray(rows) ? rows[0] : null;
      const heldInSelectedAccount = (snapshot.allocations || []).reduce((sum: number, row: any) => {
        if (row.fundo_id !== fundId) return sum;
        if (row.natureza === "transferencia_real" && row.conta_destino_id === accountId) return sum + Number(row.valor);
        if (row.natureza === "transferencia_real" && row.conta_origem_id === accountId) return sum - Number(row.valor);
        if (row.natureza === "utilizacao" && row.conta_origem_id === accountId) return sum - Number(row.valor);
        if (row.natureza !== "transferencia_real" && row.conta_origem_id === accountId) return sum + Number(row.valor);
        return sum;
      }, 0);
      if (!movement || movement.status !== "confirmada" || movement.tipo !== "despesa" || amount > Number(movement.valor) + 0.009 || amount > Number(fund?.saldo_atual || 0) + 0.009 || amount > heldInSelectedAccount + 0.009) {
        return NextResponse.json({ error: "Para registrar uma utilização, vincule uma despesa confirmada, respeite o saldo do fundo e selecione uma conta onde esse fundo tenha valor reservado." }, { status: 409 });
      }
    } else if (nature === "transferencia_real") {
      sourceMovementId = clean(body.movimentacao_id); destinationMovementId = clean(body.movimentacao_destino_id);
      const destinationRows = await db(ctx, "/vp_movimentacoes?select=id,conta_id,tipo,valor,status,data_movimento&id=eq." + encodeURIComponent(destinationMovementId) + "&limit=1");
      const sourceRows = await db(ctx, "/vp_movimentacoes?select=id,conta_id,tipo,valor,status&id=eq." + encodeURIComponent(sourceMovementId) + "&limit=1");
      const source = Array.isArray(sourceRows) ? sourceRows[0] : null, destination = Array.isArray(destinationRows) ? destinationRows[0] : null;
      destinationAccountId = clean(body.conta_destino_id) || null;
      if (!source || !destination || source.status !== "confirmada" || destination.status !== "confirmada" || source.tipo !== "despesa" || destination.tipo !== "receita" || source.conta_id !== accountId || destination.conta_id !== destinationAccountId || !destinationAccountId || destinationAccountId === accountId || Math.abs(Number(source.valor) - amount) > 0.009 || Math.abs(Number(destination.valor) - amount) > 0.009 || Math.abs(new Date(source.data_movimento+"T12:00:00").getTime() - new Date(destination.data_movimento+"T12:00:00").getTime()) > 86400000) {
        return NextResponse.json({ error: "Vincule a saída e a entrada confirmadas da transferência, em contas diferentes e com o mesmo valor informado." }, { status: 409 });
      }
      const targetAccount = snapshot.accounts.find((a: any) => a.id === destinationAccountId && a.ativa);
      const heldInSource = (snapshot.allocations || []).reduce((sum: number, row: any) => {
        if (row.fundo_id !== fundId) return sum;
        if (row.natureza === "transferencia_real" && row.conta_destino_id === accountId) return sum + Number(row.valor);
        if (row.natureza === "transferencia_real" && row.conta_origem_id === accountId) return sum - Number(row.valor);
        if (row.natureza === "utilizacao" && row.conta_origem_id === accountId) return sum - Number(row.valor);
        if (row.natureza !== "transferencia_real" && row.conta_origem_id === accountId) return sum + Number(row.valor);
        return sum;
      }, 0);
      if (!targetAccount || amount > Number(targetAccount.disponivel_para_destinacao || 0) + 0.009 || amount > heldInSource + 0.009) return NextResponse.json({ error: "A transferência deve mover um valor já reservado nesta conta e a conta de destino precisa ter saldo livre suficiente." }, { status: 409 });
    } else {
      const available = Number(account.disponivel_para_destinacao || 0);
      if (amount > available + 0.009) return NextResponse.json({ error: "O valor ultrapassa o saldo ainda disponível nessa conta depois das reservas já vinculadas." }, { status: 409 });
      if (mandatory(fund)) {
        const gap = Number(snapshot.summary.lacunaReservasObrigatorias || 0);
        if (amount > gap + 0.009) return NextResponse.json({ error: "O valor ultrapassa o necessário para completar as reservas obrigatórias." }, { status: 409 });
      } else if (amount > Number(snapshot.summary.excedenteLivre || 0) + 0.009) {
        return NextResponse.json({ error: "O valor ultrapassa o excedente livre depois da preservação das reservas obrigatórias e dos fundos já destinados." }, { status: 409 });
      }
      if (fund.tipo === "desenvolvimento" && amount > Number(snapshot.summary.sugestaoDesenvolvimento || 0) + 0.009) {
        return NextResponse.json({ error: "O valor ultrapassa a destinação sugerida para o Fundo de Desenvolvimento com base no excedente atual." }, { status: 409 });
      }
    }

    const rows = await db(ctx, "/vp_fundo_destinacoes", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      fundo_id: fundId, conta_origem_id: accountId, conta_destino_id: destinationAccountId,
      movimentacao_id: sourceMovementId, movimentacao_destino_id: destinationMovementId,
      valor: amount, data_destinacao: date, natureza: nature, justificativa: reason,
      registrado_por: ctx.session.user.id, chave_idempotencia: key,
    }) });
    const allocation = Array.isArray(rows) ? rows[0] : rows;
    try {
      await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ entidade: "vp_fundo_destinacoes", entidade_id: allocation.id, acao: "destinacao_fundo_registrada", ator_user_id: ctx.session.user.id, detalhes: { fundo_id: fundId, conta_origem_id: accountId, conta_destino_id: destinationAccountId, valor: amount, natureza: nature, justificativa: reason } }) });
    } catch (auditError) {
      console.error("[financeiro][fundos] Histórico da destinação não foi registrado:", auditError);
    }
    return NextResponse.json({ allocation });
  } catch (e) {
    console.error("[financeiro][fundos] Falha ao registrar operação:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível registrar a operação do fundo." }, { status: 422 });
  }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para editar fundos." }, { status: 403 });
  try {
    const body = await request.json();
    const id = clean(body.id), nome = clean(body.nome);
    const meta = body.meta_valor === "" || body.meta_valor == null ? null : Number(body.meta_valor);
    const pct = body.percentual_excedente === "" || body.percentual_excedente == null ? null : Number(body.percentual_excedente);
    const obrigatoria = body.obrigatoria === true;
    if (!id || !nome || (meta !== null && (!Number.isFinite(meta) || meta < 0)) || (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) || (obrigatoria && meta === null)) return NextResponse.json({ error: "Confira o nome, a meta e o percentual do fundo." }, { status: 400 });
    const rows = await db(ctx, "/vp_fundos?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ nome, meta_valor: meta, percentual_excedente: pct, obrigatoria, ativo: body.ativo !== false }) });
    const fund = Array.isArray(rows) ? rows[0] : null;
    if (!fund) return NextResponse.json({ error: "Fundo não encontrado." }, { status: 404 });
    let auditWarning = false;
    try { await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ entidade: "vp_fundos", entidade_id: id, acao: "fundo_atualizado", ator_user_id: ctx.session.user.id, detalhes: { nome, meta_valor: meta, percentual_excedente: pct, obrigatoria, ativo: fund.ativo } }) }); }
    catch (auditError) { auditWarning = true; console.error("[financeiro][fundos] Histórico de atualização não foi registrado:", auditError); }
    return NextResponse.json({ fund, auditWarning });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível atualizar o fundo." }, { status: 422 }); }
}
