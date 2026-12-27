"use client";
import { AlignmentType, Document, Footer, Header, HeadingLevel, PageNumber, Paragraph, Packer, TextRun, type Paragraph as DocxParagraph, type Table as DocxTable } from "docx";

type ContentBlock = DocxParagraph | DocxTable;
const blue = "087FC8";
const navy = "155FAE";

export async function downloadBrandedDocx(args: {
  title: string;
  subtitle?: string;
  filename: string;
  children: ContentBlock[];
}) {
  const header = new Header({ children: [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      border: { bottom: { color: blue, space: 8, style: "single" as never, size: 8 } },
      children: [
        new TextRun({ text: "Farmácia Jr.", bold: true, color: navy, size: 26 }),
        new TextRun({ text: "  CONSULTORIA", color: blue, size: 13 }),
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
    new Paragraph({ alignment: AlignmentType.RIGHT, children: [
      new TextRun({ text: "Página ", color: "52616B", size: 16 }),
      new TextRun({ children: [PageNumber.CURRENT], color: "52616B", size: 16 }),
    ]}),
  ]});
  const cover = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1800, after: 120 }, children: [
      new TextRun({ text: "Farmácia Jr.", bold: true, color: navy, size: 44 }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1500 }, children: [
      new TextRun({ text: "CONSULTORIA · UFMG", color: blue, size: 20, characterSpacing: 3 }),
    ]}),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 900, after: 180 }, border: {
      top: { color: blue, size: 16, style: "single" as never, space: 12 },
      bottom: { color: blue, size: 16, style: "single" as never, space: 12 },
    }, children: [new TextRun({ text: args.title, bold: true, color: "17324D", size: 34 })] }),
    ...(args.subtitle ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 180, after: 900 }, children: [
      new TextRun({ text: args.subtitle, color: "52616B", size: 22 }),
    ]})] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1600 }, children: [
      new TextRun({ text: new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }), color: "52616B", size: 20 }),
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
  URL.revokeObjectURL(url);
}

export function htmlContentToDocxBlocks(root: HTMLElement): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const textRuns = (node: Node): TextRun[] => {
    if (node.nodeType === Node.TEXT_NODE) return [new TextRun({ text: node.textContent || "" })];
    if (!(node instanceof HTMLElement)) return [];
    const bold = ["B", "STRONG"].includes(node.tagName);
    const italic = ["I", "EM"].includes(node.tagName);
    return Array.from(node.childNodes).flatMap(textRuns).map(run => new TextRun({
      text: run.root ? "" : (run as unknown as { options?: { text?: string } }).options?.text || node.textContent || "",
      bold, italics: italic,
    }));
  };
  const visit = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-4]$/.test(tag)) {
      const level = tag === "h1" ? HeadingLevel.HEADING_1 : tag === "h2" ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      blocks.push(new Paragraph({ text: el.textContent || "", heading: level, spacing: { before: 240, after: 100 } }));
    } else if (tag === "p" || tag === "li") {
      blocks.push(new Paragraph({ text: el.textContent || "", bullet: tag === "li" ? { indent: 360 } : undefined, spacing: { after: 100 } }));
    } else if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr")).map(row => {
        const cells = Array.from(row.children).map(cell => ({
          text: cell.textContent || "",
          options: { bold: cell.tagName.toLowerCase() === "th" },
        }));
        return cells;
      });
      if (rows.length) {
        const { Table, TableRow, TableCell, WidthType } = require("docx") as typeof import("docx");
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
