"use client";

import { useEffect, useMemo, useState } from "react";

type DriveFile = { id: string; name: string; mimeType: string; url: string; updatedAt?: string; size?: number };
type DriveFolder = { id: string; name: string; url: string; folders: DriveFolder[]; files: DriveFile[] };
type DriveResponse = { root: { id: string; name: string } | null; folders: DriveFolder[]; totalItems: number; truncated: boolean; message: string | null };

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
function flattenFolders(folders: DriveFolder[], path: string[] = [], parentId: string | null = null): Array<{ folder: DriveFolder; path: string[]; parentId: string | null }> {
  return folders.flatMap((folder) => {
    const next = [...path, folder.name];
    return [{ folder, path: next, parentId }, ...flattenFolders(folder.folders || [], next, folder.id)];
  });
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/documentos", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar os documentos.");
      setData(result);
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar documentos.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const allFolders = useMemo(() => flattenFolders(data?.folders || []), [data]);
  const selected = allFolders.find((item) => item.folder.id === selectedId)?.folder || null;
  const currentFolders = selected ? (selected.folders || []) : (data?.folders || []);
  const currentFiles = selected?.files || [];
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const folders = allFolders.filter(({ folder, path }) => folder.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)).map(({ folder, path }) => ({ kind: "folder" as const, id: folder.id, name: folder.name, path: path.join(" / "), url: folder.url }));
    const files = allFolders.flatMap(({ folder, path }) => (folder.files || []).filter((file) => file.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)).map((file) => ({ kind: "file" as const, id: file.id, name: file.name, path: [...path, file.name].join(" / "), url: file.url, mimeType: file.mimeType, updatedAt: file.updatedAt, size: file.size })));
    return [...folders, ...files];
  }, [allFolders, normalizedQuery]);
  const selectedEntry = selected ? allFolders.find((item) => item.folder.id === selectedId) || null : null;
  const breadcrumbEntries = selectedEntry ? selectedEntry.path.map((_, index) => allFolders.find((item) => item.path.length === index + 1 && item.path.every((part, partIndex) => part === selectedEntry.path[partIndex]))) : [];

  return (
    <div className="documents-page">
      <section className="documents-hero">
        <div><span className="eyebrow">ORGANIZAÇÃO · GOOGLE DRIVE</span><h1>Gestão Documental</h1><p>Consulte os arquivos da Vice-Presidência e navegue pelas pastas existentes no Drive.</p></div>
        <button className="documents-refresh" onClick={() => void load()} disabled={loading}>{loading ? "Atualizando..." : "↻ Atualizar"}</button>
      </section>

      <section className="documents-toolbar">
        <label className="documents-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar pasta ou documento..." /></label>
        <div className="documents-summary"><strong>{data?.folders.length ?? 0}</strong> pastas principais <span>·</span> <strong>{data?.totalItems ?? 0}</strong> itens encontrados</div>
      </section>

      {error && <div className="documents-error" role="alert"><strong>Não foi possível abrir o Drive.</strong><p>{error}</p><button onClick={() => void load()}>Tentar novamente</button></div>}
      {loading && !data && <div className="documents-empty"><span className="documents-spinner" />Conectando ao Google Drive...</div>}

      {!loading && data && normalizedQuery && (
        <section className="documents-panel">
          <div className="documents-panel-heading"><div><span className="eyebrow">RESULTADOS</span><h2>Busca no Drive</h2></div><span>{searchResults.length} resultado(s)</span></div>
          {searchResults.length ? <div className="documents-list">{searchResults.map((item) => <a className="document-row" key={item.kind + item.id} href={item.url || undefined} target="_blank" rel="noreferrer"><span className={item.kind === "folder" ? "document-type folder-type" : "document-type"}>{item.kind === "folder" ? "DIR" : fileIcon(item.mimeType || "")}</span><span className="document-main"><strong>{item.name}</strong><small>{item.path}</small></span><span className="document-open">Abrir ↗</span></a>)}</div> : <div className="documents-empty">Nenhum resultado encontrado para “{query}”.</div>}
        </section>
      )}

      {!loading && data && !normalizedQuery && (
        <>
          <div className="documents-breadcrumb"><button onClick={() => setSelectedId(null)} className={!selected ? "current" : ""}>{data.root?.name || "Meu Drive"}</button>{breadcrumbEntries.map((entry, index) => entry && <span key={entry.folder.id}> / <button className={index === breadcrumbEntries.length - 1 ? "current" : ""} onClick={() => setSelectedId(entry.folder.id)}>{entry.folder.name}</button></span>)}</div>
          {selected && <button className="documents-back" onClick={() => { const parent = allFolders.find((item) => item.folder.id === selectedId); setSelectedId(parent?.parentId || null); }}>← Voltar</button>}
          {currentFolders.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">{selected ? "SUBPASTAS" : "ESTRUTURA PRINCIPAL"}</span><h2>{selected ? "Pastas desta seção" : "Pastas da Vice-Presidência"}</h2></div><span>{currentFolders.length} pasta(s)</span></div><div className="documents-folder-grid">{currentFolders.map((folder) => <button className="documents-folder-card" key={folder.id} onClick={() => setSelectedId(folder.id)}><span className="folder-symbol">▰</span><span className="folder-card-copy"><strong>{folder.name}</strong><small>{folder.folders?.length || 0} subpastas · {folder.files?.length || 0} arquivos</small></span><span className="folder-arrow">→</span></button>)}</div></section>}
          {currentFiles.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">ARQUIVOS</span><h2>Documentos nesta pasta</h2></div><span>{currentFiles.length} arquivo(s)</span></div><div className="documents-list">{currentFiles.map((file) => <a className="document-row" key={file.id} href={file.url || undefined} target="_blank" rel="noreferrer"><span className="document-type">{fileIcon(file.mimeType)}</span><span className="document-main"><strong>{file.name}</strong><small>Atualizado em {formatDate(file.updatedAt)} · {formatSize(file.size)}</small></span><span className="document-open">Abrir ↗</span></a>)}</div></section>}
          {currentFolders.length === 0 && currentFiles.length === 0 && <div className="documents-empty">Esta pasta ainda não possui subpastas ou arquivos listados.</div>}
        </>
      )}
      {data?.truncated && <p className="documents-warning">A listagem atingiu o limite de segurança de itens do Drive. Alguns arquivos podem não aparecer nesta consulta.</p>}
      <p className="documents-footnote">A consulta é somente leitura. Os arquivos permanecem armazenados no Google Drive; abrir um documento leva à sua página original.</p>
    </div>
  );
}
