import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";

export type ModulePermission = { modulo: string; acao: string; permitido: boolean };

export type CurrentAccess = {
  userId: string;
  role: string;
  isAdmin: boolean;
  profileStatus: string;
  cargo: string;
  displayName: string;
  photoUrl: string | null;
  permissions: ModulePermission[];
};

async function readCurrentAccess(): Promise<CurrentAccess | null> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return null;

  const tokenMethod = (auth as unknown as {
    token?: () => Promise<{ data?: { token?: string } | null; error?: unknown }>;
  }).token;
  if (typeof tokenMethod !== "function") {
    throw new Error("O SDK de autenticação não disponibiliza o token necessário para consultar permissões.");
  }

  const { data, error } = await tokenMethod();
  const token = typeof data?.token === "string" ? data.token : null;
  const apiUrl = process.env.NEON_DATA_API_URL;
  if (error || !token || !apiUrl) {
    throw new Error("Não foi possível validar as permissões da sua conta.");
  }

  const headers = { Authorization: `Bearer ${token}` };
  const [profilesResponse, permissionsResponse] = await Promise.all([
    fetch(apiUrl + "/vp_perfis?select=cargo,status,nome_exibicao,foto_perfil_url&user_id=eq." + encodeURIComponent(session.user.id), {
      headers, cache: "no-store",
    }),
    fetch(apiUrl + "/vp_permissoes?select=modulo,acao,permitido&user_id=eq." + encodeURIComponent(session.user.id), {
      headers, cache: "no-store",
    }),
  ]);

  if (!profilesResponse.ok || !permissionsResponse.ok) {
    throw new Error("Não foi possível consultar seu perfil e suas permissões.");
  }

  const profiles = await profilesResponse.json();
  const permissions = await permissionsResponse.json();
  const profile = Array.isArray(profiles) ? profiles[0] : null;
  if (!profile) return null;

  return {
    userId: session.user.id,
    role: (session.user as { role?: string }).role || "user",
    isAdmin: (session.user as { role?: string }).role === "admin",
    profileStatus: profile.status,
    cargo: profile.cargo,
    displayName: profile.nome_exibicao || session.user.name || session.user.email || "Integrante da VP",
    photoUrl: profile.foto_perfil_url || null,
    permissions: Array.isArray(permissions) ? permissions : [],
  };
}

export async function getCurrentAccess() {
  return readCurrentAccess();
}

export async function requireModulePermission(moduleId: string, action = "visualizar") {
  const access = await readCurrentAccess();
  if (!access) redirect("/auth/sign-in");
  if (access.profileStatus !== "ativo") redirect("/auth/sign-in");
  if (!access.isAdmin && !access.permissions.some(
    (permission) => permission.modulo === moduleId && permission.acao === action && permission.permitido,
  )) redirect("/");
  return access;
}

export async function requireAdminAccess() {
  const access = await readCurrentAccess();
  if (!access) redirect("/auth/sign-in");
  if (access.profileStatus !== "ativo" || !access.isAdmin) redirect("/");
  return access;
}

export function hasModulePermission(access: CurrentAccess | null, moduleId: string, action = "visualizar") {
  return Boolean(access && (access.isAdmin || access.permissions.some(
    (permission) => permission.modulo === moduleId && permission.acao === action && permission.permitido,
  )));
}
