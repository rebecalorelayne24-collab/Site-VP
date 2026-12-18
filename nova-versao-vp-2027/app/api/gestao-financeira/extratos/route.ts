import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ParsedLine = { date: string; time?: string | null; paymentMethod?: string | null; description: string; amount: number; type: "receita" | "despesa"; balance?: number | null; fitId?: string | null };
type ParsedDailyBalance = { date: string; balance: number };
type ParsedPdfResult = { lines: ParsedLine[]; dailyBalances: ParsedDailyBalance[] };

async function context() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada." }, { status: 401 }) };
  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 }) };
  const headers = { Authorization: "Bearer " + token };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };
  const permissionsResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.financeiro&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" });
  const permissions = await permissionsResponse.json();
  if (!permissionsResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const isAdmin = ((session.user as { role?: string }).role || "user") === "admin";
  const allowed = (action: string) => isAdmin || permissions.some((p: { acao: string; permitido: boolean }) => p.acao === action && p.permitido);
  return { session, token, apiUrl, allowed };
}

async function db(ctx: { apiUrl: string; token: string }, path: string, init: RequestInit = {}) {
  const response = await fetch(ctx.apiUrl + path, { ...init, cache: "no-store", headers: { Authorization: "Bearer " + ctx.token, "Content-Type": "application/json", ...(init.headers || {}) } });
  const raw = await response.text();
  if (!response.ok) throw new Error(raw || "Falha ao acessar o banco financeiro.");
  return raw ? JSON.parse(raw) : null;
}

function parseDate(value: string): string | null {
  const v = value.trim();
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = v.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
  if (m) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return null;
}

function amountValue(value: string): number | null {
  let s = value.trim().replace(/R\$|\s/g, "").replace(/[()]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseCsv(text: string): ParsedLine[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(x => x.trim());
  if (lines.length < 2) throw new Error("O CSV não contém linhas suficientes para leitura.");
  const delimiter = [",", ";", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const split = (line: string) => {
    const out: string[] = []; let current = ""; let quoted = false;
    for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') { if (quoted && line[i + 1] === '"') { current += '"'; i++; } else quoted = !quoted; } else if (c === delimiter && !quoted) { out.push(current.trim()); current = ""; } else current += c; }
    out.push(current.trim()); return out;
  };
  const headers = split(lines[0]).map(x => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const find = (terms: string[]) => headers.findIndex(h => terms.some(t => h.includes(t)));
  const dateIdx = find(["data", "date", "dt"]);
  const descIdx = find(["descricao", "historico", "memo", "description", "lancamento"]);
  const amountIdx = find(["valor", "amount", "value"]);
  const creditIdx = find(["credito", "credit", "entrada"]);
  const debitIdx = find(["debito", "debit", "saida"]);
  const balanceIdx = find(["saldo", "balance"]);
  if (dateIdx < 0 || descIdx < 0 || (amountIdx < 0 && creditIdx < 0 && debitIdx < 0)) throw new Error("Não identifiquei as colunas de data, descrição e valor. Confira se o CSV contém cabeçalho.");
  const result: ParsedLine[] = [];
  for (const line of lines.slice(1)) {
    const cells = split(line); const date = parseDate(cells[dateIdx] || ""); const description = cells[descIdx] || "";
    let amount: number | null = amountIdx >= 0 ? amountValue(cells[amountIdx] || "") : null;
    let type: "receita" | "despesa" = "receita";
    if (creditIdx >= 0 || debitIdx >= 0) {
      const credit = creditIdx >= 0 ? amountValue(cells[creditIdx] || "") : null;
      const debit = debitIdx >= 0 ? amountValue(cells[debitIdx] || "") : null;
      if (debit && debit !== 0) { amount = Math.abs(debit); type = "despesa"; } else { amount = credit; type = "receita"; }
    } else if (amount !== null && amount < 0) type = "despesa";
    if (!date || !description || amount === null || amount === 0) continue;
    const balance = balanceIdx >= 0 ? amountValue(cells[balanceIdx] || "") : null;
    result.push({ date, description, amount: Math.abs(amount), type, balance });
  }
  return result;
}

function parseOfx(text: string): ParsedLine[] {
  const result: ParsedLine[] = [];
  const blocks = text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
  for (const block of blocks) {
    const get = (tag: string) => (block.match(new RegExp("<" + tag + ">([^<\\r\\n]+)", "i")) || [])[1]?.trim() || "";
    const rawDate = get("DTPOSTED").slice(0, 8);
    const date = rawDate.length === 8 ? rawDate.slice(0,4) + "-" + rawDate.slice(4,6) + "-" + rawDate.slice(6,8) : null;
    const amount = amountValue(get("TRNAMT"));
    const description = get("MEMO") || get("NAME") || get("CHECKNUM") || "Movimentação OFX";
    if (!date || amount === null || amount === 0) continue;
    result.push({ date, description, amount: Math.abs(amount), type: amount < 0 ? "despesa" : "receita", fitId: get("FITID") || null });
  }
  if (!result.length) throw new Error("Não encontrei movimentações no OFX. Verifique se o arquivo é um extrato OFX válido.");
  return result;
}

async function parsePdf(buffer: Buffer): Promise<ParsedPdfResult> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true });
  const pdf = await task.promise;
  const result: ParsedLine[] = [];
  const dailyBalances: ParsedDailyBalance[] = [];
  const monthMap: Record<string, string> = {
    janeiro: "01", fevereiro: "02", marco: "03", março: "03", abril: "04",
    maio: "05", junho: "06", julho: "07", agosto: "08", setembro: "09",
    outubro: "10", novembro: "11", dezembro: "12",
  };
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const parseLongDate = (value: string): string | null => {
    const match = normalize(value).match(/\b(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+)?(\d{4})\b/);
    if (!match) return null;
    const month = monthMap[match[2]];
    return month ? match[3] + "-" + month + "-" + match[1].padStart(2, "0") : null;
  };

  // Cora groups transactions under date headings; the date is not repeated on each row.
  // Keep the active date across page breaks because a day's transactions can continue
  // at the top of the next page.
  let coraMode = false;
  let coraCurrentDate: string | null = null;

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    const items = content.items.flatMap((item) => {
      if (!("str" in item) || typeof item.str !== "string" || !item.str.trim()) return [];
      const transform = item.transform;
      return [{ text: item.str.trim(), x: transform[4], y: transform[5] }];
    });
    if (!items.length) continue;

    // Rebuild visual text rows from PDF coordinates instead of flattening columns.
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: { y: number; items: typeof items }[] = [];
    for (const item of items) {
      let row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= 2.2);
      if (!row) {
        row = { y: item.y, items: [] };
        rows.push(row);
      }
      row.items.push(item);
    }
    for (const row of rows) row.items.sort((a, b) => a.x - b.x);

    const pageText = items.map((item) => item.text).join(" ");
    if (/saldo inicial dispon[ií]vel/i.test(pageText) && /total de entradas/i.test(pageText)) coraMode = true;

    if (coraMode) {
      for (const row of rows) {
        const rowText = row.items.map((item) => item.text).join(" ");
        const dateItem = row.items.find((item) => item.x < 120 && /^\\d{2}\\/\\d{2}\\/\\d{4}$/.test(item.text));
        if (dateItem) {
          const parsed = parseDate(dateItem.text);
          if (parsed) coraCurrentDate = parsed;
        }

        // Daily closing balances are headings, not transaction amounts.
        if (coraCurrentDate && /saldo\\s+do\\s+dia/i.test(rowText)) {
          const balanceText = row.items.filter((item) => item.x >= 480).map((item) => item.text).join(" ");
          const balanceMatch = balanceText.match(/R\\$\\s*([\\d.]+,\\d{2})/i);
          const balance = balanceMatch ? amountValue(balanceMatch[1]) : null;
          if (balance !== null) dailyBalances.push({ date: coraCurrentDate, balance });
          continue;
        }

        // Transaction rows have a description on the left and a signed BRL amount
        // on the far right. The sign and currency marker are separate PDF text items.
        const descriptionParts = row.items
          .filter((item) => item.x >= 45 && item.x < 205)
          .map((item) => item.text)
          .filter((value) => !/^R\\$/i.test(value));
        const amountText = row.items.filter((item) => item.x >= 480).map((item) => item.text).join(" ");
        const amountMatch = amountText.match(/([+−-])\\s*R\\$\\s*([\\d.]+,\\d{2})/);
        if (!coraCurrentDate || !descriptionParts.length || !amountMatch) continue;

        const description = descriptionParts.join(" ").replace(/\\s+/g, " ").trim();
        const counterparty = row.items
          .filter((item) => item.x >= 210 && item.x < 345)
          .map((item) => item.text)
          .join(" ")
          .replace(/\\s+/g, " ")
          .trim();
        const amount = amountValue(amountMatch[2]);
        if (!description || amount === null || amount === 0) continue;
        result.push({
          date: coraCurrentDate,
          description: counterparty ? description + " — " + counterparty : description,
          amount: Math.abs(amount),
          type: amountMatch[1] === "+" ? "receita" : "despesa",
        });
      }
      continue;
    }
    rows.sort((a, b) => b.y - a.y);

    const dateHeaders = rows.flatMap((row) => {
      const text = row.items.map((item) => item.text).join(" ");
      const date = parseLongDate(text);
      return date ? [{ y: row.y, date }] : [];
    });
    // PicPay prints each daily closing balance in a separate heading row.
    // Keep these values separate from individual transactions.
    for (const row of rows) {
      const rowText = row.items.map((item) => item.text).join(" ");
      if (!/saldo\s+ao\s+final\s+do\s+dia/i.test(rowText)) continue;
      const date = parseLongDate(rowText);
      const match = rowText.match(/saldo\s+ao\s+final\s+do\s+dia\s*:?\s*R\$\s*([\d.]+,\d{2})/i);
      const balance = match ? amountValue(match[1]) : null;
      if (date && balance !== null) dailyBalances.push({ date, balance });
    }

    const transactionRows = rows.filter((row) =>
      row.items.some((item) => item.x < 95 && /^\d{2}:\d{2}$/.test(item.text))
    );

    for (const row of transactionRows) {
      const timeItem = row.items.find((item) => item.x < 95 && /^\d{2}:\d{2}$/.test(item.text));
      if (!timeItem) continue;
      const typeItem = row.items.find((item) => item.x >= 110 && item.x < 190 && /^Pix\s+(recebido|enviado)$/i.test(item.text));
      const amountItem = row.items.find((item) => item.x >= 480 && /[+−-]?\s*R\$\s*[\d.]+,\d{2}/.test(item.text));
      if (!typeItem || !amountItem) continue;
      const paymentMethod = row.items
        .filter((item) => item.x >= 355 && item.x < 480)
        .map((item) => item.text)
        .find((value) => /^(com\s+saldo|saldo|cart[aã]o|cr[eé]dito|d[eé]bito)$/i.test(value.trim())) || null;

      // PicPay wraps counterpart names onto a second visual row. Collect only
      // the name column close to this transaction's baseline, never adjacent rows.
      const nameLines = rows
        .filter((candidate) => Math.abs(candidate.y - row.y) <= 12 && candidate.items.some((item) => item.x >= 225 && item.x < 355))
        .sort((a, b) => b.y - a.y)
        .map((candidate) => candidate.items
          .filter((item) => item.x >= 225 && item.x < 355 && !/^(com\s+saldo|saldo|cart[aã]o|cr[eé]dito|d[eé]bito)$/i.test(item.text.trim()))
          .map((item) => item.text)
          .join(" "))
        .filter(Boolean);
      const description = nameLines.join(" ").replace(/\s+/g, " ").trim();
      const dateHeader = dateHeaders
        .filter((header) => header.y >= row.y - 1)
        .sort((a, b) => a.y - b.y)[0];
      const date = dateHeader?.date;
      const rawAmount = amountItem.text.replace(/[−]/g, "-").replace(/[+]/g, "").trim();
      const amount = amountValue(rawAmount);
      if (!date || !description || amount === null || amount === 0) continue;

      result.push({
        date,
        time: timeItem.text,
        paymentMethod,
        description,
        amount: Math.abs(amount),
        type: /^Pix\s+enviado$/i.test(typeItem.text) ? "despesa" : "receita",
      });
    }
  }

  if (result.length === 0) {
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const allText = content.items.map((item) => "str" in item ? item.str : "").join(" ").replace(/\s/g, "");
    if (allText.length < 40) throw new Error("Este PDF parece ser digitalizado como imagem. A leitura OCR ainda não está habilitada para este arquivo; não vamos importar dados incompletos.");
    throw new Error("Consegui ler o texto do PDF, mas não reconheci com segurança as colunas de data, descrição e valor. Nenhuma movimentação foi importada.");
  }
  const uniqueBalances = Array.from(new Map(dailyBalances.map((item) => [item.date, item])).values()).sort((a, b) => a.date.localeCompare(b.date));
  return { lines: result, dailyBalances: uniqueBalances };
}

export async function GET() {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("visualizar")) return NextResponse.json({ error: "Você não tem permissão para visualizar a Gestão Financeira." }, { status: 403 });
  try {
    const accounts = await db(ctx, "/vp_contas_bancarias?select=id,nome,banco,agencia,numero_conta,ativa&ativa=eq.true&order=nome.asc");
    return NextResponse.json({ accounts });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Erro ao carregar contas." }, { status: 502 }); }
}

export async function POST(request: NextRequest) {
  const ctx = await context();
  if ("response" in ctx) return ctx.response;
  if (!ctx.allowed("cadastrar")) return NextResponse.json({ error: "Você não tem permissão para importar extratos." }, { status: 403 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Selecione um arquivo de extrato." }, { status: 400 });
    if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: "O arquivo deve ter no máximo 12 MB." }, { status: 400 });
    const name = file.name.toLowerCase();
    const format = name.endsWith(".ofx") ? "ofx" : name.endsWith(".csv") ? "csv" : name.endsWith(".pdf") ? "pdf" : null;
    if (!format) return NextResponse.json({ error: "Formato não aceito. Envie PDF, CSV ou OFX." }, { status: 400 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const hash = createHash("sha256").update(buffer).digest("hex");
    const duplicates = await db(ctx, "/vp_importacoes_extrato?select=id,nome_arquivo,status,drive_file_id&hash_arquivo=eq." + hash + "&limit=1");
    let reusableImport: { id: string; nome_arquivo: string; status: string; drive_file_id?: string | null } | null = null;
    let skipLineInsert = false;
    if (Array.isArray(duplicates) && duplicates.length) {
      const previous = duplicates[0] as { id: string; nome_arquivo: string; status: string; drive_file_id?: string | null };
      const previousLines = await db(ctx, "/vp_linhas_extrato?select=id&importacao_id=eq." + encodeURIComponent(previous.id) + "&limit=1");
      if (previous.status === "em_conferencia" && Array.isArray(previousLines) && previousLines.length === 0) {
        // Recover an import header left behind when a previous line batch failed.
        reusableImport = previous;
      } else if (format === "pdf" && previous.status === "em_conferencia") {
        // Allow a safe PDF re-read to enrich an existing pending import with daily
        // balances, without inserting the transaction rows a second time.
        const previousBalances = await db(ctx, "/vp_saldos_diarios_extrato?select=id&importacao_id=eq." + encodeURIComponent(previous.id) + "&limit=1");
        if (Array.isArray(previousBalances) && previousBalances.length === 0) {
          reusableImport = previous;
          skipLineInsert = true;
        } else {
          return NextResponse.json({ error: "Este mesmo arquivo já foi enviado anteriormente (" + previous.nome_arquivo + ").", duplicateImportId: previous.id }, { status: 409 });
        }
      } else {
        return NextResponse.json({ error: "Este mesmo arquivo já foi enviado anteriormente (" + previous.nome_arquivo + ").", duplicateImportId: previous.id }, { status: 409 });
      }
    }
    const parsedPdf = format === "pdf" ? await parsePdf(buffer) : null;
    const raw = parsedPdf ? parsedPdf.lines : format === "ofx" ? parseOfx(buffer.toString("latin1")) : parseCsv(buffer.toString("utf8"));
    const dailyBalances = parsedPdf?.dailyBalances || [];
    if (!raw.length) return NextResponse.json({ error: "Nenhuma movimentação válida foi encontrada no arquivo." }, { status: 422 });
    if (raw.length > 3000) return NextResponse.json({ error: "O extrato contém mais de 3.000 movimentações. Divida o período em arquivos menores." }, { status: 413 });
    const accountId = String(form.get("accountId") || "") || null;
    const banks = await db(ctx, "/vp_contas_bancarias?select=id&ativa=eq.true" + (accountId ? "&id=eq." + encodeURIComponent(accountId) : ""));
    if (accountId && (!Array.isArray(banks) || !banks.length)) return NextResponse.json({ error: "A conta selecionada não existe ou está inativa." }, { status: 400 });
    const dates = raw.map(x => x.date).sort();
    const importRows = reusableImport ? null : await db(ctx, "/vp_importacoes_extrato", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
      conta_id: accountId, nome_arquivo: file.name, mime_type: file.type || null, tamanho_bytes: file.size,
      periodo_inicio: dates[0], periodo_fim: dates[dates.length - 1], saldo_final: dailyBalances.length ? dailyBalances[dailyBalances.length - 1].balance : null, formato: format, status: "em_conferencia",
      hash_arquivo: hash, importado_por: ctx.session.user.id,
    }) });
    const imported = reusableImport || (Array.isArray(importRows) ? importRows[0] : importRows);
    // Arquiva o extrato original antes de permitir a conferência/importação.
    // Se o Drive falhar, interrompe o processo e não grava as linhas.
    const driveUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
    const driveSecret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
    if (!driveUrl || !driveSecret) throw new Error("Integração com Google Drive não configurada. O extrato não foi importado.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Para arquivar com segurança no Google Drive, o extrato deve ter no máximo 8 MB.");
    let driveResult: { ok?: boolean; error?: string; fileId?: string; webViewLink?: string; folderId?: string } = {};
    if (reusableImport?.drive_file_id) {
      driveResult = { ok: true, fileId: reusableImport.drive_file_id };
    } else {
      const driveResponse = await fetch(driveUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "uploadStatement",
          secret: driveSecret,
          fileName: file.name,
          mimeType: file.type || (format === "pdf" ? "application/pdf" : format === "csv" ? "text/csv" : "application/x-ofx"),
          base64: buffer.toString("base64"),
          fileHash: hash,
          periodStart: dates[0],
          periodEnd: dates[dates.length - 1],
          bankName: String(form.get("bankName") || "Banco não identificado"),
          accountName: String(form.get("accountName") || "Conta não identificada"),
        }),
        cache: "no-store",
      });
      const driveText = await driveResponse.text();
      try { driveResult = JSON.parse(driveText); } catch { throw new Error("O Google Drive retornou uma resposta inválida. O extrato não foi importado."); }
      if (!driveResponse.ok || !driveResult.ok || !driveResult.fileId) {
        throw new Error("Não foi possível arquivar o extrato original no Google Drive: " + (driveResult.error || "falha na integração."));
      }
    }
    await db(ctx, "/vp_importacoes_extrato?id=eq." + encodeURIComponent(imported.id), {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        drive_file_id: driveResult.fileId,
        drive_web_view_link: driveResult.webViewLink || null,
        drive_folder_id: driveResult.folderId || null,
        arquivo_arquivado_em: new Date().toISOString(),
      }),
    });
    // Include the row position so two genuinely identical transactions in one
    // statement remain separate entries instead of violating the per-import unique key.
    const lineHashes = raw.map((line, index) => createHash("sha256").update([line.date, line.description.toLowerCase().trim(), line.type, line.amount.toFixed(2), line.fitId || "", String(index)].join("|")).digest("hex"));
    const lineRows = raw.map((line, index) => ({
      importacao_id: imported.id, data_movimento: line.date, horario_movimento: line.time || null, forma_pagamento: line.paymentMethod || null, descricao_original: line.description,
      identificador_bancario: line.fitId || null, valor: line.amount, tipo: line.type, saldo_apos: line.balance ?? null,
      hash_linha: lineHashes[index], status: "pendente",
    }));
    if (!skipLineInsert) {
      await db(ctx, "/vp_linhas_extrato", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(lineRows) });
    } else if (dailyBalances.length) {
      await db(ctx, "/vp_importacoes_extrato?id=eq." + encodeURIComponent(imported.id), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ saldo_final: dailyBalances[dailyBalances.length - 1].balance }) });
    }
    if (dailyBalances.length) {
      await db(ctx, "/vp_saldos_diarios_extrato?on_conflict=importacao_id,data_saldo", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(dailyBalances.map(item => ({ importacao_id: imported.id, data_saldo: item.date, saldo_fechamento: item.balance }))) });
    }
    await db(ctx, "/vp_financeiro_historico", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      entidade: "vp_importacoes_extrato", entidade_id: imported.id, acao: "extrato_enviado_para_conferencia",
      ator_user_id: ctx.session.user.id, detalhes: { nome_arquivo: file.name, quantidade_linhas: raw.length, hash_arquivo: hash },
    }) });
    return NextResponse.json({ importacao: imported, linhas: raw.map((line, index) => ({ ...line, id: null, hash: lineHashes[index], possibleDuplicate: false })), saldosDiarios: dailyBalances, count: raw.length, fileArchived: true, driveFileUrl: driveResult.webViewLink || null,
      notice: format === "pdf" ? "PDF com texto extraído. Confira cada lançamento antes de confirmar." : "Dados extraídos. Confira cada lançamento antes de confirmar." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível ler o extrato." }, { status: 422 });
  }
}
