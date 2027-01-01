"use client";

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  PageNumber,
  Paragraph,
  Packer,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

type EventData = {
  nome: string; tipo: string; data_inicio: string | null; data_fim: string | null;
  local: string | null; coordenador: string | null; diretoria_setor: string | null;
  assessora_responsavel_nome?: string | null; assessora_suplente_nome?: string | null;
  publico_estimado: number | null; orcamento_limite: number | null;
  receita_prevista: number | null; objetivos: string | null; status: string;
};
type Item = {
  id: string; tipo: string; titulo: string; fornecedor: string | null;
  valor_previsto: number | null; valor_realizado: number | null; status: string;
  observacoes: string | null;
};
type Sale = { id: string; produto: string; quantidade: number; valor_unitario: number; total: number; data_venda: string | null };

const FONT = "Arial";
const BLACK = "000000";
const PINK = "C85C91";
const GREY = "666666";
const PAGE_WIDTH = 11906;
const CONTENT_WIDTH = 8906;
const border = { style: BorderStyle.SINGLE, size: 4, color: "D9D9D9" };
const noBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

const fmtMoney = (v: number | null | undefined) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v.length === 10 ? v + "T12:00:00" : v).toLocaleDateString("pt-BR") : "Não informado";

async function imageBytes(path: string): Promise<Uint8Array> {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error("Não foi possível carregar a imagem institucional: " + path);
  return new Uint8Array(await response.arrayBuffer());
}
function pngSize(data: Uint8Array) {
  if (data.length < 24) throw new Error("Imagem PNG inválida.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
function fittedImage(data: Uint8Array, maxWidth: number, maxHeight: number) {
  const { width, height } = pngSize(data);
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return new ImageRun({
    type: "png",
    data,
    transformation: { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) },
  });
}
function run(text: string, options: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}) {
  return new TextRun({ text, font: FONT, size: options.size ?? 24, bold: options.bold, color: options.color ?? BLACK, italics: options.italics });
}
function body(text: string, opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; firstLine?: number; bold?: boolean } = {}) {
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.JUSTIFIED,
    indent: opts.firstLine === 0 ? undefined : { firstLine: 709 },
    spacing: { line: 360, lineRule: "auto", before: 0, after: 120 },
    children: [run(text, { bold: opts.bold })],
  });
}
function heading(text: string, level: 1 | 2 | 3 = 1) {
  return new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
    keepNext: true,
    spacing: { before: level === 1 ? 300 : 220, after: 140, line: 360 },
    children: [run(text, { bold: true, size: 28 })],
  });
}
function cell(text: string, header = false, width?: number) {
  return new TableCell({
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    shading: header ? { type: ShadingType.CLEAR, fill: "FCEEF4" } : undefined,
    margins: { top: 90, bottom: 90, left: 110, right: 110 },
    borders: { top: border, bottom: border, left: border, right: border },
    children: [new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: 300, after: 0 },
      children: [run(text, { bold: header, size: 22 })],
    })],
  });
}
function dataTable(rows: string[][], header = false) {
  const columnCount = Math.max(1, ...rows.map(row => row.length));
  const baseWidth = Math.floor(CONTENT_WIDTH / columnCount);
  const widths = Array.from({ length: columnCount }, (_, index) =>
    index === columnCount - 1 ? CONTENT_WIDTH - baseWidth * (columnCount - 1) : baseWidth
  );
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map((row, ri) => new TableRow({
      cantSplit: true,
      children: row.map((value, index) => cell(value, header && ri === 0, widths[index])),
    })),
  });
}
function metricTable(values: [string, string][]) {
  const rows: TableRow[] = [];
  for (let i = 0; i < values.length; i += 2) {
    const a = values[i], b = values[i + 1];
    rows.push(new TableRow({ children: [
      new TableCell({ width: { size: 4453, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: "F8F8F8" }, margins: { top: 120, bottom: 120, left: 140, right: 140 }, borders: { top: border, bottom: border, left: border, right: border }, children: [new Paragraph({ children: [run(a[0], { size: 20, color: GREY })] }), new Paragraph({ children: [run(a[1], { bold: true, size: 25 })] })] }),
      new TableCell({ width: { size: 4453, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, fill: "F8F8F8" }, margins: { top: 120, bottom: 120, left: 140, right: 140 }, borders: { top: border, bottom: border, left: border, right: border }, children: b ? [new Paragraph({ children: [run(b[0], { size: 20, color: GREY })] }), new Paragraph({ children: [run(b[1], { bold: true, size: 25 })] })] : [new Paragraph({ children: [] })] }),
    ] }));
  }
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, columnWidths: [4453, 4453], rows });
}

export async function downloadEventReportDocx(args: {
  event: EventData; items: Item[]; sales: Sale[]; stage: string; generatedAt: string;
  planned: number; actual: number; revenue: number; expenses: number; filename: string;
}) {
  const [logo, symbol, waves, watermark] = await Promise.all([
    imageBytes("/timbrado/logo.png"), imageBytes("/timbrado/simbolo.png"),
    imageBytes("/timbrado/ondas.png"), imageBytes("/timbrado/marca-dagua.png"),
  ]);
  const e = args.event;
  const logoHeader = fittedImage(logo, 1250, 520);
  const header = new Header({ children: [
    new Paragraph({
      tabStops: [{ type: "right", position: CONTENT_WIDTH }],
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: PINK, space: 7 } },
      spacing: { after: 100 },
      children: [
        run("Departamento de Vice-Presidência", { size: 20, bold: true }),
        new TextRun({ text: "\t", font: FONT, size: 20 }),
        logoHeader,
      ],
    }),
  ]});
  const footer = new Footer({ children: [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      border: { top: { style: BorderStyle.SINGLE, size: 5, color: "D9A8BF", space: 6 } },
      spacing: { before: 80 },
      children: [
        run("Farmácia Jr. Consultoria — Formulando soluções  |  farmaciajr.com  |  (31) 97211-0517", { size: 16, color: GREY }),
        run("     •     Página ", { size: 16, color: GREY }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY }),
      ],
    }),
  ]});

  const cover: (Paragraph | Table)[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600, after: 100 }, children: [run("Departamento de Vice-Presidência", { size: 24, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 150, after: 420 }, children: [fittedImage(logo, 2600, 1150)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 700, after: 160 }, children: [fittedImage(symbol, 900, 1000)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 220, after: 180 }, children: [run("RELATÓRIO INSTITUCIONAL", { size: 22, bold: true, color: PINK })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100, after: 220 }, children: [run("Planejamento, Acompanhamento\ne Resultados do Evento", { size: 32, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100, after: 260 }, children: [run(e.nome, { size: 28, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 250, after: 150 }, children: [fittedImage(watermark, 1900, 1500)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 220, after: 100 }, children: [run(fmtDate(args.generatedAt), { size: 22, color: GREY })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 }, children: [fittedImage(waves, 7200, 900)] }),
  ];

  const content: any[] = [
    new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 220 }, children: [run("Sumário", { size: 28, bold: true })] }),
    ...["1. Identificação do evento","2. Planejamento e acompanhamento financeiro","3. Produtos e vendas","4. Resultado financeiro preliminar","5. Observações e pendências","6. Considerações finais"].map(label => new Paragraph({ spacing: { line: 360, after: 100 }, indent: { left: 360 }, children: [run(label)] })),
    new Paragraph({ pageBreakBefore: true, children: [] }),
    heading("1. Identificação do evento"),
    body("Este documento consolida as informações de planejamento, execução e resultados do evento, com base nos registros mantidos pela Vice-Presidência."),
    metricTable([["Etapa do documento", args.stage], ["Emitido em", fmtDate(args.generatedAt)]]),
    dataTable([
      ["Informação", "Registro"],
      ["Evento", e.nome], ["Tipo", e.tipo], ["Data", e.data_fim ? fmtDate(e.data_inicio) + " a " + fmtDate(e.data_fim) : fmtDate(e.data_inicio)],
      ["Local", e.local || "Não informado"], ["Coordenador(a)", e.coordenador || "Não informado"],
      ["Setor responsável", e.diretoria_setor || "Não informado"], ["Público estimado", String(e.publico_estimado ?? "Não informado")],
      ["Status", e.status], ["Orçamento limite", fmtMoney(e.orcamento_limite)], ["Receita prevista", fmtMoney(e.receita_prevista)],
    ], true),
    heading("Responsáveis pelo acompanhamento da VP", 2),
    dataTable([["Responsável", "Integrante"], ["Assessora responsável", e.assessora_responsavel_nome || "Não informada"], ["Assessora suplente", e.assessora_suplente_nome || "Não informada"]], true),
    heading("Objetivos e metas", 2),
    body(e.objetivos || "Não foram registrados objetivos e metas."),
    heading("2. Planejamento e acompanhamento financeiro"),
    metricTable([["Limite de orçamento", fmtMoney(e.orcamento_limite)], ["Valores previstos registrados", fmtMoney(args.planned)], ["Valores realizados registrados", fmtMoney(args.actual)], ["Receita de vendas registrada", fmtMoney(args.revenue)]]),
    heading("Registros de execução", 2),
  ];

  const categories: [string, string][] = [
    ["gasto_previsto", "Cronograma de gastos"], ["contratacao", "Contratações e fornecedores"],
    ["compra", "Compras"], ["despesa", "Despesas"], ["documento", "Documentos e comprovantes"], ["pendencia", "Pendências"],
  ];
  for (const [key, label] of categories) {
    const group = args.items.filter(item => item.tipo === key);
    if (!group.length) continue;
    content.push(heading(label, 3));
    content.push(dataTable([
      ["Descrição", "Fornecedor", "Previsto", "Realizado", "Situação"],
      ...group.map(item => [item.titulo + (item.observacoes ? "\n" + item.observacoes : ""), item.fornecedor || "—", fmtMoney(item.valor_previsto), fmtMoney(item.valor_realizado), item.status]),
    ], true));
  }
  if (!args.items.length) content.push(body("Nenhum registro de execução cadastrado até esta emissão."));
  content.push(heading("3. Produtos e vendas"));
  if (args.sales.length) {
    content.push(dataTable([
      ["Produto", "Quantidade", "Valor unitário", "Total", "Data"],
      ...args.sales.map(sale => [sale.produto, String(sale.quantidade), fmtMoney(sale.valor_unitario), fmtMoney(sale.total), fmtDate(sale.data_venda)]),
      ["Total registrado em vendas", "", "", fmtMoney(args.revenue), ""],
    ], true));
  } else content.push(body("Nenhuma venda foi registrada até esta emissão."));
  content.push(heading("4. Resultado financeiro preliminar"));
  content.push(metricTable([["Receita de vendas", fmtMoney(args.revenue)], ["Despesas realizadas", fmtMoney(args.expenses)], ["Saldo preliminar (vendas menos despesas)", fmtMoney(args.revenue - args.expenses)]]));
  content.push(body("O resultado apresentado é preliminar e considera apenas vendas e despesas registradas neste módulo. Não representa lançamento ou conciliação automática na Gestão Financeira."));
  content.push(heading("5. Observações e pendências"));
  const pending = args.items.filter(item => item.tipo === "pendencia" && item.status !== "concluido" && item.status !== "cancelado");
  if (pending.length) {
    for (const item of pending) content.push(new Paragraph({ bullet: { level: 0 }, spacing: { line: 360, after: 100 }, children: [run(item.titulo + " — " + item.status)] }));
  } else content.push(body("Não há pendências abertas registradas."));
  content.push(heading("6. Considerações finais"));
  content.push(body("Este relatório reflete os dados registrados no sistema até a data de sua emissão. A versão final deve ser revisada pela Vice-Presidência e pela coordenação do evento antes de sua utilização como documento institucional definitivo."));
  content.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
    new TableRow({ children: ["Coordenador(a) do evento", "Assessora responsável pela VP", "Vice-Presidência"].map(label => new TableCell({ borders: noBorders, margins: { top: 700, left: 80, right: 80 }, children: [new Paragraph({ border: { top: border }, alignment: AlignmentType.CENTER, spacing: { before: 100 }, children: [run(label, { size: 19 })] })] })) }),
  ] }));

  const doc = new Document({
    creator: "Farmácia Jr. Consultoria",
    title: "Relatório de evento — " + e.nome,
    description: "Relatório institucional gerado pelo sistema da Vice-Presidência.",
    styles: {
      default: {
        document: { run: { font: FONT, size: 24, color: BLACK }, paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, lineRule: "auto", after: 120 } } },
        heading1: { run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 300, after: 140 }, keepNext: true } },
        heading2: { run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 220, after: 120 }, keepNext: true } },
        heading3: { run: { font: FONT, size: 28, bold: true, color: BLACK }, paragraph: { spacing: { before: 180, after: 100 }, keepNext: true } },
      },
    },
    sections: [
      {
        properties: { page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
        children: cover,
      },
      {
        properties: { type: SectionType.NEXT_PAGE, page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
        headers: { default: header },
        footers: { default: footer },
        children: content,
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = args.filename.endsWith(".docx") ? args.filename : args.filename + ".docx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}


// Compatibilidade com documentos de outros módulos que ainda usam a API anterior.
// O relatório de eventos não utiliza estas funções: ele é montado diretamente acima.
type LegacyContentBlock = Paragraph | Table;
export async function downloadBrandedDocx(args: {
  title: string; subtitle?: string; filename: string; children: LegacyContentBlock[];
}) {
  const [logo, symbol] = await Promise.all([imageBytes("/timbrado/logo.png"), imageBytes("/timbrado/simbolo.png")]);
  const header = new Header({ children: [new Paragraph({
    alignment: AlignmentType.RIGHT,
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: PINK, space: 7 } },
    children: [fittedImage(logo, 1250, 520)],
  })] });
  const footer = new Footer({ children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [run("Farmácia Jr. Consultoria  |  farmaciajr.com  |  (31) 97211-0517", { size: 16, color: GREY })],
  })] });
  const doc = new Document({
    sections: [{
      properties: { page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
      headers: { default: header }, footers: { default: footer },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 900, after: 250 }, children: [fittedImage(symbol, 900, 1000)] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 180 }, children: [run(args.title, { size: 32, bold: true })] }),
        ...(args.subtitle ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 500 }, children: [run(args.subtitle, { size: 24, bold: true })] })] : []),
        new Paragraph({ pageBreakBefore: true, children: [] }),
        ...args.children,
      ],
    }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = args.filename.endsWith(".docx") ? args.filename : args.filename + ".docx";
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}



export async function downloadPricingDocx(args: {
  title: string;
  subtitle: string;
  filename: string;
  children: (Paragraph | Table)[];
  cover?: boolean;
  toc?: string[];
}) {
  const [logo, symbol, waves, watermark] = await Promise.all([
    imageBytes("/timbrado/logo.png"),
    imageBytes("/timbrado/simbolo.png"),
    imageBytes("/timbrado/ondas.png"),
    imageBytes("/timbrado/marca-dagua.png"),
  ]);
  const header = new Header({ children: [new Paragraph({
    tabStops: [{ type: "right", position: CONTENT_WIDTH }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: PINK, space: 7 } },
    spacing: { after: 100 },
    children: [
      run("Departamento de Vice-Presidência", { size: 20, bold: true }),
      new TextRun({ text: "\\t", font: FONT, size: 20 }),
      fittedImage(logo, 1250, 520),
    ],
  })] });
  const footer = new Footer({ children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    border: { top: { style: BorderStyle.SINGLE, size: 5, color: "D9A8BF", space: 6 } },
    spacing: { before: 80 },
    children: [
      run("Farmácia Jr. Consultoria — Formulando soluções  |  farmaciajr.com  |  (31) 97211-0517", { size: 16, color: GREY }),
      run("     •     Página ", { size: 16, color: GREY }),
      new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY }),
    ],
  })] });
  const cover: (Paragraph | Table)[] = args.cover ? [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 420, after: 100 }, children: [run("Departamento de Vice-Presidência", { size: 24, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 260 }, children: [fittedImage(logo, 2600, 1150)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 160 }, children: [fittedImage(symbol, 900, 1000)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 180 }, children: [run(args.title.toLocaleUpperCase("pt-BR"), { size: 32, bold: true, color: PINK })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 260 }, children: [run(args.subtitle, { size: 25, bold: true })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 160 }, children: [fittedImage(watermark, 1900, 1500)] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 220, after: 100 }, children: [fittedImage(waves, 7200, 900)] }),
  ] : [];
  const toc: (Paragraph | Table)[] = args.toc?.length ? [
    new Paragraph({ pageBreakBefore: true, heading: HeadingLevel.HEADING_1, spacing: { after: 220 }, children: [run("Sumário", { size: 28, bold: true })] }),
    ...args.toc.map(label => new Paragraph({ spacing: { line: 360, after: 110 }, indent: { left: 360 }, children: [run(label)] })),
    new Paragraph({ pageBreakBefore: true, children: [] }),
  ] : [];
  const doc = new Document({
    creator: "Farmácia Jr. Consultoria",
    title: args.title + " — " + args.subtitle,
    styles: {
      default: { document: { run: { font: FONT, size: 23, color: BLACK }, paragraph: { spacing: { line: 340, after: 120 } } } },
      heading1: { run: { font: FONT, size: 29, bold: true, color: BLACK }, paragraph: { spacing: { before: 300, after: 150 }, keepNext: true } },
      heading2: { run: { font: FONT, size: 26, bold: true, color: BLACK }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
    },
    sections: args.cover ? [
      {
        properties: { page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
        children: cover,
      },
      {
        properties: { type: SectionType.NEXT_PAGE, page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
        headers: { default: header }, footers: { default: footer },
        children: [...toc, ...args.children],
      },
    ] : [{
      properties: { page: { size: { width: PAGE_WIDTH, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1500, right: 1500 } } },
      headers: { default: header }, footers: { default: footer },
      children: [...args.children],
    }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = args.filename.endsWith(".docx") ? args.filename : args.filename + ".docx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function htmlContentToDocxBlocks(root: HTMLElement): LegacyContentBlock[] {
  const blocks: LegacyContentBlock[] = [];
  const visit = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-4]$/.test(tag)) {
      const level = tag === "h1" ? HeadingLevel.HEADING_1 : tag === "h2" ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      blocks.push(new Paragraph({ text: el.textContent || "", heading: level, spacing: { before: 240, after: 100 } }));
    } else if (tag === "p" || tag === "li") {
      blocks.push(new Paragraph({ text: el.textContent || "", bullet: tag === "li" ? { level: 0 } : undefined, spacing: { after: 100 } }));
    } else if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr")).map(row => Array.from(row.children).map(cellEl => ({
        text: cellEl.textContent || "", bold: cellEl.tagName.toLowerCase() === "th",
      })));
      if (rows.length) blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rows.map(row => new TableRow({
        children: row.map(item => new TableCell({ children: [new Paragraph({ children: [run(item.text, { bold: item.bold })] })] })),
      })) }));
    } else Array.from(el.children).forEach(visit);
  };
  Array.from(root.children).forEach(visit);
  return blocks;
}
