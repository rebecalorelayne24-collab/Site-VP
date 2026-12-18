import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getContext() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [profileResponse, permissionResponse] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await profileResponse.json();
  const permissions = await permissionResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  if (!permissionResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const admin = (session.user as { role?: string }).role === "admin";
  const allowed = (action: string) => admin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar o banco financeiro.");
  return raw ? JSON.parse(raw) : null;
}

export async function GET() {
  const ctx = await getContext();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Sem permissão para visualizar contas." }, { status: 403 });
  try {
    const accounts = await db(ctx, "/vp_contas_bancarias?select=*&order=ativa.desc,nome.asc");
    return NextResponse.json({ accounts });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Erro ao carregar contas." }, { status: 502 }); }
}

export async function POST(request: NextRequest) {
  const ctx = await getContext();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Somente pessoas com permissão de edição podem cadastrar contas." }, { status: 403 });
  try {
    const body = await request.json();
    const nome = String(body.nome || "").trim();
    const banco = String(body.banco || "").trim();
    const saldoInicial = Number(body.saldo_inicial || 0);
    if (!nome || !banco || !Number.isFinite(saldoInicial)) return NextResponse.json({ error: "Informe o nome, o banco e um saldo inicial válido." }, { status: 400 });
    const rows = await db(ctx, "/vp_contas_bancarias", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      nome, banco, codigo_banco: String(body.codigo_banco || "").trim() || null,
      agencia: String(body.agencia || "").trim() || null, numero_conta: String(body.numero_conta || "").trim() || null,
      tipo_conta: String(body.tipo_conta || "").trim() || null, saldo_inicial: saldoInicial,
      data_saldo_inicial: String(body.data_saldo_inicial || "").trim() || null,
      observacoes: String(body.observacoes || "").trim() || null, criado_por: ctx.session.user.id,
    }) });
    const account = Array.isArray(rows) ? rows[0] : rows;
    await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      entidade: "vp_contas_bancarias", entidade_id: account.id, acao: "conta_bancaria_cadastrada",
      ator_user_id: ctx.session.user.id, detalhes: { nome, banco, saldo_inicial: saldoInicial },
    }) });
    return NextResponse.json({ account });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível cadastrar a conta." }, { status: 422 }); }
}

export async function PATCH(request: NextRequest) {
  const ctx = await getContext();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("editar")) return NextResponse.json({ error: "Sem permissão para editar contas." }, { status: 403 });
  try {
    const body = await request.json();
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "Conta inválida." }, { status: 400 });
    const rows = await db(ctx, "/vp_contas_bancarias?id=eq." + encodeURIComponent(id), {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ativa: body.ativa === true, atualizado_em: new Date().toISOString() }),
    });
    const account = Array.isArray(rows) ? rows[0] : null;
    if (!account) return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
    await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      entidade: "vp_contas_bancarias", entidade_id: id, acao: account.ativa ? "conta_bancaria_ativada" : "conta_bancaria_inativada",
      ator_user_id: ctx.session.user.id, detalhes: { nome: account.nome },
    }) });
    return NextResponse.json({ account });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar a conta." }, { status: 422 }); }
}
