import { requireModulePermission } from "@/lib/auth/permissions";
import AgendaCalendar from "@/components/agenda/agenda-calendar";

export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  await requireModulePermission("agenda", "visualizar");
  return <AgendaCalendar />;
}
