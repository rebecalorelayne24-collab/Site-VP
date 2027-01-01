import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// IDs de entidades criadas durante testes no Preview/Development. Mantemos os logs no banco, mas não os exibimos no painel.
const HIDDEN_TEST_ENTITY_IDS = ["c64a08e9-cf2f-4a62-ab4a-ee1bf30725ee", "ea2202aa-de04-43fc-b485-b76afc7b974c", "22a12caa-2128-473a-8172-bb984576f451", "6557386a-f5cf-497c-b176-e9383577a443", "a1a0f8fa-a813-482f-988e-ee08e64519bf", "6705b7cc-41e7-483f-a007-99b268c4b446", "7a5c3e48-ed63-46f1-9d2b-160100315d3a", "fca3616d-7969-4cd6-ad0f-ce56fad9a41d", "cf84a079-8f72-4801-ab43-eb1324d08b32", "df846365-c67a-41a7-a85a-62c46e16df32", "6a56694c-3ca0-4ffd-be9f-1ac0aa7d4cdc", "48e51dd4-c9ef-45ae-af30-f184fc26913a", "ffa6568b-648e-4870-864c-c047c793c4c6", "960907b4-52b3-4016-b994-194fe0605113", "ef42c155-bad6-4a53-a8ec-4e78b5943345", "9e2b6834-c897-46a5-8e92-f1b443e58c87", "eee79721-8ef3-4c6c-9d4e-a15a15b06893", "1438ca37-3ce3-4931-894a-b8921597e2bb", "8d613406-62a9-4803-a001-de41fe294980", "78c8c99f-ce3c-4013-8be3-b2ffae96769a", "e66069a0-5b6c-418a-90ce-7320f6527faf", "6b9f5485-b0da-4ee7-a385-f3328e43d7a3", "cf2cd895-51b5-486b-b137-b47e6fd9b31f"];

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
      fetch(apiUrl + "/vp_auditoria?select=id,ator_user_id,acao,entidade,entidade_id,usuario_afetado_id,detalhes,ocorrido_em&or=(entidade_id.is.null,entidade_id.not.in.(" + HIDDEN_TEST_ENTITY_IDS.join(",") + "))&ocorrido_em=gte.2027-01-01T03%3A00%3A00Z&order=ocorrido_em.desc&limit=500", { headers, cache: "no-store" }),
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
