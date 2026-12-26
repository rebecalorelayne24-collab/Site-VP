import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "visualizar" | "editar" | "gerenciar";
async function context(action: Action) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token, apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [pr, perm] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.contratos&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  if (!pr.ok || !perm.ok) return { response: NextResponse.json({ error: "Não foi possível consultar seu acesso." }, { status: 503 }) };
  const profiles = await pr.json(), permissions = await perm.json(), profile = profiles?.[0];
  if (!profile || profile.status !== "ativo" || !["vice_presidente", "assessora"].includes(profile.cargo))
    return { response: NextResponse.json({ error: "Este módulo é exclusivo das integrantes ativas da Vice-Presidência." }, { status: 403 }) };
  const isVP = profile.cargo === "vice_presidente" || (session.user as { role?: string }).role === "admin";
  if (!isVP && !permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido))
    return { response: NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 }) };
  return { session, token, apiUrl };
}
async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const r = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await r.text();
  if (!r.ok) throw new Error(raw || "Falha ao acessar os contratos e recebíveis.");
  return raw ? JSON.parse(raw) : null;
}
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";
const numeric = (v: unknown) => v === "" || v == null ? null : Number(v);

export async function GET() {
  const ctx = await context("visualizar"); if ("response" in ctx) return ctx.response;
  try {
    const [contracts, receivables, documents, profiles, movements] = await Promise.all([
      db(ctx, "/vp_contratos?select=*&order=criado_em.desc"),
      db(ctx, "/vp_recebiveis?select=*&order=vencimento.asc"),
      db(ctx, "/vp_contratos_documentos?select=*&order=criado_em.desc"),
      db(ctx, "/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url&status=eq.ativo&order=nome_exibicao.asc"),
      db(ctx, "/vp_movimentacoes?select=id,data_movimento,descricao_bancaria,finalidade,valor&tipo=eq.receita&order=data_movimento.desc&limit=200"),
    ]);
    return NextResponse.json({ contracts, receivables, documents, profiles, movements });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível carregar o módulo." }, { status: 502 }); }
}

export async function POST(request: NextRequest) {
  const ctx = await context("editar"); if ("response" in ctx) return ctx.response;
  try {
    const b = await request.json();
    if (b.type === "contract") {
      const cliente = clean(b.cliente), servico = clean(b.servico), valor = numeric(b.valor_total);
      if (!cliente || !servico) return NextResponse.json({ error: "Informe o cliente e o serviço contratado." }, { status: 400 });
      if (valor === null || !Number.isFinite(valor) || valor < 0) return NextResponse.json({ error: "Informe um valor contratual válido." }, { status: 400 });
      if (b.vigencia_inicio && b.vigencia_fim && b.vigencia_fim < b.vigencia_inicio) return NextResponse.json({ error: "O fim da vigência não pode ser anterior ao início." }, { status: 400 });
      const statuses = ["rascunho", "aguardando_assinatura", "ativo", "encerrado", "cancelado", "suspenso"];
      const rows = await db(ctx, "/vp_contratos", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
        cliente, servico, descricao: clean(b.descricao) || null, valor_total: valor,
        data_assinatura: b.data_assinatura || null, vigencia_inicio: b.vigencia_inicio || null, vigencia_fim: b.vigencia_fim || null,
        status: statuses.includes(b.status) ? b.status : "rascunho", pipefy_card_id: clean(b.pipefy_card_id) || null,
        pipefy_url: clean(b.pipefy_url) || null, responsavel_user_id: clean(b.responsavel_user_id) || null,
        observacoes: clean(b.observacoes) || null, criado_por: ctx.session.user.id
      }) });
      const contract = Array.isArray(rows) ? rows[0] : rows;
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: "contrato_cadastrado", entidade: "vp_contratos", entidade_id: contract.id, detalhes: { cliente, servico } }) });
      return NextResponse.json({ contract });
    }
    if (b.type === "receivable") {
      const contractId = clean(b.contrato_id), descricao = clean(b.descricao), valor = numeric(b.valor_previsto);
      if (!contractId || !descricao || valor === null || !Number.isFinite(valor) || valor <= 0 || !b.vencimento)
        return NextResponse.json({ error: "Informe contrato, descrição, valor positivo e vencimento." }, { status: 400 });
      const rows = await db(ctx, "/vp_recebiveis", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
        contrato_id: contractId, descricao, numero_parcela: numeric(b.numero_parcela), valor_previsto: valor,
        vencimento: b.vencimento, observacoes: clean(b.observacoes) || null, criado_por: ctx.session.user.id
      }) });
      const receivable = Array.isArray(rows) ? rows[0] : rows;
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: "recebivel_cadastrado", entidade: "vp_recebiveis", entidade_id: receivable.id, detalhes: { contrato_id: contractId, valor, vencimento: b.vencimento } }) });
      return NextResponse.json({ receivable });
    }
    if (b.type === "document") {
      const contractId = clean(b.contrato_id), titulo = clean(b.titulo), url = clean(b.url);
      if (!contractId || !titulo || !url) return NextResponse.json({ error: "Informe contrato, título e link do documento." }, { status: 400 });
      let parsed: URL; try { parsed = new URL(url); } catch { return NextResponse.json({ error: "Informe um link válido." }, { status: 400 }); }
      if (!["https:", "http:"].includes(parsed.protocol)) return NextResponse.json({ error: "O link do documento deve usar HTTP ou HTTPS." }, { status: 400 });
      const rows = await db(ctx, "/vp_contratos_documentos", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
        contrato_id: contractId, recebivel_id: clean(b.recebivel_id) || null, tipo: b.tipo || "outro",
        titulo, url, data_documento: b.data_documento || null, observacoes: clean(b.observacoes) || null, enviado_por: ctx.session.user.id
      }) });
      return NextResponse.json({ document: Array.isArray(rows) ? rows[0] : rows });
    }
    return NextResponse.json({ error: "Tipo de registro inválido." }, { status: 400 });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível salvar." }, { status: 422 }); }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context("editar"); if ("response" in ctx) return ctx.response;
  try {
    const b = await request.json(), id = clean(b.id);
    if (!id) return NextResponse.json({ error: "Registro não identificado." }, { status: 400 });
    if (b.type === "contract") {
      const allowed = ["cliente", "servico", "descricao", "valor_total", "data_assinatura", "vigencia_inicio", "vigencia_fim", "status", "pipefy_card_id", "pipefy_url", "responsavel_user_id", "observacoes"];
      const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
      for (const key of allowed) if (b[key] !== undefined) patch[key] = typeof b[key] === "string" ? b[key].trim() || null : b[key];
      await db(ctx, "/vp_contratos?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: "contrato_atualizado", entidade: "vp_contratos", entidade_id: id, detalhes: { campos: Object.keys(patch) } }) });
      return NextResponse.json({ ok: true });
    }
    if (b.type === "receivable") {
      const existingRows = await db(ctx, "/vp_recebiveis?select=id,valor_previsto&id=eq." + encodeURIComponent(id));
      const existing = Array.isArray(existingRows) ? existingRows[0] : null;
      if (!existing) return NextResponse.json({ error: "Recebível não encontrado." }, { status: 404 });
      const valorPrevisto = Number(existing.valor_previsto), valorRecebido = numeric(b.valor_recebido);
      if (valorRecebido === null || !Number.isFinite(valorRecebido) || valorRecebido < 0 || valorRecebido > valorPrevisto)
        return NextResponse.json({ error: "O valor recebido deve ser válido e não pode superar o valor previsto." }, { status: 400 });
      const movimentacaoId = clean(b.movimentacao_id) || null;
      if (movimentacaoId) {
        const movementRows = await db(ctx, "/vp_movimentacoes?select=id,tipo,status&id=eq." + encodeURIComponent(movimentacaoId) + "&limit=1");
        const movement = Array.isArray(movementRows) ? movementRows[0] : null;
        if (!movement || movement.tipo !== "receita" || movement.status !== "confirmada")
          return NextResponse.json({ error: "Vincule somente uma receita confirmada já registrada na Gestão Financeira." }, { status: 400 });
      }
      const status = valorRecebido === 0 ? "previsto" : valorRecebido >= valorPrevisto ? "recebido" : "parcial";
      const patch = { valor_recebido: valorRecebido, data_recebimento: b.data_recebimento || (valorRecebido > 0 ? new Date().toISOString().slice(0, 10) : null), status, movimentacao_id: movimentacaoId, atualizado_em: new Date().toISOString() };
      await db(ctx, "/vp_recebiveis?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: "recebivel_atualizado", entidade: "vp_recebiveis", entidade_id: id, detalhes: { valor_recebido: valorRecebido, status, movimentacao_id: patch.movimentacao_id } }) });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Tipo de registro inválido." }, { status: 400 });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível atualizar." }, { status: 422 }); }
}
