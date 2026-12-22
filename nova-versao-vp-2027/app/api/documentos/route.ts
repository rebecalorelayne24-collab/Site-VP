import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getAccess() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { response: NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 }) };
  const tokenMethod = (auth as unknown as { token: () => Promise<{ data?: { token?: string } | null; error?: unknown }> }).token;
  const tokenResult = await tokenMethod();
  const token = tokenResult.data?.token;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (tokenResult.error || !token || !apiUrl) return { response: NextResponse.json({ error: "Não foi possível validar o acesso." }, { status: 503 }) };

  const headers = { Authorization: "Bearer " + token };
  const profileResponse = await fetch(apiUrl + "/vp_perfis?select=status&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store", signal: AbortSignal.timeout(7000) });
  const profiles = await profileResponse.json();
  if (!profileResponse.ok || profiles?.[0]?.status !== "ativo") return { response: NextResponse.json({ error: "Perfil inativo ou não cadastrado." }, { status: 403 }) };

  const permissionResponse = await fetch(apiUrl + "/vp_permissoes?select=acao,permitido&modulo=eq.documentos&user_id=eq." + encodeURIComponent(session.user.id), { headers, cache: "no-store", signal: AbortSignal.timeout(7000) });
  const permissions = await permissionResponse.json();
  if (!permissionResponse.ok) return { response: NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 }) };
  const isAdmin = ((session.user as { role?: string }).role || "user") === "admin";
  const canView = isAdmin || permissions.some((item: { acao: string; permitido: boolean }) => item.acao === "visualizar" && item.permitido);
  if (!canView) return { response: NextResponse.json({ error: "Você não tem permissão para visualizar a Gestão Documental." }, { status: 403 }) };
  return { allowed: true };
}

type DriveFile = { id: string; name: string; mimeType: string; url: string; updatedAt?: string; size?: number };
type DriveFolder = { id: string; name: string; url: string; hasChildren?: boolean };

export async function GET(request: NextRequest) {
  const access = await getAccess();
  if ("response" in access) return access.response;
  const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_DRIVE_WEBHOOK_SECRET;
  if (!scriptUrl || !secret) return NextResponse.json({ error: "A integração com o Google Drive não está configurada neste ambiente." }, { status: 503 });

  const folderId = request.nextUrl.searchParams.get("folderId");
  try {
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "listDrive", secret, folderId }),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    const result = await response.json().catch(() => null) as {
      ok?: boolean; root?: { id: string; name: string }; folder?: { id: string; name: string; url: string };
      folders?: DriveFolder[]; files?: DriveFile[]; totalItems?: number; truncated?: boolean; message?: string; error?: string;
    } | null;
    if (!response.ok || !result?.ok || !Array.isArray(result.folders) || !Array.isArray(result.files)) {
      return NextResponse.json({ error: result?.error || result?.message || "Não foi possível carregar esta pasta do Drive." }, { status: 502 });
    }
    return NextResponse.json({
      root: result.root || null,
      folder: result.folder || null,
      folders: result.folders,
      files: result.files,
      totalItems: Number(result.totalItems || 0),
      truncated: Boolean(result.truncated),
      message: result.message || null,
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json({ error: timedOut ? "O Google Drive demorou mais que o esperado para responder. Tente novamente." : "Não foi possível conectar ao Google Drive. Tente novamente." }, { status: timedOut ? 504 : 502 });
  }
}
