import { requireModulePermission } from "@/lib/auth/permissions";
import DocumentLibrary from "@/components/documentos/document-library";

export const dynamic = "force-dynamic";

export default async function DocumentosPage() {
  await requireModulePermission("documentos", "visualizar");
  return (
    <main className="shell">
      <section className="workspace">
        <header className="topbar">
          <div className="crumb"><a href="/">Vice-Presidência</a> <span>/</span> Gestão Documental</div>
          <a className="finance-back" href="/">Voltar ao início</a>
        </header>
        <div className="content"><DocumentLibrary /></div>
      </section>
    </main>
  );
}
