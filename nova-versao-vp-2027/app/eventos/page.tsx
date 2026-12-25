import { requireModulePermission } from "@/lib/auth/permissions";
import EventPlanning from "@/components/eventos/event-planning";
export const dynamic = "force-dynamic";
export default async function EventPlanningPage(){ await requireModulePermission("eventos","visualizar"); return <EventPlanning />; }