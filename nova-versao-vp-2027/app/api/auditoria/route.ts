import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });
  if ((session.user as { role?: string }).role !== "admin") {
    return NextResponse.json({ error: "A Auditoria é restrita à Vice-Presidência." }, { status: 403 });
  }

  const tokenResult = await (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) {
    return NextResponse.json({ error: "Não foi possível validar o acesso ao banco." }, { status: 503 });
  }

  const headers = { Authorization: "Bearer " + token };
  try {
    const [auditResponse, profilesResponse] = await Promise.all([
      fetch(apiUrl + "/vp_auditoria?select=id,ator_user_id,acao,entidade,entidade_id,usuario_afetado_id,detalhes,ocorrido_em&order=ocorrido_em.desc&limit=500", { headers, cache: "no-store" }),
      fetch(apiUrl + "/vp_perfis?select=user_id,nome_exibicao&limit=500", { headers, cache: "no-store" }),
    ]);
    if (!auditResponse.ok || !profilesResponse.ok) {
      const raw = !auditResponse.ok ? await auditResponse.text() : await profilesResponse.text();
      throw new Error(raw || "Falha ao consultar os registros de auditoria.");
    }
    const [logs, profiles] = await Promise.all([auditResponse.json(), profilesResponse.json()]);
    const names = new Map((Array.isArray(profiles) ? profiles : []).map((profile: { user_id: string; nome_exibicao: string }) => [profile.user_id, profile.nome_exibicao]));
    const records = (Array.isArray(logs) ? logs : []).map((item: Record<string, unknown>) => ({
      ...item,
      ator_nome: item.ator_user_id ? names.get(String(item.ator_user_id)) || "Usuária não identificada" : "Sistema",
      usuario_afetado_nome: item.usuario_afetado_id ? names.get(String(item.usuario_afetado_id)) || "Usuária não identificada" : null,
    }));
    return NextResponse.json({ records, limited: records.length === 500 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível carregar a auditoria." }, { status: 502 });
  }
}
