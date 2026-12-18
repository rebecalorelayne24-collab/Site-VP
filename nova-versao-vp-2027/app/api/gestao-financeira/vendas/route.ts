import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOTEM_URL = process.env.TOTEM_SUPABASE_URL || "https://mkdpcaugxhvtkfwqaxdk.supabase.co";
const TOTEM_ANON_KEY = process.env.TOTEM_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rZHBjYXVneGh2dGtmd3FheGRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4OTIyNzEsImV4cCI6MjEwMzQ2ODI3MX0.Dni86LzXc2A5oi5H1a5OpoWJMruwwp8I0M8HujAxEJY";

type Sale = {
  id: string;
  created_at: string;
  categoria: string | null;
  descricao: string | null;
  forma_pagamento: string | null;
  membro: string | null;
  valor: number | string;
  cliente_nome: string | null;
  payload: unknown;
  device_name: string | null;
};

async function getContext() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };

  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };

  const headers = { Authorization: "Bearer " + token };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };

  const permissionsResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const permissions = await permissionsResponse.json();
  if (!permissionsResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };

  const isAdmin = ((session.user as { role?: string }).role || "user") === "admin";
  const allowed = (action: string) => isAdmin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function dbRequest(apiUrl: string, token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(apiUrl + path, {
    ...init,
    cache: "no-store",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao consultar a Gestão Financeira.");
  return raw ? JSON.parse(raw) : null;
}

async function getTotemSales(): Promise<Sale[]> {
  const response = await fetch(
    TOTEM_URL + "/rest/v1/vendas?select=id,created_at,categoria,descricao,forma_pagamento,membro,valor,cliente_nome,payload,device_name&order=created_at.desc&limit=500",
    { headers: { apikey: TOTEM_ANON_KEY, Authorization: "Bearer " + TOTEM_ANON_KEY }, cache: "no-store" },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error("Não foi possível ler as vendas do Totem (HTTP " + response.status + "). " + detail.slice(0, 300));
  }
  return response.json();
}

export async function GET() {
  const ctx = await getContext();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Você não tem permissão para visualizar a Gestão Financeira." }, { status: 403 });

  try {
    const [sales, movements, links] = await Promise.all([
      getTotemSales(),
      dbRequest(ctx.apiUrl, ctx.token, "/vp_movimentacoes?select=id,conta_id,data_movimento,descricao_bancaria,finalidade,valor,tipo,status,incluir_conciliacao_totem&tipo=eq.receita&status=eq.confirmada&incluir_conciliacao_totem=eq.true&order=data_movimento.desc&limit=300"),
      dbRequest(ctx.apiUrl, ctx.token, "/vp_vinculos_vendas?select=id,movimentacao_id,registro_origem_id,valor_venda,valor_conciliado,status&status=neq.desfeito"),
    ]);

    const linkedBySale: Record<string, number> = {};
    const linkedByMovement: Record<string, number> = {};
    for (const link of (links || [])) {
      linkedBySale[link.registro_origem_id] = (linkedBySale[link.registro_origem_id] || 0) + Number(link.valor_conciliado || 0);
      linkedByMovement[link.movimentacao_id] = (linkedByMovement[link.movimentacao_id] || 0) + Number(link.valor_conciliado || 0);
    }

    return NextResponse.json({
      sales: (sales || []).map((sale) => ({
        ...sale,
        valor: Number(sale.valor),
        valorVinculado: Number(linkedBySale[sale.id] || 0),
        valorPendente: Math.max(0, Number(sale.valor) - Number(linkedBySale[sale.id] || 0)),
      })),
      movements: (movements || []).map((movement: { id: string; valor: number | string }) => ({
        ...movement,
        valor: Number(movement.valor),
        valorVinculado: Number(linkedByMovement[movement.id] || 0),
        valorPendente: Math.max(0, Number(movement.valor) - Number(linkedByMovement[movement.id] || 0)),
      })),
      canReconcile: ctx.allowed("conciliar"),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erro ao carregar as vendas do Totem." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await getContext();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("conciliar")) return NextResponse.json({ error: "Você não tem permissão para conciliar vendas." }, { status: 403 });

  try {
    const body = await request.json();
    const movementId = typeof body.movementId === "string" ? body.movementId : "";
    const saleId = typeof body.saleId === "string" ? body.saleId : "";
    const amount = Number(body.amount);
    if (!movementId || !saleId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Selecione uma movimentação, uma venda e informe um valor válido." }, { status: 400 });
    }

    const [movementRows, saleRows, existingRows] = await Promise.all([
      dbRequest(ctx.apiUrl, ctx.token, "/vp_movimentacoes?select=id,valor,tipo,status,incluir_conciliacao_totem&id=eq." + encodeURIComponent(movementId)),
      getTotemSales(),
      dbRequest(ctx.apiUrl, ctx.token, "/vp_vinculos_vendas?select=movimentacao_id,registro_origem_id,valor_conciliado&status=neq.desfeito"),
    ]);
    const movement = Array.isArray(movementRows) ? movementRows[0] : null;
    const sale = saleRows.find((item) => item.id === saleId);
    if (!movement || movement.tipo !== "receita" || movement.status !== "confirmada" || movement.incluir_conciliacao_totem !== true) return NextResponse.json({ error: "A movimentação não está disponível para conciliação." }, { status: 404 });
    if (!sale) return NextResponse.json({ error: "A venda não foi encontrada no Totem." }, { status: 404 });

    const saleLinked = (existingRows || []).filter((item: { registro_origem_id: string }) => item.registro_origem_id === saleId).reduce((sum: number, item: { valor_conciliado: number | string }) => sum + Number(item.valor_conciliado || 0), 0);
    const movementLinked = (existingRows || []).filter((item: { movimentacao_id: string }) => item.movimentacao_id === movementId).reduce((sum: number, item: { valor_conciliado: number | string }) => sum + Number(item.valor_conciliado || 0), 0);
    const saleRemaining = Number(sale.valor) - saleLinked;
    const movementRemaining = Number(movement.valor) - movementLinked;
    if (amount > saleRemaining + 0.009) return NextResponse.json({ error: "O valor ultrapassa o saldo ainda não conciliado desta venda." }, { status: 400 });
    if (amount > movementRemaining + 0.009) return NextResponse.json({ error: "O valor ultrapassa o saldo ainda não conciliado desta movimentação." }, { status: 400 });

    const created = await dbRequest(ctx.apiUrl, ctx.token, "/vp_vinculos_vendas", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        movimentacao_id: movementId,
        sistema_origem: "app_vendas",
        tabela_origem: "vendas",
        registro_origem_id: sale.id,
        valor_venda: Number(sale.valor),
        valor_conciliado: amount,
        data_venda: sale.created_at,
        descricao_venda: sale.descricao || "",
        categoria_venda: sale.categoria || "Outro",
        detalhes_venda: { forma_pagamento: sale.forma_pagamento, membro: sale.membro, cliente_nome: sale.cliente_nome, device_name: sale.device_name, produtos: sale.payload },
        status: "conciliado",
        vinculado_por: ctx.session.user.id,
      }),
    });
    const link = Array.isArray(created) ? created[0] : created;
    await dbRequest(ctx.apiUrl, ctx.token, "/vp_financeiro_historico", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        entidade: "vp_vinculos_vendas",
        entidade_id: link.id,
        acao: "venda_conciliada",
        ator_user_id: ctx.session.user.id,
        detalhes: { movimentacao_id: movementId, venda_id: saleId, valor_conciliado: amount },
      }),
    });
    return NextResponse.json({ link });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível conciliar a venda." }, { status: 502 });
  }
}
