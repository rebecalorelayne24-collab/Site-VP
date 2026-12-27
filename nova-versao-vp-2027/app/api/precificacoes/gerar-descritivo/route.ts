import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "gemini-3.5-flash-lite";
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });

    const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
    const token = tokenResult.data?.token;
    const apiUrl = process.env.NEON_DATA_API_URL;
    if (tokenResult.error || !token || !apiUrl) return NextResponse.json({ error: "Não foi possível validar seu acesso." }, { status: 503 });

    const headers = { Authorization: "Bearer " + token };
    const [profileResponse, permissionsResponse] = await Promise.all([
      fetch(apiUrl + "/vp_perfis?select=status,cargo&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
      fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.precificacao&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store" }),
    ]);
    if (!profileResponse.ok || !permissionsResponse.ok) return NextResponse.json({ error: "Não foi possível consultar suas permissões." }, { status: 503 });
    const profile = (await profileResponse.json())?.[0];
    const permissions = await permissionsResponse.json();
    const isVP = profile?.cargo === "vice_presidente" || (session.user as { role?: string }).role === "admin";
    const canEdit = permissions.some((p: { acao: string; permitido: boolean }) => p.acao === "editar" && p.permitido);
    if (!profile || profile.status !== "ativo" || !["vice_presidente", "assessora"].includes(profile.cargo) || (!isVP && !canEdit)) {
      return NextResponse.json({ error: "Você não tem permissão para gerar o descritivo." }, { status: 403 });
    }

    const body = await request.json();
    const modalidade = body.modalidade === "terceirizado" ? "terceirizado" : body.modalidade === "autoral" ? "autoral" : "";
    const servico = clean(body.servico);
    const cliente = clean(body.cliente);
    if (!modalidade || !servico || !cliente) return NextResponse.json({ error: "Informe cliente, modalidade e serviço." }, { status: 400 });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "A geração por IA está indisponível: falta configurar a integração no ambiente Preview." }, { status: 503 });

    const context = body.contexto && typeof body.contexto === "object" ? body.contexto : {};
    const input = {
      modalidade: modalidade === "autoral" ? "Serviço autoral executado pela Farmácia Jr." : "Serviço terceirizado, executado tecnicamente por laboratório parceiro",
      servico, cliente, quantidade: Number(body.quantidade) || 1,
      prazo: Number(body.prazo) || null, unidade_prazo: clean(body.unidade_prazo),
      parametros: clean(body.parametros), metodologia: clean(body.metodologia),
      coleta: Boolean(body.coleta),
      rascunho_existente: {
        sobre: clean(context.sobre), escopo: clean(context.escopo), entregaveis: clean(context.entregaveis),
        compromissos: clean(context.compromissos), responsabilidades: clean(context.responsabilidades), limitacoes: clean(context.limitacoes)
      }
    };
    const prompt = `Você é redator técnico de propostas de serviços de uma empresa júnior de consultoria farmacêutica. Elabore um RASCUNHO de descritivo técnico claro, profissional, objetivo e compreensível para o cliente, sem incluir preços, descontos, margem, taxas ou cálculos comerciais.
Use somente fatos fornecidos no contexto. Não invente normas, certificações, equipamentos, métodos, etapas laboratoriais, prazos adicionais, resultados garantidos, acreditação, responsabilidades ou entregáveis. Em serviço terceirizado, deixe claro que a execução analítica é realizada por laboratório parceiro quando isso decorre da modalidade; não atribua à Farmácia Jr. a execução laboratorial. Parâmetros e metodologia só podem ser descritos se fornecidos. Se houver lacunas, use formulações prudentes e sinalize a necessidade de validação no campo observacao; não transforme suposições em compromissos. Aproveite e refine o rascunho existente, quando houver.
Retorne APENAS JSON válido com strings para as chaves: sobre, escopo, entregaveis, compromissos, responsabilidades, limitacoes, observacao.
- sobre: o que é o serviço e sua finalidade.
- escopo: atividades incluídas e limites do trabalho.
- entregaveis: produtos/documentos/resultados efetivamente previstos; se não houver informação suficiente, redija de forma conservadora.
- compromissos: compromissos da Farmácia Jr. compatíveis com os dados, sem prometer o que não foi informado.
- responsabilidades: informações, amostras, documentos, aprovações ou condições que o cliente deve fornecer, sem inventar exigências específicas.
- limitacoes: exclusões, dependências e itens não incluídos; se não foram definidos, declarar que devem ser alinhados antes da contratação em vez de inventar exclusões.
- observacao: liste brevemente pontos que a assessora precisa confirmar antes de enviar.
CONTEXTO: ${JSON.stringify(input)}`;

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, store: false, input: [{ type: "text", text: prompt }],
        generation_config: { thinking_level: "minimal", max_output_tokens: 2200 }
      }),
      signal: AbortSignal.timeout(60000)
    });
    const data = await response.json();
    if (!response.ok) {
      const detail = data?.error?.message;
      return NextResponse.json({ error: detail || "O serviço de IA não conseguiu gerar o descritivo." }, { status: response.status === 429 ? 429 : 502 });
    }
    const text = (data?.steps || [])
      .filter((step: { type?: string }) => step.type === "model_output")
      .flatMap((step: { content?: Array<{ type?: string; text?: string }> }) => step.content || [])
      .filter((part: { type?: string }) => part.type === "text")
      .map((part: { text?: string }) => part.text || "")
      .join("").trim();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    } catch {
      return NextResponse.json({ error: "A IA retornou um formato inesperado. Tente novamente." }, { status: 422 });
    }
    const fields = ["sobre", "escopo", "entregaveis", "compromissos", "responsabilidades", "limitacoes", "observacao"];
    const result: Record<string, string> = {};
    for (const field of fields) result[field] = clean(parsed[field]);
    if (fields.slice(0, 6).some(field => !result[field])) return NextResponse.json({ error: "A IA não conseguiu preencher todas as seções. Revise os dados e tente novamente." }, { status: 422 });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível gerar o descritivo técnico.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
