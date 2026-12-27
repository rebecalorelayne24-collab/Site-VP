import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    if (!(file instanceof File) || file.type !== "application/pdf") {
      return NextResponse.json({ error: "Envie um orçamento em formato PDF." }, { status: 400 });
    }
    if (file.size === 0 || file.size > 12 * 1024 * 1024) {
      return NextResponse.json({ error: "O PDF deve ter conteúdo e até 12 MB." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "A leitura automática está indisponível: falta configurar a integração de IA no ambiente Preview." }, { status: 503 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const base64 = bytes.toString("base64");
    const aiResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: "Analise este orçamento de laboratório parceiro. Identifique o VALOR TOTAL BRUTO cobrado pelo laboratório pelo serviço orçado, antes de qualquer margem ou taxa da Farmácia Jr. Não confunda valor unitário, subtotal, valor de coleta, impostos destacados ou total de vários serviços. Se houver mais de um serviço, use o total do orçamento referente ao escopo apresentado. Retorne somente JSON válido neste formato: {\\"valor_total\\": 123.45, \\"moeda\\": \\"BRL\\", \\"observacao\\": \\"breve explicação do valor identificado\\\\"}. Se não conseguir identificar com segurança, use valor_total null e explique em observacao. Não invente valores." },
            { inline_data: { mime_type: "application/pdf", data: base64 } }
          ]
        }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" }
      }),
      signal: AbortSignal.timeout(45000)
    });
    const aiData = await aiResponse.json();
    if (!aiResponse.ok) {
      const message = aiData?.error?.message || "O serviço de leitura do PDF não respondeu.";
      return NextResponse.json({ error: message }, { status: aiResponse.status === 429 ? 429 : 502 });
    }
    const responseText = aiData?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("") || "";
    let parsed: { valor_total?: number | null; observacao?: string };
    try { parsed = JSON.parse(responseText); } catch { return NextResponse.json({ error: "A IA não conseguiu interpretar o orçamento. Confira o arquivo e informe o valor manualmente." }, { status: 422 }); }
    const value = Number(parsed.valor_total);
    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ error: parsed.observacao || "Não foi possível identificar um valor total confiável. Informe-o manualmente." }, { status: 422 });
    }
    return NextResponse.json({ valor_total: value, observacao: parsed.observacao || null, arquivo: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível analisar o orçamento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
