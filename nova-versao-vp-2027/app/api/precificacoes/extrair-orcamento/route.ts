import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_PDF_BYTES = 12 * 1024 * 1024;
const EXTRACTION_PROMPT = `Analise integralmente este orçamento de laboratório parceiro. Extraia: (1) valor_total_bruto cobrado pelo laboratório pelo escopo orçado, antes de margem/taxas da Farmácia Jr.; (2) nome_servico; (3) parametros_analisados, listando todos os ensaios, análises, microrganismos, substâncias, indicadores ou itens efetivamente incluídos no orçamento; (4) metodologia, somente se estiver expressamente descrita; (5) observacao com ressalvas, ambiguidades ou itens não identificados. Não confunda valor unitário, subtotal, coleta, impostos ou total de vários serviços. Se houver vários itens que compõem o mesmo orçamento, considere o total correspondente ao escopo completo e discrimine os parâmetros de cada item. Preserve nomes técnicos e unidades como aparecem no documento. Não use os parâmetros/metodologias do exemplo nem complete lacunas por suposição. Se um campo não estiver explícito, retorne string vazia. Retorne somente JSON válido neste formato: {"valor_total":123.45,"nome_servico":"...","parametros_analisados":"...","metodologia":"...","observacao":"..."}. Se não conseguir identificar o valor com segurança, use valor_total null e explique em observacao. Não invente informações.`;

function googleError(data: unknown, fallback: string) {
  const value = data as { error?: { message?: string } };
  return value?.error?.message || fallback;
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });

    const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
    const token = tokenResult.data?.token;
    const apiUrl = process.env.NEON_DATA_API_URL;
    if (tokenResult.error || !token || !apiUrl) {
      return NextResponse.json({ error: "Não foi possível validar seu acesso." }, { status: 503 });
    }

    const headers = { Authorization: "Bearer " + token };
    const [profileResponse, permissionsResponse] = await Promise.all([
      fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
      fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.precificacao&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    ]);
    if (!profileResponse.ok || !permissionsResponse.ok) {
      return NextResponse.json({ error: "Não foi possível consultar suas permissões." }, { status: 503 });
    }
    const profiles = await profileResponse.json();
    const permissions = await permissionsResponse.json();
    const profile = profiles?.[0];
    const isVP = profile?.cargo === "vice_presidente" || (session.user as { role?: string }).role === "admin";
    const canEdit = permissions.some((p: { acao: string; permitido: boolean }) => p.acao === "editar" && p.permitido);
    if (!profile || profile.status !== "ativo" || !["vice_presidente", "assessora"].includes(profile.cargo) || (!isVP && !canEdit)) {
      return NextResponse.json({ error: "Você não tem permissão para analisar orçamentos." }, { status: 403 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf"))) {
      return NextResponse.json({ error: "Envie um orçamento em formato PDF." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: "O PDF deve ter conteúdo e até 12 MB." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "A leitura automática está indisponível: falta configurar a integração de IA no ambiente Preview." }, { status: 503 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const baseUrl = "https://generativelanguage.googleapis.com";
    const uploadStart = await fetch(baseUrl + "/upload/v1beta/files?key=" + encodeURIComponent(apiKey), {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(bytes.length),
        "X-Goog-Upload-Header-Content-Type": "application/pdf",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: file.name } }),
      signal: AbortSignal.timeout(30000),
    });

    if (!uploadStart.ok) {
      const detail = await uploadStart.text();
      return NextResponse.json({ error: "Não foi possível enviar o PDF para análise: " + detail.slice(0, 500) }, { status: 502 });
    }
    const uploadUrl = uploadStart.headers.get("x-goog-upload-url");
    if (!uploadUrl) return NextResponse.json({ error: "O serviço de arquivos do Gemini não retornou o endereço de envio." }, { status: 502 });

    const uploadResponse = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Length": String(bytes.length),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
        "Content-Type": "application/pdf",
      },
      body: new Uint8Array(bytes),
      signal: AbortSignal.timeout(60000),
    });
    const uploadData = await uploadResponse.json();
    if (!uploadResponse.ok || !uploadData?.file?.uri) {
      return NextResponse.json({ error: googleError(uploadData, "Não foi possível concluir o envio do PDF.") }, { status: 502 });
    }

    const interactionResponse = await fetch(baseUrl + "/v1beta/interactions", {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        store: false,
        input: [
          { type: "text", text: EXTRACTION_PROMPT },
          { type: "document", uri: uploadData.file.uri, mime_type: "application/pdf" },
        ],
        generation_config: { thinking_level: "minimal", max_output_tokens: 1200 },
      }),
      signal: AbortSignal.timeout(60000),
    });

    const interactionData = await interactionResponse.json();
    if (!interactionResponse.ok) {
      return NextResponse.json({ error: googleError(interactionData, "O serviço de leitura do PDF não respondeu.") }, { status: interactionResponse.status === 429 ? 429 : 502 });
    }

    const responseText = (interactionData?.steps || [])
      .filter((step: { type?: string }) => step.type === "model_output")
      .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => step.content || [])
      .filter((part: { type?: string }) => part.type === "text")
      .map((part: { text?: string }) => part.text || "")
      .join("")
      .trim();

    let parsed: { valor_total?: number | null; nome_servico?: string; parametros_analisados?: string; metodologia?: string; observacao?: string };
    try {
      const cleaned = responseText.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
      parsed = JSON.parse(cleaned);
    } catch {
      return NextResponse.json({ error: "A IA não conseguiu interpretar o orçamento. Confira o arquivo e informe o valor manualmente." }, { status: 422 });
    }

    const value = Number(parsed.valor_total);
    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ error: parsed.observacao || "Não foi possível identificar um valor total confiável. Informe-o manualmente." }, { status: 422 });
    }

    return NextResponse.json({ valor_total: value, nome_servico: parsed.nome_servico?.trim() || null, parametros_analisados: parsed.parametros_analisados?.trim() || null, metodologia: parsed.metodologia?.trim() || null, observacao: parsed.observacao || null, arquivo: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível analisar o orçamento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
