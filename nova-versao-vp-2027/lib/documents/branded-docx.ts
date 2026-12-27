"use client";
import { AlignmentType, Document, Footer, Header, HeadingLevel, ImageRun, Paragraph, Packer, Table, TableCell, TableRow, TextRun, WidthType, type Paragraph as DocxParagraph, type Table as DocxTable } from "docx";

type ContentBlock = DocxParagraph | DocxTable;
const blue = "087FC8";
const navy = "155FAE";

async function loadBrandImage(path: string): Promise<Uint8Array> {
  const response = await fetch(path, { cache: "force-cache" });
  if (!response.ok) throw new Error("Não foi possível carregar a imagem institucional: " + path);
  return new Uint8Array(await response.arrayBuffer());
}

export async function downloadBrandedDocx(args: {
  title: string;
  subtitle?: string;
  filename: string;
  children: ContentBlock[];
}) {
  const [logo, symbol, waves, watermark] = await Promise.all([
    loadBrandImage("/timbrado/logo.png"),
    loadBrandImage("/timbrado/simbolo.png"),
    loadBrandImage("/timbrado/ondas.png"),
    loadBrandImage("/timbrado/marca-dagua.png"),
  ]);

  const header = new Header({ children: [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      border: { bottom: { color: blue, space: 8, style: "single" as never, size: 8 } },
      children: [
        new ImageRun({ type: "png", data: logo, transformation: { width: 112, height: 49 } }),
      ],
    }),
  ]});
  const footer = new Footer({ children: [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      border: { top: { color: "9CCFE8", space: 6, style: "single" as never, size: 5 } },
      children: [
        new TextRun({ text: "Farmácia Jr. Consultoria  ·  Formulando soluções  ·  farmaciajr.com  ·  (31) 97211-0517", color: "52616B", size: 16 }),
      ],
    }),
  ]});
  const cover = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 650, after: 120 }, children: [
      new TextRun({ text: "Departamento de Vice-Presidência", color: "263746", size: 22 }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 950, after: 180 }, children: [
      new ImageRun({ type: "png", data: symbol, transformation: { width: 74, height: 82 } }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 750 }, children: [
      new ImageRun({ type: "png", data: logo, transformation: { width: 205, height: 90 } }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 180 }, border: {
      top: { color: "263746", size: 14, style: "single" as never, space: 12 },
      bottom: { color: "263746", size: 14, style: "single" as never, space: 12 },
    }, children: [new TextRun({ text: args.title, bold: true, color: "17324D", size: 32 })] }),
    ...(args.subtitle ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 500 }, children: [
      new TextRun({ text: args.subtitle, bold: true, color: "263746", size: 24 }),
    ]})] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 300, after: 120 }, children: [
      new ImageRun({ type: "png", data: watermark, transformation: { width: 150, height: 212 } }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 250 }, children: [
      new TextRun({ text: new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }), color: "52616B", size: 20 }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 }, children: [
      new ImageRun({ type: "png", data: waves, transformation: { width: 470, height: 110 } }),
    ]}),
    new Paragraph({ pageBreakBefore: true, children: [] }),
  ];
  const doc = new Document({
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1500, bottom: 1300, left: 1700, right: 1300 } } },
      headers: { default: header },
      footers: { default: footer },
      children: [...cover, ...args.children],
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

export function htmlContentToDocxBlocks(root: HTMLElement): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const visit = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-4]$/.test(tag)) {
      const level = tag === "h1" ? HeadingLevel.HEADING_1 : tag === "h2" ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      blocks.push(new Paragraph({ text: el.textContent || "", heading: level, spacing: { before: 240, after: 100 } }));
    } else if (tag === "p" || tag === "li") {
      blocks.push(new Paragraph({ text: el.textContent || "", bullet: tag === "li" ? { level: 0 } : undefined, spacing: { after: 100 } }));
    } else if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr")).map(row => {
        const cells = Array.from(row.children).map(cell => ({
          text: cell.textContent || "",
          options: { bold: cell.tagName.toLowerCase() === "th" },
        }));
        return cells;
      });
      if (rows.length) {
        blocks.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: rows.map(row => new TableRow({
          children: row.map(cell => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: cell.text, bold: cell.options.bold })] })] })),
        })) }));
      }
    } else if (["ul", "ol"].includes(tag)) {
      Array.from(el.children).forEach(visit);
    } else {
      Array.from(el.children).forEach(visit);
    }
  };
  Array.from(root.children).forEach(visit);
  return blocks;
}
