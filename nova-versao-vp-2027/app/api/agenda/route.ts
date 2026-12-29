import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCurrentAccess, hasModulePermission } from "@/lib/auth/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const access = await getCurrentAccess();
  if (!access || access.profileStatus !== "ativo" || !hasModulePermission(access, "agenda", "visualizar")) return { response: NextResponse.json({ error: "Você não tem permissão para visualizar a agenda." }, { status: 403 }) };
  const result = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = result.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (result.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  return { session, access, token, apiUrl };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar a agenda.");
  return raw ? JSON.parse(raw) : null;
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const events = await db(ctx, "/vp_agenda_eventos?select=*&order=inicio.asc");
    return NextResponse.json({ events: events || [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível carregar a agenda." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const action = String(body.action || "");
    if (action === "create") {
      if (!hasModulePermission(ctx.access, "agenda", "cadastrar")) return NextResponse.json({ error: "Você tem acesso de visualização, mas não permissão para cadastrar compromissos." }, { status: 403 });
      const titulo = String(body.titulo || "").trim();
      const inicio = new Date(String(body.inicio || ""));
      const fimText = String(body.fim || "").trim();
      const fim = fimText ? new Date(fimText) : null;
      const categoria = String(body.categoria || "compromisso");
      if (titulo.length < 2 || titulo.length > 180 || !String(body.inicio || "") || Number.isNaN(inicio.getTime()) || (fim && (Number.isNaN(fim.getTime()) || fim < inicio))) {
        return NextResponse.json({ error: "Confira o título e as datas do compromisso." }, { status: 400 });
      }
      if (!["reuniao", "prazo", "evento", "financeiro", "contrato", "compromisso", "outro"].includes(categoria)) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });
      const payload = {
        titulo, descricao: String(body.descricao || "").trim(), categoria,
        inicio: inicio.toISOString(), fim: fim?.toISOString() || null,
        dia_inteiro: Boolean(body.dia_inteiro), local: String(body.local || "").trim().slice(0, 180),
        responsavel: String(body.responsavel || "").trim().slice(0, 120),
        modulo_origem: "agenda", criado_por: ctx.session.user.id, atualizado_por: ctx.session.user.id,
      };
      const saved = await db(ctx, "/vp_agenda_eventos", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });
      return NextResponse.json({ event: Array.isArray(saved) ? saved[0] : saved });
    }
    if (action === "status") {
      if (!hasModulePermission(ctx.access, "agenda", "editar")) return NextResponse.json({ error: "Você não tem permissão para alterar compromissos." }, { status: 403 });
      const id = String(body.id || "");
      const status = String(body.status || "");
      if (!id || !["agendado", "concluido", "cancelado"].includes(status)) return NextResponse.json({ error: "Situação inválida." }, { status: 400 });
      const saved = await db(ctx, "/vp_agenda_eventos?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status, atualizado_por: ctx.session.user.id, atualizado_em: new Date().toISOString() }) });
      if (!Array.isArray(saved) || !saved.length) return NextResponse.json({ error: "Compromisso não encontrado." }, { status: 404 });
      return NextResponse.json({ event: saved[0] });
    }
    return NextResponse.json({ error: "Ação não reconhecida." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível salvar o compromisso." }, { status: 422 });
  }
}
