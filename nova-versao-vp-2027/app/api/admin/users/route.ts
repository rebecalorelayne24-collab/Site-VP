import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";

async function requireAdmin() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 }) };
  if ((session.user as { role?: string }).role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso restrito à Vice-Presidente." }, { status: 403 }) };
  }
  const tokenMethod = (auth as unknown as { token?: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  if (typeof tokenMethod !== "function") {
    return { error: NextResponse.json({ error: "A versão do SDK de autenticação não disponibiliza token nesta rota." }, { status: 503 }) };
  }
  const { data: tokenData, error } = await tokenMethod();
  const tokenValue = typeof tokenData?.token === "string" ? tokenData.token : null;
  if (error || !tokenValue) {
    return { error: NextResponse.json({ error: "Não foi possível validar sua sessão no banco." }, { status: 401 }) };
  }
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (!apiUrl) return { error: NextResponse.json({ error: "A API do banco não está configurada." }, { status: 503 }) };
  return { session, token: tokenValue, apiUrl };
}

async function dataApi(apiUrl: string, token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(apiUrl + path, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await response.text();
  if (!response.ok) throw new Error(body || `Falha na API do banco (${response.status}).`);
  return body ? JSON.parse(body) : null;
}

export async function POST(request: NextRequest) {
  const access = await requireAdmin();
  if (access.error) return access.error;

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!name || name.length > 160) return NextResponse.json({ error: "Informe um nome válido." }, { status: 400 });
    if (!/^[^\s@]+@farmaciajr\.com$/.test(email)) {
      return NextResponse.json({ error: "Use um e-mail institucional terminado em @farmaciajr.com." }, { status: 400 });
    }

    const users = await dataApi(access.apiUrl, access.token, "/rpc/vp_admin_list_users", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const existing = Array.isArray(users)
      ? users.find((user: { email?: string }) => user.email?.toLowerCase() === email)
      : null;

    let userId: string;
    let created = false;
    if (existing) {
      if (existing.bloqueado) {
        return NextResponse.json({ error: "Esta conta já existe e está bloqueada. Reative o acesso antes de reenviar o primeiro acesso." }, { status: 409 });
      }
      userId = existing.user_id;
    } else {
      const createdUser = await (auth as any).api.createUser({
        body: {
          email,
          name,
          password: "Tmp-" + randomBytes(32).toString("hex") + "!a9",
          role: "user",
        },
        headers: await headers(),
      });
      if (!createdUser?.id) {
        throw new Error("O Neon Auth não retornou a identificação da nova conta.");
      }
      userId = createdUser.id;
      created = true;
    }

    if (created) {
      await dataApi(access.apiUrl, access.token, "/vp_perfis?on_conflict=user_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: userId, nome_exibicao: name, cargo: "assessora", status: "ativo",
          gestao_inicio: 2027, criado_por: access.session.user.id,
        }),
      });

      // Novas integrantes começam com consulta liberada; ações de escrita são individuais.
      const viewOnlyModules = [
        "painel_executivo", "financeiro", "precificacao", "planejamento_departamental",
        "compras", "conhecimento", "eventos", "reembolsos", "documentos",
        "contratos", "equipe", "processos", "academia", "auditoria", "agenda", "riscos",
      ];
      await dataApi(access.apiUrl, access.token, "/vp_permissoes?on_conflict=user_id,modulo,acao", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(viewOnlyModules.map((modulo) => ({
          user_id: userId, modulo, acao: "visualizar", permitido: true,
          atualizado_por: access.session.user.id,
        }))),
      });
    }

    await dataApi(access.apiUrl, access.token, "/vp_auditoria", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        ator_user_id: access.session.user.id,
        usuario_afetado_id: userId,
        acao: existing ? "novo_convite_conta_existente" : "integrante_cadastrada",
        entidade: "vp_perfis",
        entidade_id: userId,
        detalhes: { email, conta_nova: created, perfil_e_permissoes_preservados: Boolean(existing) },
      }),
    });

    return NextResponse.json({ userId, created, reusedExisting: Boolean(existing) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível concluir o cadastro.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const access = await requireAdmin();
  if (access.error) return access.error;

  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    const action = body.action;
    if (action === "update_profile") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const cargo = typeof body.cargo === "string" ? body.cargo.trim() : "";
      const allowedCargo = ["assessora", "vice_presidente"];
      if (!userId || !name || name.length > 160 || !allowedCargo.includes(cargo)) {
        return NextResponse.json({ error: "Informe nome e cargo válidos." }, { status: 400 });
      }
      if (userId === access.session.user.id && cargo !== "vice_presidente") {
        return NextResponse.json({ error: "O cargo da conta administrativa principal não pode ser alterado por esta tela." }, { status: 400 });
      }
      const existing = await dataApi(access.apiUrl, access.token, "/vp_perfis?select=user_id&user_id=eq." + encodeURIComponent(userId));
      if (!Array.isArray(existing) || !existing.length) {
        return NextResponse.json({ error: "Perfil da integrante não encontrado." }, { status: 404 });
      }
      await dataApi(access.apiUrl, access.token, "/vp_perfis?user_id=eq." + encodeURIComponent(userId), {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ nome_exibicao: name, cargo, atualizado_em: new Date().toISOString() }),
      });
      await dataApi(access.apiUrl, access.token, "/vp_auditoria", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          ator_user_id: access.session.user.id, usuario_afetado_id: userId,
          acao: "dados_cadastrais_atualizados", entidade: "vp_perfis", entidade_id: userId,
          detalhes: { nome_exibicao: name, cargo },
        }),
      });
      return NextResponse.json({ success: true });
    }
    if (!userId || !["ban", "unban"].includes(action)) {
      return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
    }
    if (userId === access.session.user.id) {
      return NextResponse.json({ error: "A conta da Vice-Presidente não pode ser inativada por esta tela." }, { status: 400 });
    }

    const adminApi = (auth as any).api;
    if (action === "ban") {
      await adminApi.banUser({
        body: { userId, banReason: "Acesso inativado pela Vice-Presidência." },
        headers: await headers(),
      });
    } else {
      await adminApi.unbanUser({ body: { userId }, headers: await headers() });
    }

    await dataApi(access.apiUrl, access.token, "/vp_perfis?user_id=eq." + encodeURIComponent(userId), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: action === "ban" ? "inativo" : "ativo" }),
    });

    await dataApi(access.apiUrl, access.token, "/vp_auditoria", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        ator_user_id: access.session.user.id,
        usuario_afetado_id: userId,
        acao: action === "ban" ? "integrante_inativada" : "integrante_reativada",
        entidade: "vp_perfis",
        entidade_id: userId,
        detalhes: {},
      }),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível alterar o acesso.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
