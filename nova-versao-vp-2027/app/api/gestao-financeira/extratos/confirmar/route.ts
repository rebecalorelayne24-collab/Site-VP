import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  const permissionsResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const permissions = await permissionsResponse.json();
  if (!permissionsResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const isAdmin = ((session.user as { role?: string }).role || "user") === "admin" || profiles?.[0]?.cargo === "vice_presidente";
  const allowed = (action: string) => isAdmin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, {
    ...init, cache: "no-store",
    headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar o banco financeiro.");
  return raw ? JSON.parse(raw) : null;
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("cadastrar")) return NextResponse.json({ error: "Você não tem permissão para confirmar extratos." }, { status: 403 });

  try {
    const body = await request.json();
    const importId = String(body.importacaoId || "");
    const accountId = String(body.accountId || "");
    if (!importId) return NextResponse.json({ error: "Importação não identificada." }, { status: 400 });
    if (!accountId) return NextResponse.json({ error: "Selecione a conta bancária antes de confirmar." }, { status: 400 });

    const imports = await db(ctx, "/vp_importacoes_extrato?select=id,status,conta_id,nome_arquivo,drive_file_id,saldo_inicial,saldo_final&id=eq." + encodeURIComponent(importId) + "&limit=1");
    const imported = Array.isArray(imports) ? imports[0] : null;
    if (!imported) return NextResponse.json({ error: "Importação não encontrada." }, { status: 404 });
    if (imported.status === "confirmada") return NextResponse.json({ ok: true, alreadyConfirmed: true, message: "Este extrato já foi confirmado." });
    if (imported.status !== "em_conferencia" && imported.status !== "parcial") return NextResponse.json({ error: "Esta importação não está disponível para confirmação." }, { status: 409 });
    if (!imported.drive_file_id) return NextResponse.json({ error: "O arquivo original ainda não está arquivado no Google Drive." }, { status: 409 });

    const accounts = await db(ctx, "/vp_contas_bancarias?select=id,ativa&id=eq." + encodeURIComponent(accountId) + "&limit=1");
    if (!Array.isArray(accounts) || !accounts[0]?.ativa) return NextResponse.json({ error: "A conta selecionada não existe ou está inativa." }, { status: 400 });

    const lines = await db(ctx, "/vp_linhas_extrato?select=id,data_movimento,descricao_original,valor,tipo,finalidade,categoria_id,projeto_atividade,observacoes_conferencia,responsavel_user_id,status,movimentacao_id&importacao_id=eq." + encodeURIComponent(importId) + "&order=data_movimento.asc");
    if (!Array.isArray(lines) || !lines.length) return NextResponse.json({ error: "Não há movimentações para confirmar neste extrato." }, { status: 422 });
    const unidentifiedExpenses = lines.filter((line: any) => line.status === "pendente" && line.tipo === "despesa" && !String(line.finalidade || "").trim());
    if (unidentifiedExpenses.length) {
      return NextResponse.json({ error: unidentifiedExpenses.length + " despesa(s) ainda estão sem finalidade. Informe o que foi pago em cada uma antes de confirmar o extrato." }, { status: 409 });
    }

    const openingBalance = imported.saldo_inicial === null || imported.saldo_inicial === undefined ? null : Number(imported.saldo_inicial);
    const closingBalance = imported.saldo_final === null || imported.saldo_final === undefined ? null : Number(imported.saldo_final);
    if (openingBalance !== null && closingBalance !== null) {
      const credits = lines.filter((line: any) => line.tipo === "receita").reduce((sum: number, line: any) => sum + Number(line.valor || 0), 0);
      const debits = lines.filter((line: any) => line.tipo === "despesa").reduce((sum: number, line: any) => sum + Number(line.valor || 0), 0);
      const calculated = Math.round((openingBalance + credits - debits) * 100) / 100;
      if (Math.abs(calculated - closingBalance) > 0.02) {
        return NextResponse.json({ error: "A conferência financeira não fechou: saldo inicial + entradas − saídas = R$ " + calculated.toFixed(2) + ", mas o extrato informa R$ " + closingBalance.toFixed(2) + ". Revise as movimentações antes de confirmar." }, { status: 409 });
      }
    }

    const existing = await db(ctx, "/vp_movimentacoes?select=id,linha_extrato_id&importacao_id=eq." + encodeURIComponent(importId));
    const existingByLine = new Map<string, string>((Array.isArray(existing) ? existing : []).filter((row: { id: string; linha_extrato_id: string | null }) => !!row.linha_extrato_id).map((row: { id: string; linha_extrato_id: string | null }) => [row.linha_extrato_id as string, row.id]));

    const pending = lines.filter((line: any) => line.status === "pendente" && !existingByLine.has(line.id));
    let created: any[] = [];
    if (pending.length) {
      created = await db(ctx, "/vp_movimentacoes", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(pending.map((line: any) => ({
          conta_id: accountId,
          importacao_id: importId,
          linha_extrato_id: line.id,
          data_movimento: line.data_movimento,
          descricao_bancaria: line.descricao_original,
          finalidade: line.finalidade || null,
          tipo: line.tipo,
          valor: line.valor,
          valor_bruto: line.valor,
          taxas: 0,
          departamento: "GERAL",
          nota_fiscal_status: "nao_se_aplica",
          status_contabil: "nao_enviado",
          categoria_id: line.categoria_id || null,
          projeto_atividade: line.projeto_atividade || null,
          observacoes: line.observacoes_conferencia || null,
          responsavel_user_id: line.responsavel_user_id || ctx.session.user.id,
          status_identificacao: line.finalidade ? "identificada" : "aguardando_identificacao",
          status: "confirmada",
          origem: "extrato",
          registrado_por: ctx.session.user.id,
          confirmado_por: ctx.session.user.id,
          confirmado_em: new Date().toISOString(),
        }))),
      });
    }

    const allMovementIds = new Map<string, string>(existingByLine);
    for (const movement of Array.isArray(created) ? created : []) {
      if (movement.linha_extrato_id) allMovementIds.set(movement.linha_extrato_id, movement.id);
    }
    for (const line of lines) {
      const movementId = allMovementIds.get(line.id);
      if (movementId && (line.status !== "vinculada" || line.movimentacao_id !== movementId)) {
        await db(ctx, "/vp_linhas_extrato?id=eq." + encodeURIComponent(line.id), {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: "vinculada", movimentacao_id: movementId }),
        });
      }
    }

    await db(ctx, "/vp_importacoes_extrato?id=eq." + encodeURIComponent(importId), {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        conta_id: accountId,
        status: "confirmada",
        confirmado_em: new Date().toISOString(),
        confirmado_por: ctx.session.user.id,
      }),
    });

    await db(ctx, "/vp_financeiro_historico", {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        entidade: "vp_importacoes_extrato",
        entidade_id: importId,
        acao: "extrato_confirmado",
        ator_user_id: ctx.session.user.id,
        detalhes: { nome_arquivo: imported.nome_arquivo, quantidade_linhas: lines.length, conta_id: accountId },
      }),
    });

    return NextResponse.json({ ok: true, count: lines.length, message: "Extrato confirmado. As movimentações foram lançadas na Gestão Financeira." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível confirmar o extrato." }, { status: 422 });
  }
}
