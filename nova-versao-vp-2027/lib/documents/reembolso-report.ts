import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type ReembolsoData = Record<string, unknown> & {
  codigo?: number | string; membro_nome?: string; membro_email?: string | null; descricao?: string;
  valor_solicitado?: number | string; valor_aprovado?: number | string | null; observacoes?: string | null;
  data_despesa?: string | null; categoria?: string | null; fornecedor?: string | null;
  conta_origem?: string | null; conta_pagamento?: string | null;
  data_cadastro?: string; data_completo?: string | null; data_decisao?: string | null; data_pagamento?: string | null;
  status?: string; justificativa_decisao?: string | null; cadastrado_por?: string; decisao_por?: string | null; pago_por?: string | null;
};
type Attachment = { fileName: string; mimeType: string; bytes: Uint8Array };
type HistoryItem = { acao?: string; criado_em?: string; detalhes?: unknown; ator_user_id?: string };

const money = (v: unknown) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));
const date = (v: unknown, withTime = false) => {
  if (!v) return "—";
  const parsed = new Date(String(v));
  if (Number.isNaN(parsed.getTime())) return "—";
  return withTime ? parsed.toLocaleString("pt-BR") : parsed.toLocaleDateString("pt-BR");
};
const clean = (v: unknown) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim();
const optional = (v: unknown) => clean(v) || "—";
const actionLabels: Record<string, string> = {
  reembolso_cadastrado: "Solicitação cadastrada",
  reembolso_marcar_completo: "Solicitação marcada como completa",
  reembolso_aprovar: "Solicitação aprovada",
  reembolso_recusar: "Solicitação recusada",
  reembolso_pagar: "Pagamento registrado",
  reembolso_editar: "Solicitação atualizada",
};
function detailsText(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return clean(value) || "Nenhum detalhe adicional.";
  const details = value as Record<string, unknown>;
  const labels: Record<string, string> = {
    status: "Situação", valor_aprovado: "Valor aprovado", justificativa_decisao: "Justificativa",
    decisao: "Data da decisão", comprovante_drive_file_id: "Comprovante registrado no Drive",
    pagamento_em_processamento: "Pagamento em processamento",
  };
  const entries = Object.entries(details).filter(([key, val]) => key !== "comprovante_drive_file_id" && val !== null && val !== undefined && val !== "");
  return entries.length ? entries.map(([key, val]) => {
    const label = labels[key] || key.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
    const formatted = key.includes("valor") ? money(val) : typeof val === "boolean" ? (val ? "Sim" : "Não") : String(val);
    return label + ": " + formatted;
  }).join(" · ") : "Nenhum detalhe adicional.";
}

export async function createReembolsoFinalPdf(data: ReembolsoData, attachments: Attachment[], history: HistoryItem[]) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pink = rgb(0.72, 0.24, 0.43), dark = rgb(0.16, 0.16, 0.19), muted = rgb(0.42, 0.42, 0.46);
  const palePink = rgb(0.98, 0.94, 0.96);
  const W = 595.28, H = 841.89, margin = 48, maxWidth = W - margin * 2;
  let page = pdf.addPage([W, H]), y = H - 54;
  const newPage = () => { page = pdf.addPage([W, H]); y = H - 54; };
  const wrap = (value: string, size: number, font: typeof regular) => {
    const words = value.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? current + " " + word : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) current = candidate;
      else { lines.push(current); current = word; }
    }
    if (current) lines.push(current);
    return lines;
  };
  const line = (label: string, value: unknown) => {
    const text = optional(value);
    const lines = wrap(text, 9, regular);
    if (y < 70 + lines.length * 13) newPage();
    page.drawText(label.toUpperCase(), { x: margin, y, size: 7.2, font: bold, color: muted });
    y -= 14;
    for (const chunk of lines) {
      page.drawText(chunk, { x: margin, y, size: 9, font: regular, color: dark });
      y -= 13;
    }
    y -= 7;
  };
  const heading = (value: string) => {
    if (y < 105) newPage();
    y -= 7;
    page.drawRectangle({ x: margin - 7, y: y - 5, width: maxWidth + 14, height: 21, color: palePink });
    page.drawText(value.toUpperCase(), { x: margin, y, size: 9, font: bold, color: pink });
    y -= 27;
  };
  page.drawText("FARMÁCIA JR.  /  VICE-PRESIDÊNCIA", { x: margin, y, size: 8, font: bold, color: pink });
  y -= 34;
  page.drawText("RELATÓRIO FINAL DE REEMBOLSO", { x: margin, y, size: 18, font: bold, color: dark });
  y -= 24;
  page.drawText("Documento de controle interno · Protocolo #" + optional(data.codigo), { x: margin, y, size: 9, font: regular, color: muted });
  y -= 26;
  page.drawLine({ start: { x: margin, y }, end: { x: W - margin, y }, thickness: 1, color: rgb(0.9, 0.78, 0.82) });
  y -= 24;

  heading("1. Identificação da solicitação");
  line("Solicitante", data.membro_nome);
  if (clean(data.membro_email)) line("E-mail", data.membro_email);
  line("Descrição / justificativa", data.descricao);
  if (clean(data.categoria)) line("Categoria da despesa", data.categoria);
  if (clean(data.fornecedor)) line("Fornecedor / estabelecimento", data.fornecedor);
  line("Data da despesa", date(data.data_despesa));
  if (clean(data.observacoes)) line("Observações", data.observacoes);
  line("Cadastrado em", date(data.data_cadastro, true));
  line("Cadastrado por (ID interno)", data.cadastrado_por);

  heading("2. Valores");
  line("Valor solicitado", money(data.valor_solicitado));
  line("Valor aprovado", data.valor_aprovado == null ? "Não informado" : money(data.valor_aprovado));
  line("Valor pago", data.status === "pago" ? money(data.valor_aprovado ?? data.valor_solicitado) : "Não registrado");

  heading("3. Análise e decisão");
  line("Solicitação completa em", date(data.data_completo, true));
  line("Decisão em", date(data.data_decisao, true));
  line("Responsável pela decisão (ID interno)", data.decisao_por);
  line("Resultado", data.status === "pago" ? "Pago" : data.status);
  if (clean(data.justificativa_decisao)) line("Justificativa / observação da decisão", data.justificativa_decisao);

  heading("4. Pagamento");
  line("Data do pagamento", date(data.data_pagamento, true));
  line("Responsável pelo pagamento (ID interno)", data.pago_por);
  if (clean(data.conta_origem ?? data.conta_pagamento)) line("Conta de origem do pagamento", data.conta_origem ?? data.conta_pagamento);

  heading("5. Histórico de movimentações");
  if (!history.length) line("Histórico", "Nenhum evento adicional registrado.");
  for (const item of history) {
    const action = actionLabels[String(item.acao || "")] || String(item.acao || "Movimentação");
    line(date(item.criado_em, true) + " · " + action, "Responsável (ID interno): " + optional(item.ator_user_id) + " · " + detailsText(item.detalhes));
  }

  heading("6. Documentos comprobatórios");
  line("Quantidade de anexos incorporados", attachments.length);
  line("Conferência dos valores", "Os anexos foram incorporados ao relatório, mas os valores neles impressos não são extraídos nem conciliados automaticamente com o valor solicitado, aprovado ou pago. A conferência documental e financeira deve ser realizada antes do encerramento do processo.");
  line("Arquivos originais", "Os arquivos originais permanecem armazenados separadamente na pasta institucional da solicitação.");
  for (const p of pdf.getPages()) {
    p.drawText("USO INTERNO · VICE-PRESIDÊNCIA", { x: margin, y: 28, size: 7, font: bold, color: muted });
    p.drawText("Protocolo #" + optional(data.codigo), { x: W - margin - 75, y: 28, size: 7, font: regular, color: muted });
  }

  for (const attachment of attachments) {
    if (attachment.mimeType === "application/pdf") {
      const source = await PDFDocument.load(attachment.bytes, { ignoreEncryption: false });
      const copied = await pdf.copyPages(source, source.getPageIndices());
      copied.forEach(p => pdf.addPage(p));
    } else if (attachment.mimeType === "image/jpeg" || attachment.mimeType === "image/png") {
      const image = attachment.mimeType === "image/png" ? await pdf.embedPng(attachment.bytes) : await pdf.embedJpg(attachment.bytes);
      const p = pdf.addPage([W, H]);
      p.drawText("ANEXO COMPROBATÓRIO · " + optional(attachment.fileName).slice(0, 75), { x: margin, y: H - 42, size: 8, font: bold, color: pink });
      const maxW = W - margin * 2, maxH = H - 105;
      const scale = Math.min(maxW / image.width, maxH / image.height);
      const width = image.width * scale, height = image.height * scale;
      p.drawImage(image, { x: (W - width) / 2, y: (H - 70 - height) / 2, width, height });
      p.drawText("USO INTERNO · VICE-PRESIDÊNCIA", { x: margin, y: 28, size: 7, font: bold, color: muted });
    }
  }
  return new Uint8Array(await pdf.save());
}