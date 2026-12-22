import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TaskRow = {
  id: string; titulo: string; descricao: string | null; status: string; prioridade: string;
  responsavel_user_id: string | null; para_todas_assessoras?: boolean; prazo: string | null;
};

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

const priorityLabel: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta", urgente: "Urgente" };
const eventLabel: Record<string, string> = {
  nova_tarefa: "Nova tarefa atribuída",
  prazo_alterado: "Prazo da tarefa alterado",
  responsavel_alterado: "Nova tarefa atribuída a você",
  tarefa_cancelada: "Tarefa cancelada",
};

async function notifyTask(ctx: { apiUrl: string; token: string }, task: TaskRow, event: keyof typeof eventLabel, userIds: string[] | null, actorId: string) {
  const recipients = await db(ctx, "/rpc/vp_processos_destinatarios", {
    method: "POST",
    body: JSON.stringify({ p_user_ids: userIds, p_todas: userIds === null }),
  });
  const list = Array.isArray(recipients) ? recipients as { user_id: string; email: string; nome: string }[] : [];
  const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://site-vp-nova-versao-vp-2027-git-nova-versao-vp-2027-rebeca-3f6a.vercel.app") + "/processos";
  const message = [
    "Título: " + task.titulo,
    "Descrição: " + (task.descricao || "Não informada"),
    "Prazo: " + (task.prazo ? new Date(task.prazo + "T12:00:00").toLocaleDateString("pt-BR") : "Sem prazo definido"),
    "Prioridade: " + (priorityLabel[task.prioridade] || task.prioridade),
    "Acesse o quadro de tarefas: " + appUrl,
  ].join("\n");
  const results: { userId: string; sent: boolean; error?: string }[] = [];
  for (const recipient of list) {
    let sent = false;
    let errorText = "";
    if (!scriptUrl || !secret) {
      errorText = "Integração de e-mail não configurada neste ambiente.";
    } else {
      try {
        const response = await fetch(scriptUrl, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "notify", notificationType: "tarefa", secret, to: recipient.email,
            subject: "[Tarefas VP] " + (eventLabel[event] || "Atualização de tarefa") + ": " + task.titulo,
            memberName: recipient.nome || "Assessora",
            description: message,
            amount: 0,
            reimbursementCode: "Tarefa " + task.id,
            appUrl,
          }),
          cache: "no-store", redirect: "follow",
        });
        const responseText = await response.text();
        let result: { ok?: boolean; error?: string; message?: string } | null = null;
        try { result = responseText ? JSON.parse(responseText) : null; } catch { result = null; }
        sent = response.ok && result?.ok === true;
        if (!sent) errorText = "Apps Script HTTP " + response.status + ": " + (result?.error || result?.message || responseText.slice(0, 300) || "Sem confirmação de envio.");
      } catch (error) {
        errorText = error instanceof Error ? error.message : "Falha de conexão com Apps Script.";
      }
    }
    try {
      await db(ctx, "/vp_notificacoes", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          destinatario_user_id: recipient.user_id,
          tipo: "tarefa_" + event,
          titulo: eventLabel[event] || "Atualização de tarefa",
          mensagem: task.titulo + (task.prazo ? " • Prazo: " + task.prazo : ""),
          link: "/processos",
        }),
      });
      await db(ctx, "/vp_auditoria", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          ator_user_id: actorId,
          usuario_afetado_id: recipient.user_id,
          acao: sent ? "email_tarefa_enviado" : "email_tarefa_falhou",
          entidade: "vp_tarefas",
          entidade_id: task.id,
          detalhes: { evento: event, sucesso: sent, erro: sent ? null : errorText },
        }),
      });
    } catch (logError) {
      console.error("[processos] Não foi possível registrar a notificação:", logError);
    }
    results.push({ userId: recipient.user_id, sent, ...(sent ? {} : { error: errorText }) });
  }
  return { total: list.length, sent: results.filter(item => item.sent).length, failed: results.filter(item => !item.sent).length, results };
}

function taskRecipients(task: TaskRow): string[] | null {
  if (task.para_todas_assessoras) return null;
  return task.responsavel_user_id ? [task.responsavel_user_id] : [];
}

export async function GET() {
  const ctx = await context("visualizar");
  if ("response" in ctx) return ctx.response;
  try {
    const [tasks, profiles, auditRows] = await Promise.all([
      db(ctx, "/vp_tarefas?select=*&order=prazo.asc.nullslast,criado_em.desc"),
      db(ctx, "/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url,status,cargo&status=eq.ativo&order=nome_exibicao.asc"),
      db(ctx, "/vp_auditoria?select=id,ator_user_id,acao,entidade_id,detalhes,ocorrido_em&entidade=eq.vp_tarefas&order=ocorrido_em.desc&limit=150").catch(() => []),
    ]);
    const allProfiles = Array.isArray(profiles) ? profiles : [];
    const members = new Map(allProfiles.map((p: { user_id: string; nome_exibicao: string; foto_perfil_url: string | null; cargo: string }) => [p.user_id, p]));
    const assessoras = allProfiles.filter((p: { cargo: string }) => p.cargo === "assessora");
    const history = (Array.isArray(auditRows) ? auditRows : []).map((entry: { ator_user_id: string | null }) => ({ ...entry, ator: entry.ator_user_id ? members.get(entry.ator_user_id) || null : null }));
    return NextResponse.json({ tasks: (Array.isArray(tasks) ? tasks : []).map((task: TaskRow & { criado_por?: string | null }) => ({ ...task, responsavel: task.responsavel_user_id ? members.get(task.responsavel_user_id) || null : null, solicitante: task.criado_por ? members.get(task.criado_por) || null : null })), members: assessoras, history });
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
    const allAssessors = body.para_todas_assessoras === true;
    const responsibleId = String(body.responsavel_user_id || "").trim() || null;
    if (!titulo) return NextResponse.json({ error: "Informe o título da tarefa." }, { status: 400 });
    if (!["a_fazer", "em_andamento", "concluida", "cancelada"].includes(status)) return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    if (!["baixa", "media", "alta", "urgente"].includes(prioridade)) return NextResponse.json({ error: "Prioridade inválida." }, { status: 400 });
    if (allAssessors && responsibleId) return NextResponse.json({ error: "Escolha todas as assessoras ou uma responsável, não os dois." }, { status: 400 });
    if (responsibleId) {
      const activeProfiles = await db(ctx, "/vp_perfis?select=user_id,cargo&user_id=eq." + encodeURIComponent(responsibleId) + "&status=eq.ativo&cargo=eq.assessora");
      if (!Array.isArray(activeProfiles) || !activeProfiles.some((profile: { user_id: string; cargo: string }) => profile.user_id === responsibleId && profile.cargo === "assessora")) {
        return NextResponse.json({ error: "Selecione uma assessora ativa como responsável pela execução da tarefa." }, { status: 400 });
      }
    }
    const rows = await db(ctx, "/vp_tarefas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      titulo, descricao: String(body.descricao || "").trim() || null, status, prioridade,
      responsavel_user_id: allAssessors ? null : responsibleId,
      para_todas_assessoras: allAssessors,
      prazo: String(body.prazo || "").trim() || null, criado_por: ctx.session.user.id,
    }) });
    const task = Array.isArray(rows) ? rows[0] as TaskRow : rows as TaskRow;
    try {
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: "tarefa_criada", entidade: "vp_tarefas", entidade_id: task.id, detalhes: { titulo, status, prioridade, prazo: task.prazo, responsavel_user_id: task.responsavel_user_id, para_todas_assessoras: allAssessors } }) });
    } catch (auditError) { console.error("[processos] Falha ao registrar criação:", auditError); }
    let emailSummary = { total: 0, sent: 0, failed: 0 };
    if (allAssessors || responsibleId) {
      try { emailSummary = await notifyTask(ctx, task, "nova_tarefa", allAssessors ? null : [responsibleId!], ctx.session.user.id); }
      catch (error) { console.error("[processos] Falha ao notificar nova tarefa:", error); emailSummary = { total: 0, sent: 0, failed: 1 }; }
    }
    return NextResponse.json({ task, emailSummary });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível criar a tarefa." }, { status: 422 }); }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context("editar");
  if ("response" in ctx) return ctx.response;
  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "Tarefa inválida." }, { status: 400 });
    const beforeRows = await db(ctx, "/vp_tarefas?select=*&id=eq." + encodeURIComponent(id));
    const before = Array.isArray(beforeRows) ? beforeRows[0] as TaskRow | undefined : undefined;
    if (!before) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404 });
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
    if (body.para_todas_assessoras !== undefined) patch.para_todas_assessoras = body.para_todas_assessoras === true;
    if (body.responsavel_user_id !== undefined) {
      const nextResponsibleId = String(body.responsavel_user_id || "").trim() || null;
      if (nextResponsibleId) {
        const activeProfiles = await db(ctx, "/vp_perfis?select=user_id,cargo&user_id=eq." + encodeURIComponent(nextResponsibleId) + "&status=eq.ativo&cargo=eq.assessora");
        if (!Array.isArray(activeProfiles) || !activeProfiles.some((profile: { user_id: string; cargo: string }) => profile.user_id === nextResponsibleId && profile.cargo === "assessora")) return NextResponse.json({ error: "Selecione uma assessora ativa como responsável pela execução da tarefa." }, { status: 400 });
      }
      patch.responsavel_user_id = nextResponsibleId;
    }
    if (patch.para_todas_assessoras === true && patch.responsavel_user_id) return NextResponse.json({ error: "Uma tarefa para todas as assessoras não pode ter responsável individual." }, { status: 400 });
    const rows = await db(ctx, "/vp_tarefas?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    const task = Array.isArray(rows) ? rows[0] as TaskRow | undefined : undefined;
    if (!task) return NextResponse.json({ error: "Tarefa não encontrada." }, { status: 404 });
    const changedFields = ["titulo", "descricao", "status", "prioridade", "prazo", "responsavel_user_id", "para_todas_assessoras"].filter((field) => JSON.stringify((before as unknown as Record<string, unknown>)[field]) !== JSON.stringify((task as unknown as Record<string, unknown>)[field]));
    try {
      await db(ctx, "/vp_auditoria", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ator_user_id: ctx.session.user.id, acao: task.status === "cancelada" && before.status !== "cancelada" ? "tarefa_cancelada" : task.status === "concluida" && before.status !== "concluida" ? "tarefa_concluida" : "tarefa_atualizada", entidade: "vp_tarefas", entidade_id: task.id, detalhes: { campos_alterados: changedFields, antes: Object.fromEntries(changedFields.map((field) => [field, (before as unknown as Record<string, unknown>)[field]])), depois: Object.fromEntries(changedFields.map((field) => [field, (task as unknown as Record<string, unknown>)[field]])) } }) });
    } catch (auditError) { console.error("[processos] Falha ao registrar alteração:", auditError); }
    const notifications: unknown[] = [];
    try {
      if (task.status === "cancelada" && before.status !== "cancelada") {
        notifications.push(await notifyTask(ctx, before, "tarefa_cancelada", taskRecipients(before), ctx.session.user.id));
      } else {
        if (task.prazo !== before.prazo) notifications.push(await notifyTask(ctx, task, "prazo_alterado", taskRecipients(task), ctx.session.user.id));
        if (task.responsavel_user_id !== before.responsavel_user_id || task.para_todas_assessoras !== before.para_todas_assessoras) {
          const ids = taskRecipients(task);
          if (ids === null || ids.length) notifications.push(await notifyTask(ctx, task, "responsavel_alterado", ids, ctx.session.user.id));
        }
      }
    } catch (error) { console.error("[processos] Falha ao enviar aviso de atualização:", error); }
    return NextResponse.json({ task, notifications });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar a tarefa." }, { status: 422 }); }
}
