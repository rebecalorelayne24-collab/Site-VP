import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { createReembolsoFinalPdf } from "@/lib/documents/reembolso-report";

export const runtime = "nodejs";

// Registros de teste preservados no banco para rastreabilidade, mas ocultos da interface.
const HIDDEN_TEST_REEMBOLSO_IDS = ["c64a08e9-cf2f-4a62-ab4a-ee1bf30725ee", "ea2202aa-de04-43fc-b485-b76afc7b974c", "22a12caa-2128-473a-8172-bb984576f451", "6557386a-f5cf-497c-b176-e9383577a443", "a1a0f8fa-a813-482f-988e-ee08e64519bf", "6705b7cc-41e7-483f-a007-99b268c4b446", "7a5c3e48-ed63-46f1-9d2b-160100315d3a", "fca3616d-7969-4cd6-ad0f-ce56fad9a41d", "cf84a079-8f72-4801-ab43-eb1324d08b32", "df846365-c67a-41a7-a85a-62c46e16df32", "6a56694c-3ca0-4ffd-be9f-1ac0aa7d4cdc", "48e51dd4-c9ef-45ae-af30-f184fc26913a", "ffa6568b-648e-4870-864c-c047c793c4c6", "960907b4-52b3-4016-b994-194fe0605113", "ef42c155-bad6-4a53-a8ec-4e78b5943345"];
const HIDDEN_TEST_REEMBOLSO_SET = new Set(HIDDEN_TEST_REEMBOLSO_IDS);

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  const permissionsResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.reembolsos&user_id=eq." + encodeURIComponent(session.user.id), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
  const permissions = await permissionsResponse.json();
  if (!permissionsResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const role = (session.user as { role?: string }).role || "user";
  const isAdmin = role === "admin";
  const allowed = (action: string) => isAdmin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function generateFinalReport(ctx: { token: string; apiUrl: string }, reembolsoId: string) {
  const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
  if (!scriptUrl || !secret) throw new Error("A integração com o Google Drive não está configurada.");
  const rows = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?select=*&id=eq." + encodeURIComponent(reembolsoId));
  const item = Array.isArray(rows) ? rows[0] : null;
  if (!item || item.status !== "pago") throw new Error("O relatório só pode ser gerado após a confirmação do pagamento.");
  if (item.relatorio_final_drive_file_id && item.relatorio_final_drive_url) return { ok: true, alreadyExists: true, url: item.relatorio_final_drive_url };
  await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(reembolsoId), {
    method: "PATCH", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ relatorio_final_status: "gerando", relatorio_final_erro: null }),
  });
  try {
    const docs = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_documentos?select=*&reembolso_id=eq." + encodeURIComponent(reembolsoId));
    const history = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_historico?select=*&reembolso_id=eq." + encodeURIComponent(reembolsoId));
    const attachments: Array<{ fileName: string; mimeType: string; bytes: Uint8Array }> = [];
    let totalBytes = 0;
    for (const doc of (Array.isArray(docs) ? docs : [])) {
      if (!doc.drive_file_id) continue;
      const readResponse = await fetch(scriptUrl, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "readDriveFile", secret, fileId: doc.drive_file_id }),
        cache: "no-store", redirect: "follow",
      });
      const readResult = await readResponse.json().catch(() => null);
      if (!readResponse.ok || !readResult?.ok || typeof readResult.base64 !== "string") {
        throw new Error("Não foi possível recuperar o anexo " + String(doc.nome_arquivo || doc.drive_file_id) + " do Drive. " + (readResult?.error || "Resposta inválida do Apps Script."));
      }
      const mimeType = String(readResult.mimeType || doc.mime_type || "");
      if (!["application/pdf", "image/jpeg", "image/png"].includes(mimeType)) throw new Error("Tipo de anexo não permitido no relatório: " + mimeType);
      const bytes = Buffer.from(readResult.base64, "base64");
      totalBytes += bytes.byteLength;
      if (totalBytes > 24 * 1024 * 1024) throw new Error("Os anexos ultrapassam o limite de 24 MB para montar o relatório final.");
      attachments.push({ fileName: String(readResult.fileName || doc.nome_arquivo || "Anexo"), mimeType, bytes: new Uint8Array(bytes) });
    }
    if (!attachments.length) throw new Error("Nenhum comprovante foi encontrado para incorporar ao relatório.");
    const pdfBytes = await createReembolsoFinalPdf(item, attachments, Array.isArray(history) ? history : []);
    const month = String(item.data_cadastro || new Date().toISOString()).slice(0, 7);
    const upload = await fetch(scriptUrl, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload", secret, reembolsoCode: String(item.codigo),
        memberName: String(item.membro_nome || "Membro"), month,
        fileName: "Relatório final de reembolso - " + String(item.codigo) + ".pdf",
        mimeType: "application/pdf", base64: Buffer.from(pdfBytes).toString("base64"),
      }),
      cache: "no-store", redirect: "follow",
    });
    const uploadResult = await upload.json().catch(() => null);
    if (!upload.ok || !uploadResult?.ok || !uploadResult.fileId) {
      throw new Error("O PDF foi montado, mas não foi possível salvá-lo no Drive. " + (uploadResult?.error || "Resposta inválida do Apps Script."));
    }
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(reembolsoId), {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        relatorio_final_drive_file_id: uploadResult.fileId,
        relatorio_final_drive_url: uploadResult.webViewLink || null,
        relatorio_final_gerado_em: new Date().toISOString(),
        relatorio_final_status: "gerado",
        relatorio_final_erro: null,
      }),
    });
    return { ok: true, url: uploadResult.webViewLink || null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha desconhecida ao gerar o relatório.";
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(reembolsoId), {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ relatorio_final_status: "erro", relatorio_final_erro: message.slice(0, 1500) }),
    }).catch(() => null);
    return { ok: false, error: message };
  }
}

async function requestData(apiUrl: string, token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const body = await response.text();
  if (!response.ok) throw new Error(body || "Falha ao acessar os dados.");
  return body ? JSON.parse(body) : null;
}

export async function GET(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Você não tem permissão para visualizar os reembolsos." }, { status: 403 });
  try {
    const month = request.nextUrl.searchParams.get("month");
    let path = "/vp_reembolsos?select=*&id=not.in.(" + HIDDEN_TEST_REEMBOLSO_IDS.join(",") + ")&order=data_cadastro.desc";
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const start = month + "-01";
      const endDate = new Date(Number(month.slice(0,4)), Number(month.slice(5,7)), 1);
      const end = endDate.toISOString().slice(0,10);
      path += "&and=(data_cadastro.gte." + start + "T00:00:00-03:00,data_cadastro.lt." + end + "T00:00:00-03:00)";
    }
    const rows = await requestData(ctx.apiUrl, ctx.token, path);
    const notificationRows = ctx.allowed("aprovar") ? await requestData(ctx.apiUrl, ctx.token, "/vp_notificacoes?select=*&order=criado_em.desc&limit=100") : [];
    const notifications = Array.isArray(notificationRows) ? notificationRows.filter((item: { reembolso_id?: string | null }) => !item.reembolso_id || !HIDDEN_TEST_REEMBOLSO_SET.has(item.reembolso_id)).slice(0, 20) : [];
    const isAdmin = ((ctx.session.user as { role?: string }).role || "user") === "admin";
    return NextResponse.json({ rows, notifications, canCreate: ctx.allowed("cadastrar"), canEdit: ctx.allowed("editar"), canApprove: ctx.allowed("aprovar"), canPay: isAdmin });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erro ao carregar reembolsos." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("cadastrar")) return NextResponse.json({ error: "Você não tem permissão para cadastrar reembolsos." }, { status: 403 });
  try {
    const form = await request.formData();
    const membro_nome = String(form.get("membro_nome") || "").trim();
    const descricao = String(form.get("descricao") || "").trim();
    const valor = Number(form.get("valor_solicitado"));
    if (!membro_nome || !descricao || !Number.isFinite(valor) || valor <= 0) return NextResponse.json({ error: "Informe membro, descrição e um valor válido." }, { status: 400 });
    const files = form.getAll("documents").filter((item): item is File => item instanceof File && item.size > 0);
    const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
    const maxBytes = 8 * 1024 * 1024;
    for (const file of files) {
      if (!allowedTypes.has(file.type)) return NextResponse.json({ error: "Anexe somente PDF, JPG ou PNG." }, { status: 400 });
      if (file.size > maxBytes) return NextResponse.json({ error: "Cada anexo deve ter no máximo 8 MB." }, { status: 400 });
    }
    const complete = form.get("completo") === "true";
    const row = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos", {
      method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ membro_nome, membro_email: String(form.get("membro_email") || "") || null, descricao, valor_solicitado: valor, data_despesa: String(form.get("data_despesa") || "") || null, categoria: String(form.get("categoria") || "") || null, fornecedor: String(form.get("fornecedor") || "") || null, observacoes: String(form.get("observacoes") || "") || null, status: complete ? "completo" : "pendente_complemento", data_completo: complete ? new Date().toISOString() : null, cadastrado_por: ctx.session.user.id }),
    });
    const created = Array.isArray(row) ? row[0] : row;
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: created.id, ator_user_id: ctx.session.user.id, acao: "reembolso_cadastrado", detalhes: { status: created.status } }) });
    const vpRecipients = await requestData(ctx.apiUrl, ctx.token, "/rpc/vp_vice_presidente_destinatario", { method: "POST", body: "{}" });
    const vpRecipient = Array.isArray(vpRecipients) ? vpRecipients[0] : null;
    if (vpRecipient?.user_id) {
      await requestData(ctx.apiUrl, ctx.token, "/vp_notificacoes", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ destinatario_user_id: vpRecipient.user_id, tipo: "novo_reembolso", titulo: "Novo pedido de reembolso", mensagem: "O pedido #" + created.codigo + " de " + membro_nome + " foi cadastrado e aguarda análise.", link: "/reembolsos", reembolso_id: created.id }) });
    }
    let emailSent = false;
    let emailDiagnostic = vpRecipient?.email
      ? "As variáveis GOOGLE_APPS_SCRIPT_URL e/ou GOOGLE_DRIVE_WEBHOOK_SECRET não estão configuradas neste ambiente."
      : "Não foi encontrada uma Vice-Presidente ativa com e-mail cadastrado para receber a notificação.";
    const mailScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL, mailSecret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
    if (mailScriptUrl && mailSecret && vpRecipient?.email) {
      try {
        const mailResponse = await fetch(mailScriptUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "notify", secret: mailSecret, to: vpRecipient.email, subject: "Novo pedido de reembolso #" + created.codigo + " - Farmácia Jr.", memberName: membro_nome, description: descricao, amount: valor, reimbursementCode: created.codigo, appUrl: (process.env.NEXT_PUBLIC_APP_URL || "https://site-vp-nova-versao-vp-2027-git-nova-versao-vp-2027-rebeca-3f6a.vercel.app") + "/reembolsos" }), cache: "no-store", redirect: "follow" });
        const responseText = await mailResponse.text();
        let mailResult: { ok?: boolean; error?: string; message?: string } | null = null;
        try { mailResult = responseText ? JSON.parse(responseText) : null; } catch { mailResult = null; }
        emailSent = !!(mailResponse.ok && mailResult?.ok === true);
        const contentType = mailResponse.headers.get("content-type") || "não informado";
        emailDiagnostic = emailSent
          ? "O Apps Script confirmou o envio do e-mail."
          : "Apps Script respondeu HTTP " + mailResponse.status + " (" + contentType + "). " + (mailResult?.error || mailResult?.message || responseText.slice(0, 500) || "Resposta vazia ou sem confirmação de envio.");
        if (!emailSent) console.warn("[reembolsos] Falha no aviso por e-mail:", { status: mailResponse.status, contentType, response: responseText.slice(0, 1200) });
      } catch (mailError) {
        emailDiagnostic = "Não foi possível conectar ao Apps Script: " + (mailError instanceof Error ? mailError.message : "erro de conexão desconhecido.");
        console.error("[reembolsos] Erro ao chamar Apps Script para e-mail:", mailError);
      }
    }

    if (files.length) {
      const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
      const secret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
      if (!scriptUrl || !secret) return NextResponse.json({ error: "O reembolso foi cadastrado, mas a integração com o Drive ainda não está configurada. Os anexos não foram enviados.", reembolsoId: created.id }, { status: 503 });
      const tipoDocumento = String(form.get("tipo_documento") || "nota_fiscal");
      const validDocumentTypes = new Set(["nota_fiscal", "recibo", "outro"]);
      if (!validDocumentTypes.has(tipoDocumento)) return NextResponse.json({ error: "Tipo de documento inválido.", reembolsoId: created.id }, { status: 400 });
      const monthFolder = String(created.data_cadastro || new Date().toISOString()).slice(0, 7);
      for (const file of files) {
        const bytes = Buffer.from(await file.arrayBuffer());
        const payload = { action: "upload", secret, reembolsoCode: String(created.codigo), memberName: membro_nome, month: monthFolder, fileName: file.name, mimeType: file.type, base64: bytes.toString("base64") };
        const driveResponse = await fetch(scriptUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store", redirect: "follow" });
        const driveResult = await driveResponse.json().catch(() => null);
        if (!driveResponse.ok || !driveResult?.ok) return NextResponse.json({ error: "O reembolso foi cadastrado, mas um anexo não pôde ser salvo no Drive. " + (driveResult?.error || "Verifique a integração."), reembolsoId: created.id }, { status: 502 });
        await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_documentos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: created.id, nome_arquivo: file.name, mime_type: file.type, tamanho_bytes: file.size, drive_file_id: driveResult.fileId, drive_web_view_link: driveResult.webViewLink, drive_folder_id: driveResult.folderId, enviado_por: ctx.session.user.id, tipo_documento: tipoDocumento }) });
      }
    }
    return NextResponse.json({ row: created, documentsUploaded: files.length, emailSent, emailDiagnostic });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível cadastrar." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  try {
    const contentType = request.headers.get("content-type") || "";
    const isMultipart = contentType.includes("multipart/form-data");
    const form = isMultipart ? await request.formData() : null;
    const body = form ? Object.fromEntries(form.entries()) : await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const action = body.action;
    if (action === "marcar_todas_notificacoes_lidas") {
      if (!ctx.allowed("aprovar")) return NextResponse.json({ error: "Você não tem permissão para atualizar notificações de reembolsos." }, { status: 403 });
      await requestData(ctx.apiUrl, ctx.token, "/vp_notificacoes?lida_em=is.null", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ lida_em: new Date().toISOString() }) });
      return NextResponse.json({ ok: true });
    }
    if (action === "marcar_notificacao_lida") {
      if (!ctx.allowed("aprovar")) return NextResponse.json({ error: "Você não tem permissão para atualizar notificações de reembolsos." }, { status: 403 });
      const notificationId = typeof body.notificationId === "string" ? body.notificationId : "";
      if (!notificationId) return NextResponse.json({ error: "Notificação inválida." }, { status: 400 });
      await requestData(ctx.apiUrl, ctx.token, "/vp_notificacoes?id=eq." + encodeURIComponent(notificationId), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ lida_em: new Date().toISOString() }) });
      return NextResponse.json({ ok: true });
    }
    if (action === "gerar_relatorio") {
      const isAdmin = ((ctx.session.user as { role?: string }).role || "user") === "admin";
      if (!isAdmin) return NextResponse.json({ error: "Somente a Vice-Presidente pode gerar novamente o relatório final." }, { status: 403 });
      if (!id) return NextResponse.json({ error: "Reembolso inválido." }, { status: 400 });
      const result = await generateFinalReport(ctx, id);
      return result.ok ? NextResponse.json({ reportGenerated: true, reportUrl: result.url, alreadyExists: !!result.alreadyExists }) : NextResponse.json({ reportGenerated: false, error: result.error }, { status: 502 });
    }
    if (!id) return NextResponse.json({ error: "Reembolso inválido." }, { status: 400 });
    const isAdmin = ((ctx.session.user as { role?: string }).role || "user") === "admin";
    if (action === "pagar" && !isAdmin) return NextResponse.json({ error: "Somente a Vice-Presidente pode registrar pagamentos." }, { status: 403 });
    const approveAction = action === "aprovar" || action === "recusar";
    if (approveAction ? !ctx.allowed("aprovar") : !ctx.allowed("editar")) return NextResponse.json({ error: "Você não tem permissão para esta ação." }, { status: 403 });
    const currentRows = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?select=id,status,valor_solicitado,valor_aprovado,pagamento_em_processamento&id=eq." + encodeURIComponent(id));
    const current = Array.isArray(currentRows) ? currentRows[0] : null;
    if (!current) return NextResponse.json({ error: "Reembolso não encontrado." }, { status: 404 });
    const expectedStatus: Record<string, string> = { marcar_completo: "pendente_complemento", aprovar: "completo", recusar: "completo", pagar: "aprovado" };
    if (!expectedStatus[action]) return NextResponse.json({ error: "Ação não reconhecida." }, { status: 400 });
    if (current.status !== expectedStatus[action] || current.pagamento_em_processamento) {
      return NextResponse.json({ error: "A situação deste reembolso mudou ou a ação já está em andamento. Atualize a lista antes de tentar novamente." }, { status: 409 });
    }
    let patch: Record<string, unknown> = {};
    let audit = action;
    if (action === "marcar_completo") patch = { status: "completo", data_completo: new Date().toISOString() };
    else if (action === "aprovar") {
      const amount = Number(body.valor_aprovado);
      if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Informe o valor aprovado." }, { status: 400 });
      patch = { status: "aprovado", valor_aprovado: amount, data_decisao: new Date().toISOString(), decisao_por: ctx.session.user.id, justificativa_decisao: body.justificativa || null };
    } else if (action === "recusar") {
      const reason = typeof body.justificativa === "string" ? body.justificativa.trim() : "";
      if (!reason) return NextResponse.json({ error: "Informe o motivo da recusa." }, { status: 400 });
      patch = { status: "recusado", data_decisao: new Date().toISOString(), decisao_por: ctx.session.user.id, justificativa_decisao: reason };
    } else if (action === "pagar") {
      const file = form?.get("comprovante");
      if (!(file instanceof File) || file.size <= 0) return NextResponse.json({ error: "Anexe o comprovante do pagamento." }, { status: 400 });
      if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size > 8 * 1024 * 1024) return NextResponse.json({ error: "O comprovante deve ser PDF, JPG ou PNG de até 8 MB." }, { status: 400 });
      const claimed = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(id) + "&status=eq.aprovado&pagamento_em_processamento=eq.false", { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ pagamento_em_processamento: true }) });
      if (!Array.isArray(claimed) || !claimed[0]) return NextResponse.json({ error: "Este pagamento já foi iniciado ou o reembolso não está mais aprovado. Atualize a lista." }, { status: 409 });
      const existing = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?select=id,codigo,data_cadastro,membro_nome&id=eq." + encodeURIComponent(id));
      if (!Array.isArray(existing) || !existing[0]) return NextResponse.json({ error: "Reembolso não encontrado." }, { status: 404 });
      const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL, secret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
      if (!scriptUrl || !secret) return NextResponse.json({ error: "A integração com o Google Drive não está configurada." }, { status: 503 });
      const bytes = Buffer.from(await file.arrayBuffer());
      const payload = { action: "upload", secret, reembolsoCode: String(existing[0].codigo), memberName: String(existing[0].membro_nome || "Membro"), month: String(existing[0].data_cadastro).slice(0, 7), fileName: "Comprovante de pagamento - " + file.name, mimeType: file.type, base64: bytes.toString("base64") };
      const driveResponse = await fetch(scriptUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store", redirect: "follow" });
      const driveResult = await driveResponse.json().catch(() => null);
      if (!driveResponse.ok || !driveResult?.ok) {
        await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(id) + "&status=eq.aprovado&pagamento_em_processamento=eq.true", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ pagamento_em_processamento: false }) });
        return NextResponse.json({ error: "Não foi possível salvar o comprovante no Drive. " + (driveResult?.error || "") }, { status: 502 });
      }
      await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_documentos", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: id, nome_arquivo: file.name, mime_type: file.type, tamanho_bytes: file.size, drive_file_id: driveResult.fileId, drive_web_view_link: driveResult.webViewLink, drive_folder_id: driveResult.folderId, enviado_por: ctx.session.user.id, tipo_documento: "comprovante_pagamento" }) });
      patch = { status: "pago", data_pagamento: new Date().toISOString(), pago_por: ctx.session.user.id, comprovante_drive_file_id: driveResult.fileId, comprovante_drive_url: driveResult.webViewLink };
    } else return NextResponse.json({ error: "Ação não reconhecida." }, { status: 400 });
    const statusFilter = action === "pagar" ? "status=eq.aprovado&pagamento_em_processamento=eq.true" : "status=eq." + encodeURIComponent(expectedStatus[action]);
    if (action === "pagar") patch.pagamento_em_processamento = false;
    const rows = await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(id) + "&" + statusFilter, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
    if (!Array.isArray(rows) || !rows[0]) {
      if (action === "pagar") await requestData(ctx.apiUrl, ctx.token, "/vp_reembolsos?id=eq." + encodeURIComponent(id) + "&status=eq.aprovado&pagamento_em_processamento=eq.true", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ pagamento_em_processamento: false }) });
      return NextResponse.json({ error: "A situação do reembolso mudou durante a operação. Nenhuma alteração de status foi aplicada; atualize a lista." }, { status: 409 });
    }
    await requestData(ctx.apiUrl, ctx.token, "/vp_reembolso_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reembolso_id: id, ator_user_id: ctx.session.user.id, acao: "reembolso_" + audit, detalhes: patch }) });
    if (action === "pagar") {
      const report = await generateFinalReport(ctx, id);
      return NextResponse.json({ row: rows[0], reportGenerated: report.ok, reportUrl: report.ok ? report.url : null, reportError: report.ok ? null : report.error });
    }
    return NextResponse.json({ row: rows[0] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar." }, { status: 500 });
  }
}
