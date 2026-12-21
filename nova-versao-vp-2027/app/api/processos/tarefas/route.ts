import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context(action: string) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const [profileResponse, permissionResponse] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.processos&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
  ]);
  const profiles = await profileResponse.json();
  const permissions = await permissionResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  if (!permissionResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const admin = (session.user as { role?: string }).role === "admin";
  const allowed = admin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  if (!allowed) return { response: NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 }) };
  return { session, token, apiUrl };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar as tarefas.");
  return raw ? JSON.parse(raw) : null;
}

export async function GET() {
  const ctx = await context("visualizar");
  if ("response" in ctx) return ctx.response;
  try {
    const [tasks, profiles] = await Promise.all([
      db(ctx, "/vp_tarefas?select=*&order=prazo.asc.nullslast,criado_em.desc"),
      db(ctx, "/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url,status&status=eq.ativo&order=nome_exibicao.asc"),
    ]);
    const members = new Map((Array.isArray(profiles) ? profiles : []).map((p: { user_id: string; nome_exibicao: string; foto_perfil_url: string | null }) => [p.user_id, p]));
    return NextResponse.json({ tasks: (Array.isArray(tasks) ? tasks : []).map((task: { responsavel_user_id: string | null }) => ({ ...task, responsavel: task.responsavel_user_id ? members.get(task.responsavel_user_id) || null : null })), members: Array.isArray(profiles) ? profiles : [] });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível carregar as tarefas." }, { status: 502 }); }
}

export async function POST(request: NextRequest) {
  const ctx = await context("cadastrar");
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const titulo = String(body.titulo || "").trim();
    const status = String(body.status || "a_fazer");
    const prioridade = String(body.prioridade || "media");
    if (!titulo) return NextResponse.json({ error: "Informe o título da tarefa." }, { status: 400 });
    if (!["a_fazer", "em_andamento", "concluida", "cancelada"].includes(status)) return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    if (!["baixa", "media", "alta", "urgente"].includes(prioridade)) return NextResponse.json({ error: "Prioridade inválida." }, { status: 400 });
    const rows = await db(ctx, "/vp_tarefas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      titulo, descricao: String(body.descricao || "").trim() || null, status, prioridade,
      responsavel_user_id: String(body.responsavel_user_id || "").trim() || null,
      prazo: String(body.prazo || "").trim() || null, criado_por: ctx.session.user.id,
    }) });
    return NextResponse.json({ task: Array.isArray(rows) ? rows[0] : rows });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível criar a tarefa." }, { status: 422 }); }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context("editar");
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Tarefa inválida." }, { status: 400 });
    const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
    if (body.status !== undefined) {
      if (!["a_fazer", "em_andamento", "concluida", "cancelada"].includes(String(body.status))) return NextResponse.json({ error: "Status inválido." }, { status: 400 });
      patch.status = body.status;
      patch.concluida_em = body.status === "concluida" ? new Date().toISOString() : null;
    }
    if (body.prioridade !== undefined) {
      if (!["baixa", "media", "alta", "urgente"].includes(String(body.prioridade))) return NextResponse.json({ error: "Prioridade inválida." }, { status: 400 });
      patch.prioridade = body.prioridade;
    }
    if (body.titulo !== undefined) patch.titulo = String(body.titulo || "").trim();
    if (body.descricao !== undefined) patch.descricao = String(body.descricao || "").trim() || null;
    if (body.prazo !== undefined) patch.prazo = String(body.prazo || "").trim() || null;
    if (body.responsavel_user_id !== undefined) patch.responsavel_user_id = String(body.responsavel_user_id || "").trim() || null;
    const rows = await db(ctx, "/vp_tarefas?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    const task = Array.isArray(rows) ? rows[0] : null;
    if (!task) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404 });
    return NextResponse.json({ task });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar a tarefa." }, { status: 422 }); }
}
