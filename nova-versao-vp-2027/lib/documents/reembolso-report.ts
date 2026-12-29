import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type ReembolsoData = Record<string, unknown> & {
  codigo?: number | string; membro_nome?: string; membro_email?: string | null; descricao?: string;
  valor_solicitado?: number | string; valor_aprovado?: number | string | null; observacoes?: string | null; data_despesa?: string | null; categoria?: string | null; fornecedor?: string | null; conta_origem?: string | null; conta_pagamento?: string | null;
  data_cadastro?: string; data_completo?: string | null; data_decisao?: string | null; data_pagamento?: string | null;
  status?: string; justificativa_decisao?: string | null; cadastrado_por?: string; decisao_por?: string | null; pago_por?: string | null;
};
type Attachment = { fileName: string; mimeType: string; bytes: Uint8Array };
type HistoryItem = { acao?: string; criado_em?: string; detalhes?: unknown; ator_user_id?: string };

const money = (v: unknown) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));
const date = (v: unknown) => v ? new Date(String(v)).toLocaleString("pt-BR") : "—";
const clean = (v: unknown) => String(v ?? "—").replace(/[\r\n\t]+/g, " ").trim() || "—";

export async function createReembolsoFinalPdf(data: ReembolsoData, attachments: Attachment[], history: HistoryItem[]) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pink = rgb(0.72, 0.24, 0.43), dark = rgb(0.16, 0.16, 0.19), muted = rgb(0.42, 0.42, 0.46);
  const W = 595.28, H = 841.89, margin = 48;
  let page = pdf.addPage([W, H]), y = H - 54;
  const line = (label: string, value: unknown) => {
    if (y < 72) { page = pdf.addPage([W, H]); y = H - 54; }
    page.drawText(label.toUpperCase(), { x: margin, y, size: 7.5, font: bold, color: muted });
    const text = clean(value);
    const max = 88;
    const chunks = text.match(new RegExp(".{1," + max + "}(?:\\s|$)", "g")) || [text];
    y -= 15;
    for (const chunk of chunks) {
      if (y < 62) { page = pdf.addPage([W, H]); y = H - 54; }
      page.drawText(chunk.trim(), { x: margin, y, size: 9, font: regular, color: dark });
      y -= 13;
    }
    y -= 5;
  };
  const heading = (value: string) => {
    if (y < 95) { page = pdf.addPage([W, H]); y = H - 54; }
    y -= 9;
    page.drawText(value.toUpperCase(), { x: margin, y, size: 10, font: bold, color: pink });
    y -= 20;
  };
  page.drawText("FARMÁCIA JR.  /  VICE-PRESIDÊNCIA", { x: margin, y, size: 8, font: bold, color: pink });
  y -= 34;
  page.drawText("RELATÓRIO FINAL DE REEMBOLSO", { x: margin, y, size: 19, font: bold, color: dark });
  y -= 25;
  page.drawText("Documento de controle interno · Protocolo #" + clean(data.codigo), { x: margin, y, size: 9, font: regular, color: muted });
  y -= 30;
  page.drawLine({ start: { x: margin, y }, end: { x: W - margin, y }, thickness: 1, color: rgb(0.9, 0.78, 0.82) });
  y -= 25;
  heading("1. Identificação da solicitação");
  line("Solicitante", data.membro_nome);
  line("E-mail", data.membro_email);
  line("Descrição / justificativa", data.descricao);
  line("Categoria da despesa", data.categoria);
  line("Fornecedor / estabelecimento", data.fornecedor);
  line("Data da despesa", date(data.data_despesa));
  line("Observações", data.observacoes);
  line("Cadastrado em", date(data.data_cadastro));
  line("Cadastrado por (ID interno)", data.cadastrado_por);
  heading("2. Valores");
  line("Valor solicitado", money(data.valor_solicitado));
  line("Valor aprovado", data.valor_aprovado == null ? "—" : money(data.valor_aprovado));
  line("Valor pago", data.status === "pago" ? money(data.valor_aprovado ?? data.valor_solicitado) : "—");
  heading("3. Análise e decisão");
  line("Solicitação completa em", date(data.data_completo));
  line("Decisão em", date(data.data_decisao));
  line("Responsável pela decisão (ID interno)", data.decisao_por);
  line("Resultado", data.status);
  line("Justificativa / observação da decisão", data.justificativa_decisao);
  heading("4. Pagamento");
  line("Data do pagamento", date(data.data_pagamento));
  line("Responsável pelo pagamento (ID interno)", data.pago_por);
  line("Conta de origem do pagamento", data.conta_origem ?? data.conta_pagamento);
  heading("5. Histórico de movimentações");
  if (!history.length) line("Histórico", "Nenhum evento adicional registrado.");
  for (const item of history) {
    line(date(item.criado_em) + " · " + clean(item.acao), "Responsável (ID): " + clean(item.ator_user_id) + " · Detalhes: " + JSON.stringify(item.detalhes ?? {}));
  }
  heading("6. Documentos comprobatórios");
  line("Quantidade de anexos incorporados", attachments.length);
  line("Observação", "Os arquivos originais permanecem armazenados separadamente na pasta institucional da solicitação.");
  const first = pdf.getPages()[0];
  first.drawText("USO INTERNO · VICE-PRESIDÊNCIA", { x: margin, y: 30, size: 7, font: bold, color: muted });
  for (const attachment of attachments) {
    if (attachment.mimeType === "application/pdf") {
      const source = await PDFDocument.load(attachment.bytes, { ignoreEncryption: false });
      const copied = await pdf.copyPages(source, source.getPageIndices());
      copied.forEach(p => pdf.addPage(p));
    } else if (attachment.mimeType === "image/jpeg" || attachment.mimeType === "image/png") {
      const image = attachment.mimeType === "image/png" ? await pdf.embedPng(attachment.bytes) : await pdf.embedJpg(attachment.bytes);
      const p = pdf.addPage([W, H]);
      p.drawText("ANEXO COMPROBATÓRIO · " + clean(attachment.fileName).slice(0, 75), { x: margin, y: H - 42, size: 8, font: bold, color: pink });
      const maxW = W - margin * 2, maxH = H - 105;
      const scale = Math.min(maxW / image.width, maxH / image.height);
      const width = image.width * scale, height = image.height * scale;
      p.drawImage(image, { x: (W - width) / 2, y: (H - 70 - height) / 2, width, height });
    }
  }
  return new Uint8Array(await pdf.save());
}
