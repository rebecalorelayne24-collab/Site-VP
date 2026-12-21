import { requireModulePermission } from "@/lib/auth/permissions";
import TasksBoard from "@/components/processos/tasks-board";

export const dynamic = "force-dynamic";

export default async function ProcessosPage() {
  await requireModulePermission("processos", "visualizar");
  return <TasksBoard />;
}
