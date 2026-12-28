import { requireAdminAccess } from "@/lib/auth/permissions";
import TeamDevelopment from "@/components/equipe/team-development";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  await requireAdminAccess();
  return <TeamDevelopment />;
}
