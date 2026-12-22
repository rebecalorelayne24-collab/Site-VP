import { requireModulePermission } from "@/lib/auth/permissions";
import DocumentLibrary from "@/components/documentos/document-library";

export const dynamic = "force-dynamic";

export default async function DocumentosPage() {
  await requireModulePermission("documentos", "visualizar");
  return <main className="shell"><section className="workspace"><div className="content"><DocumentLibrary /></div></section></main>;
}
