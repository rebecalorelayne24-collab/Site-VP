import { NextResponse } from "next/server";
import { getCurrentAccess } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const access = await getCurrentAccess();
    if (!access || access.profileStatus !== "ativo") {
      return NextResponse.json({ error: "Perfil não autorizado." }, { status: 401 });
    }
    return NextResponse.json({
      isAdmin: access.isAdmin,
      profileStatus: access.profileStatus,
      cargo: access.cargo,
      permissions: access.permissions,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar as permissões." }, { status: 503 });
  }
}
