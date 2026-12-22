"use client";

import { useEffect, useMemo, useState } from "react";

type DriveFile = { id: string; name: string; mimeType: string; url: string; updatedAt?: string; size?: number };
type DriveFolder = { id: string; name: string; url: string; hasChildren?: boolean };
type DriveResponse = { root: { id: string; name: string } | null; folder?: { id: string; name: string; url: string } | null; folders: DriveFolder[]; files: DriveFile[]; totalItems: number; truncated: boolean; message: string | null };
type Breadcrumb = { id: string; name: string };

function formatDate(value?: string) {
  if (!value) return "Data não informada";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Data não informada" : date.toLocaleDateString("pt-BR");
}
function formatSize(value?: number) {
  if (!value || value <= 0) return "—";
  if (value < 1024 * 1024) return Math.max(1, Math.round(value / 1024)) + " KB";
  return (value / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " MB";
}
function fileIcon(mimeType: string) {
  if (mimeType.includes("pdf")) return "PDF";
  if (mimeType.startsWith("image/")) return "IMG";
  if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) return "XLS";
  if (mimeType.includes("document") || mimeType.includes("word")) return "DOC";
  return "ARQ";
}

export default function DocumentLibrary() {
  const [data, setData] = useState<DriveResponse | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<Breadcrumb[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(folderId: string | null = null, nextPath?: Breadcrumb[]) {
    setLoading(true);
    setError("");
    try {
      const url = folderId ? "/api/documentos?folderId=" + encodeURIComponent(folderId) : "/api/documentos";
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(18000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar os documentos.");
      setData(result);
      setCurrentId(folderId);
      if (nextPath) setBreadcrumbs(nextPath);
      else if (!folderId) setBreadcrumbs([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar documentos.");
    } finally {
      setLoading(false);
    }
  }

  function openFolder(folder: DriveFolder) {
    void load(folder.id, [...breadcrumbs, { id: folder.id, name: folder.name }]);
  }
  function goToBreadcrumb(index: number) {
    if (index < 0) {
      void load(null, []);
      return;
    }
    const path = breadcrumbs.slice(0, index + 1);
    void load(path[path.length - 1].id, path);
  }
  useEffect(() => { void load(); }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const visibleFolders = useMemo(() => (data?.folders || []).filter((folder) => folder.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)), [data, normalizedQuery]);
  const visibleFiles = useMemo(() => (data?.files || []).filter((file) => file.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)), [data, normalizedQuery]);

  return (
    <div className="documents-page">
      <section className="documents-hero">
        <div><span className="eyebrow">ORGANIZAÇÃO · GOOGLE DRIVE</span><h1>Gestão Documental</h1><p>Consulte os arquivos da Vice-Presidência. O conteúdo de cada pasta é carregado somente quando você a abre.</p></div>
        <button className="documents-refresh" onClick={() => void load(currentId, breadcrumbs)} disabled={loading}>{loading ? "Carregando..." : "↻ Atualizar"}</button>
      </section>

      <section className="documents-toolbar">
        <label className="documents-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nesta pasta..." /></label>
        <div className="documents-summary"><strong>{data?.folders.length ?? 0}</strong> pastas <span>·</span> <strong>{data?.files.length ?? 0}</strong> arquivos nesta visualização</div>
      </section>

      {error && <div className="documents-error" role="alert"><strong>Não foi possível abrir o Drive.</strong><p>{error}</p><button onClick={() => void load(currentId, breadcrumbs)}>Tentar novamente</button></div>}
      {loading && <div className="documents-empty"><span className="documents-spinner" />{currentId ? "Carregando conteúdo da pasta..." : "Conectando ao Google Drive..."}</div>}

      {!loading && data && (
        <>
          <div className="documents-breadcrumb">
            <button onClick={() => goToBreadcrumb(-1)} className={!currentId ? "current" : ""}>{data.root?.name || "Meu Drive"}</button>
            {breadcrumbs.map((entry, index) => <span key={entry.id}> / <button className={index === breadcrumbs.length - 1 ? "current" : ""} onClick={() => goToBreadcrumb(index)}>{entry.name}</button></span>)}
          </div>
          {data.folder && <a className="documents-back" href={data.folder.url} target="_blank" rel="noreferrer">Abrir esta pasta no Google Drive ↗</a>}

          {visibleFolders.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">{currentId ? "SUBPASTAS" : "ESTRUTURA PRINCIPAL"}</span><h2>{currentId ? "Pastas desta seção" : "Pastas da Vice-Presidência"}</h2></div><span>{visibleFolders.length} pasta(s)</span></div><div className="documents-folder-grid">{visibleFolders.map((folder) => <button className="documents-folder-card" key={folder.id} onClick={() => openFolder(folder)}><span className="folder-symbol">▰</span><span className="folder-card-copy"><strong>{folder.name}</strong><small>{folder.hasChildren ? "Contém subpastas ou arquivos" : "Abrir conteúdo"}</small></span><span className="folder-arrow">→</span></button>)}</div></section>}

          {visibleFiles.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">ARQUIVOS</span><h2>Documentos nesta pasta</h2></div><span>{visibleFiles.length} arquivo(s)</span></div><div className="documents-list">{visibleFiles.map((file) => <a className="document-row" key={file.id} href={file.url || undefined} target="_blank" rel="noreferrer"><span className="document-type">{fileIcon(file.mimeType)}</span><span className="document-main"><strong>{file.name}</strong><small>Atualizado em {formatDate(file.updatedAt)} · {formatSize(file.size)}</small></span><span className="document-open">Abrir ↗</span></a>)}</div></section>}

          {visibleFolders.length === 0 && visibleFiles.length === 0 && <div className="documents-empty">{normalizedQuery ? "Nenhum resultado nesta pasta." : "Esta pasta ainda não possui subpastas ou arquivos."}</div>}
          {data.truncated && <p className="documents-warning">Esta pasta possui muitos itens. A listagem foi limitada por segurança.</p>}
        </>
      )}
      <p className="documents-footnote">A consulta é somente leitura. Os arquivos permanecem armazenados no Google Drive; abrir um documento leva à sua página original.</p>
    </div>
  );
}
