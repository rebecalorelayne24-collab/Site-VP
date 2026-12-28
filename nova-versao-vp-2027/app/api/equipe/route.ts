import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const admin = (session.user as { role?: string }).role === "admin";
  if (!admin) return { response: NextResponse.json({ error: "Os registros individuais de desenvolvimento são restritos à Vice-Presidência." }, { status: 403 }) };
  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  return { session, token, apiUrl };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar os registros da equipe.");
  return raw ? JSON.parse(raw) : null;
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const [profiles, evaluations, goals, feedbacks] = await Promise.all([
      db(ctx, "/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url,cargo,status&status=eq.ativo&order=nome_exibicao.asc"),
      db(ctx, "/vp_equipe_avaliacoes?select=*&order=criado_em.desc"),
      db(ctx, "/vp_equipe_metas?select=*&order=prazo.asc.nullslast,criado_em.desc"),
      db(ctx, "/vp_equipe_feedbacks?select=*&order=data_registro.desc,criado_em.desc"),
    ]);
    return NextResponse.json({ members: profiles || [], evaluations: evaluations || [], goals: goals || [], feedbacks: feedbacks || [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível carregar os dados da equipe." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const memberId = String(body.integrante_user_id || "").trim();
    if (!memberId) return NextResponse.json({ error: "Selecione uma integrante." }, { status: 400 });
    const member = await db(ctx, "/vp_perfis?select=user_id&user_id=eq." + encodeURIComponent(memberId) + "&status=eq.ativo");
    if (!Array.isArray(member) || !member.length) return NextResponse.json({ error: "Integrante ativa não encontrada." }, { status: 404 });
    let table = "";
    let payload: Record<string, unknown>;
    if (body.tipo_registro === "avaliacao") {
      const periodo = String(body.periodo || "").trim();
      if (!periodo) return NextResponse.json({ error: "Informe o período da avaliação." }, { status: 400 });
      const criterios = body.criterios && typeof body.criterios === "object" ? body.criterios : {};
      if (Object.values(criterios).some(value => !Number.isInteger(value) || Number(value) < 1 || Number(value) > 5)) return NextResponse.json({ error: "As notas devem ser de 1 a 5." }, { status: 400 });
      table = "vp_equipe_avaliacoes";
      payload = { integrante_user_id: memberId, avaliador_user_id: ctx.session.user.id, periodo, criterios, pontos_fortes: String(body.pontos_fortes || "").trim(), pontos_desenvolver: String(body.pontos_desenvolver || "").trim(), observacoes: String(body.observacoes || "").trim(), status: body.status === "finalizada" ? "finalizada" : "rascunho" };
    } else if (body.tipo_registro === "meta") {
      const titulo = String(body.titulo || "").trim();
      if (!titulo) return NextResponse.json({ error: "Informe o objetivo." }, { status: 400 });
      const progresso = Number(body.progresso || 0);
      if (!Number.isInteger(progresso) || progresso < 0 || progresso > 100) return NextResponse.json({ error: "O progresso deve ficar entre 0 e 100%." }, { status: 400 });
      table = "vp_equipe_metas";
      payload = { integrante_user_id: memberId, titulo, descricao: String(body.descricao || "").trim(), plano_acao: String(body.plano_acao || "").trim(), prazo: String(body.prazo || "").trim() || null, progresso, status: progresso === 100 ? "concluida" : "em_andamento", criado_por: ctx.session.user.id };
    } else if (body.tipo_registro === "feedback") {
      const registro = String(body.registro || "").trim();
      if (!registro) return NextResponse.json({ error: "Escreva o registro de acompanhamento." }, { status: 400 });
      const tipo = String(body.tipo || "acompanhamento");
      if (!["reconhecimento", "orientacao", "acompanhamento"].includes(tipo)) return NextResponse.json({ error: "Tipo de registro inválido." }, { status: 400 });
      table = "vp_equipe_feedbacks";
      payload = { integrante_user_id: memberId, autor_user_id: ctx.session.user.id, tipo, registro, data_registro: String(body.data_registro || "").trim() || new Date().toISOString().slice(0, 10) };
    } else return NextResponse.json({ error: "Tipo de registro inválido." }, { status: 400 });
    const saved = await db(ctx, "/" + table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });
    return NextResponse.json({ record: Array.isArray(saved) ? saved[0] : saved });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível salvar o registro." }, { status: 422 });
  }
}
