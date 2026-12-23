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
  const raw = await r.text(); if (!r.ok) throw new Error(raw || "Falha ao acessar o financeiro."); return raw ? JSON.parse(raw) : null;
}
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";
export async function GET(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar movimentações." }, { status: 403 });
  try {
    const q = request.nextUrl.searchParams;
    const filters = ["select=id,conta_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,valor_bruto,taxas,departamento,nota_fiscal_status,status_contabil,categoria_id,projeto_atividade,observacoes,status_identificacao,status,origem,incluir_conciliacao_totem,registrado_por,confirmado_por,confirmado_em,responsavel_user_id,criado_em,atualizado_em,vp_contas_bancarias(nome,banco),vp_categorias_financeiras(nome)"];
    if (q.get("inicio")) filters.push("data_movimento=gte." + encodeURIComponent(q.get("inicio")!));
    if (q.get("fim")) filters.push("data_movimento=lte." + encodeURIComponent(q.get("fim")!));
    if (q.get("conta")) filters.push("conta_id=eq." + encodeURIComponent(q.get("conta")!));
    if (q.get("tipo")) filters.push("tipo=eq." + encodeURIComponent(q.get("tipo")!));
    if (q.get("status")) filters.push("status=eq." + encodeURIComponent(q.get("status")!));
    filters.push("order=data_movimento.desc,criado_em.desc", "limit=500");
    const [movements, accounts, categories, profiles] = await Promise.all([
      db(ctx, "/vp_movimentacoes?" + filters.join("&")),
      db(ctx, "/vp_contas_bancarias?select=id,nome,banco,ativa&order=ativa.desc,nome.asc"),
      db(ctx, "/vp_categorias_financeiras?select=id,nome,tipo,ativa&ativa=eq.true&order=ordem.asc,nome.asc"),
      db(ctx, "/vp_perfis?select=user_id,nome_exibicao,cargo,status&status=eq.ativo&order=nome_exibicao.asc"),
    ]);
    return NextResponse.json({ movements, accounts, categories, profiles, canCreate: ctx.allowed("cadastrar"), canEdit: ctx.allowed("editar") });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao carregar movimentações." }, { status: 502 }); }
}
export async function POST(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("cadastrar")) return NextResponse.json({ error: "Você não tem permissão para cadastrar movimentações." }, { status: 403 });
  try {
    const b = await request.json();
    const accountId = clean(b.conta_id), date = clean(b.data_movimento), purpose = clean(b.finalidade);
    const type = b.tipo === "despesa" ? "despesa" : b.tipo === "receita" ? "receita" : "";
    const value = Number(b.valor);
    const status = b.status === "rascunho" ? "rascunho" : b.status === "confirmada" ? "confirmada" : "";
    const gross = b.valor_bruto === "" || b.valor_bruto == null ? null : Number(b.valor_bruto);
    const fees = Number(b.taxas || 0);
    const invoiceStatus = ["emitida","aguardando_emissao","nao_se_aplica"].includes(b.nota_fiscal_status) ? b.nota_fiscal_status : "nao_se_aplica";
    const accountingStatus = ["nao_enviado","enviado"].includes(b.status_contabil) ? b.status_contabil : "nao_enviado";
    if (!accountId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !type || !["confirmada","rascunho"].includes(status) || !Number.isFinite(value) || value <= 0 || !purpose) return NextResponse.json({ error: "Informe conta, data, tipo, valor positivo e finalidade." }, { status: 400 });
    if ((gross !== null && (!Number.isFinite(gross) || gross < 0)) || !Number.isFinite(fees) || fees < 0) return NextResponse.json({ error: "Valor bruto e taxas devem ser valores válidos e não negativos." }, { status: 400 });
    if (type === "receita" && gross !== null && Math.abs(gross - fees - value) > 0.02) return NextResponse.json({ error: "Para receitas, valor bruto menos taxas deve corresponder ao valor líquido recebido na conta." }, { status: 400 });
    const accounts = await db(ctx, "/vp_contas_bancarias?select=id,ativa&id=eq." + encodeURIComponent(accountId) + "&limit=1");
    if (!accounts?.[0]?.ativa) return NextResponse.json({ error: "Selecione uma conta ativa." }, { status: 400 });
    const categoryId = clean(b.categoria_id) || null;
    if (categoryId) {
      const cats = await db(ctx, "/vp_categorias_financeiras?select=id,tipo,ativa&id=eq." + encodeURIComponent(categoryId) + "&limit=1");
      if (!cats?.[0]?.ativa || (cats[0].tipo !== type && cats[0].tipo !== "ambos")) return NextResponse.json({ error: "A categoria não está ativa ou não corresponde ao tipo da movimentação." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const rows = await db(ctx, "/vp_movimentacoes", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      conta_id: accountId, data_movimento: date, descricao_bancaria: clean(b.descricao_bancaria) || null,
      finalidade: purpose, tipo: type, valor: Math.round(value * 100) / 100,
      valor_bruto: gross === null ? null : Math.round(gross * 100) / 100, taxas: Math.round(fees * 100) / 100,
      departamento: clean(b.departamento) || null, nota_fiscal_status: invoiceStatus, status_contabil: accountingStatus,
      categoria_id: categoryId, projeto_atividade: clean(b.projeto_atividade) || null, observacoes: clean(b.observacoes) || null,
      responsavel_user_id: clean(b.responsavel_user_id) || ctx.session.user.id,
      status_identificacao: "identificada", status, origem: "manual",
      registrado_por: ctx.session.user.id, confirmado_por: status === "confirmada" ? ctx.session.user.id : null, confirmado_em: status === "confirmada" ? now : null,
    }) });
    const movement = Array.isArray(rows) ? rows[0] : rows;
    let auditWarning = false;
    try { await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      entidade: "vp_movimentacoes", entidade_id: movement.id, acao: "movimentacao_manual_cadastrada",
      ator_user_id: ctx.session.user.id, detalhes: { tipo: type, valor: Math.round(value * 100) / 100, conta_id: accountId, finalidade: purpose },
    }) }); } catch (auditError) { auditWarning = true; console.error("[financeiro][movimentacoes] Histórico de cadastro não foi registrado:", auditError); }
    return NextResponse.json({ ok: true, movement, auditWarning });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível cadastrar a movimentação." }, { status: 422 }); }
}
export async function PATCH(request: NextRequest) {
  const ctx = await context(); if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Você não tem permissão para editar movimentações." }, { status: 403 });
  try {
    const b = await request.json(); const id = clean(b.id);
    if (!id) return NextResponse.json({ error: "Movimentação não identificada." }, { status: 400 });
    const found = await db(ctx, "/vp_movimentacoes?select=*&id=eq." + encodeURIComponent(id) + "&limit=1");
    const current = found?.[0]; if (!current) return NextResponse.json({ error: "Movimentação não encontrada." }, { status: 404 });
    if (current.status === "estornada") return NextResponse.json({ error: "Uma movimentação estornada não pode ser alterada." }, { status: 409 });
    const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
    if (b.acao === "estornar") {
      if (current.status !== "confirmada") return NextResponse.json({ error: "Somente movimentações confirmadas podem ser estornadas." }, { status: 409 });
      patch.status = "estornada";
    } else {
      if (current.origem !== "manual" && (b.data_movimento || b.tipo || b.valor !== undefined)) return NextResponse.json({ error: "Data, tipo e valor de lançamentos importados são preservados conforme o extrato original. Edite apenas a classificação." }, { status: 409 });
      const finalidade = clean(b.finalidade);
      if (!finalidade) return NextResponse.json({ error: "A finalidade não pode ficar vazia." }, { status: 400 });
      patch.finalidade = finalidade;
      patch.status_identificacao = "identificada";
      patch.categoria_id = clean(b.categoria_id) || null;
      patch.projeto_atividade = clean(b.projeto_atividade) || null;
      patch.observacoes = clean(b.observacoes) || null;
      patch.departamento = clean(b.departamento) || null;
      patch.nota_fiscal_status = ["emitida","aguardando_emissao","nao_se_aplica"].includes(b.nota_fiscal_status) ? b.nota_fiscal_status : current.nota_fiscal_status || "nao_se_aplica";
      patch.status_contabil = ["nao_enviado","enviado"].includes(b.status_contabil) ? b.status_contabil : current.status_contabil || "nao_enviado";
      if (b.valor_bruto !== undefined) {
        const gross = b.valor_bruto === "" || b.valor_bruto === null ? null : Number(b.valor_bruto);
        const fees = Number(b.taxas ?? current.taxas ?? 0);
        if ((gross !== null && (!Number.isFinite(gross) || gross < 0)) || !Number.isFinite(fees) || fees < 0) return NextResponse.json({ error: "Valor bruto e taxas devem ser não negativos." }, { status: 400 });
        const effectiveType = ["receita","despesa"].includes(b.tipo) ? b.tipo : current.tipo;
        const effectiveValue = b.valor === undefined ? Number(current.valor) : Number(b.valor);
        if (effectiveType === "receita" && gross !== null && Math.abs(gross - fees - effectiveValue) > 0.02) return NextResponse.json({ error: "Valor bruto menos taxas deve corresponder ao valor líquido da receita." }, { status: 400 });
        patch.valor_bruto = gross;
        patch.taxas = fees;
      }
      patch.responsavel_user_id = clean(b.responsavel_user_id) || null;
      if (typeof b.incluir_conciliacao_totem === "boolean") patch.incluir_conciliacao_totem = b.incluir_conciliacao_totem;
      if (current.origem === "manual") {
        if (b.status !== undefined) {
          if (!["confirmada","rascunho"].includes(b.status)) return NextResponse.json({ error: "Situação inválida para movimentação manual." }, { status: 400 });
          if (current.status === "confirmada" && b.status === "rascunho") return NextResponse.json({ error: "Uma movimentação já confirmada não pode voltar a pendente. Use o estorno para corrigir o registro." }, { status: 409 });
          patch.status = b.status;
          patch.confirmado_por = b.status === "confirmada" ? ctx.session.user.id : null;
          patch.confirmado_em = b.status === "confirmada" ? new Date().toISOString() : null;
        }
        const date = clean(b.data_movimento), value = Number(b.valor);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !["receita","despesa"].includes(b.tipo) || !Number.isFinite(value) || value <= 0) return NextResponse.json({ error: "Data, tipo ou valor inválido." }, { status: 400 });
        patch.data_movimento = date; patch.tipo = b.tipo; patch.valor = Math.round(value * 100) / 100;
        patch.descricao_bancaria = clean(b.descricao_bancaria) || null;
      }
    }
    const updatedRows = await db(ctx, "/vp_movimentacoes?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : null;
    if (!updated) return NextResponse.json({ error: "O banco não confirmou a alteração." }, { status: 409 });
    let auditWarning = false;
    try { await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      entidade: "vp_movimentacoes", entidade_id: id, acao: b.acao === "estornar" ? "movimentacao_estornada" : "movimentacao_atualizada",
      ator_user_id: ctx.session.user.id, detalhes: { antes: current, depois: updated },
    }) }); } catch (auditError) { auditWarning = true; console.error("[financeiro][movimentacoes] Histórico de alteração não foi registrado:", auditError); }
    return NextResponse.json({ ok: true, movement: updated, auditWarning });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível atualizar a movimentação." }, { status: 422 }); }
}
