import { timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Reminder = {
  tarefa_id: string;
  titulo: string;
  descricao: string | null;
  prioridade: string;
  prazo: string | Date;
  tipo_lembrete: "antes_3_dias" | "vence_hoje" | "atrasada";
  destinatario_user_id: string;
  destinatario_email: string;
  destinatario_nome: string;
};

const reminderLabels = {
  antes_3_dias: "Prazo em 3 dias",
  vence_hoje: "Prazo vence hoje",
  atrasada: "Tarefa em atraso",
} as const;

const priorityLabels: Record<string, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || "";
  const expected = secret ? "Bearer " + secret : "";
  if (!secret || !header || header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

function datePt(value: string | Date) {
  const normalized = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
  const parts = normalized.split("-");
  return parts.length === 3 ? parts.reverse().join("/") : normalized;
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const databaseUrl = process.env.TASK_REMINDERS_DATABASE_URL;
  const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const webhookSecret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
  if (!databaseUrl || !scriptUrl || !webhookSecret) {
    return NextResponse.json({ error: "A rotina de lembretes não está configurada por completo." }, { status: 503 });
  }

  try {
    const sql = neon(databaseUrl);
    const [dateRow] = await sql`SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS hoje`;
    const today = String(dateRow?.hoje || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) {
      return NextResponse.json({ error: "Não foi possível determinar a data local." }, { status: 503 });
    }

    const reminders = await sql`SELECT * FROM public.vp_cron_listar_lembretes_tarefas()` as unknown as Reminder[];
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://vp-farmaciajr.vercel.app") + "/processos";
    const summary = { encontrados: reminders.length, enviados: 0, falhas: 0, ignorados: 0 };

    for (const item of reminders) {
      const [claim] = await sql`
        SELECT public.vp_cron_reservar_lembrete_tarefa(
          ${item.tarefa_id}::uuid,
          ${item.tipo_lembrete},
          ${today}::date,
          ${item.destinatario_user_id}::uuid,
          ${item.destinatario_email}
        ) AS reservado
      `;
      if (!claim?.reservado) {
        summary.ignorados += 1;
        continue;
      }

      const label = reminderLabels[item.tipo_lembrete];
      const message = [
        label + ": " + item.titulo,
        "Descrição: " + (item.descricao || "Não informada"),
        "Prazo: " + datePt(item.prazo),
        "Prioridade: " + (priorityLabels[item.prioridade] || item.prioridade),
        "Acesse o quadro de tarefas: " + appUrl,
      ].join("\n");

      let sent = false;
      let errorMessage = "";
      try {
        const response = await fetch(scriptUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "notify",
            notificationType: "tarefa",
            secret: webhookSecret,
            to: item.destinatario_email,
            subject: "[Tarefas VP] " + label + ": " + item.titulo,
            memberName: item.destinatario_nome || "Assessora",
            description: message,
            amount: 0,
            reimbursementCode: "Tarefa " + item.tarefa_id,
            appUrl,
          }),
          cache: "no-store",
          redirect: "follow",
          signal: AbortSignal.timeout(25000),
        });
        const raw = await response.text();
        let result: { ok?: boolean; error?: string; message?: string } | null = null;
        try { result = raw ? JSON.parse(raw) : null; } catch { result = null; }
        sent = response.ok && result?.ok === true;
        if (!sent) errorMessage = "Apps Script HTTP " + response.status + ": " + (result?.error || result?.message || raw.slice(0, 300) || "Sem confirmação do envio.");
      } catch (error) {
        errorMessage = error instanceof Error ? error.message : "Falha ao conectar ao serviço de e-mail.";
      }

      await sql`
        SELECT public.vp_cron_finalizar_lembrete_tarefa(
          ${item.tarefa_id}::uuid,
          ${item.tipo_lembrete},
          ${today}::date,
          ${item.destinatario_user_id}::uuid,
          ${sent},
          ${sent ? null : errorMessage}
        )
      `;

      if (sent) summary.enviados += 1;
      else summary.falhas += 1;
    }

    return NextResponse.json({ ok: true, data: today, ...summary });
  } catch (error) {
    console.error("[task-reminders] Falha na rotina:", error);
    return NextResponse.json({ error: "Não foi possível processar os lembretes de tarefas." }, { status: 500 });
  }
}
