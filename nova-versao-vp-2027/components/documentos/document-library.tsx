"use client";

import { useEffect, useMemo, useState } from "react";
import DocumentAssistant from "@/components/documentos/document-assistant";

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
  if (mimeType.includes("presentation") || mimeType.includes("powerpoint")) return "PPT";
  return "ARQ";
}

export default function DocumentLibrary() {
  const [data, setData] = useState<DriveResponse | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<Breadcrumb[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerData, setPickerData] = useState<DriveResponse | null>(null);
  const [pickerPath, setPickerPath] = useState<Breadcrumb[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<{ id: string; path: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadError, setUploadError] = useState("");

  async function fetchFolder(folderId: string | null) {
    const url = folderId ? "/api/documentos?folderId=" + encodeURIComponent(folderId) : "/api/documentos";
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar esta pasta.");
    return result as DriveResponse;
  }

  async function load(folderId: string | null = null, nextPath?: Breadcrumb[]) {
    setLoading(true);
    setError("");
    try {
      setData(await fetchFolder(folderId));
      setCurrentId(folderId);
      if (nextPath) setBreadcrumbs(nextPath);
      else if (!folderId) setBreadcrumbs([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar documentos.");
    } finally {
      setLoading(false);
    }
  }

  async function loadPicker(folderId: string | null, nextPath: Breadcrumb[]) {
    setPickerLoading(true);
    setUploadError("");
    try {
      setPickerData(await fetchFolder(folderId));
      setPickerPath(nextPath);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Não foi possível abrir a pasta.");
    } finally {
      setPickerLoading(false);
    }
  }

  function openPicker() {
    setUploadError("");
    setUploadMessage("");
    setFile(null);
    setSelectedFolder(null);
    setPickerOpen(true);
    void loadPicker(null, []);
  }
  function openFolder(folder: DriveFolder) {
    void load(folder.id, [...breadcrumbs, { id: folder.id, name: folder.name }]);
  }
  function goToBreadcrumb(index: number) {
    if (index < 0) return void load(null, []);
    const path = breadcrumbs.slice(0, index + 1);
    void load(path[path.length - 1].id, path);
  }
  function openPickerFolder(folder: DriveFolder) {
    void loadPicker(folder.id, [...pickerPath, { id: folder.id, name: folder.name }]);
  }
  function pickerBreadcrumb(index: number) {
    if (index < 0) return void loadPicker(null, []);
    const path = pickerPath.slice(0, index + 1);
    void loadPicker(path[path.length - 1].id, path);
  }
  function chooseCurrentFolder() {
    if (!pickerData?.root) return;
    const id = pickerData.folder?.id || pickerData.root.id;
    const path = pickerPath.length ? pickerPath.map((item) => item.name).join(" / ") : pickerData.root.name;
    setSelectedFolder({ id, path });
    setPickerOpen(false);
  }

  async function sendDocument() {
    if (!file || !selectedFolder) return setUploadError("Selecione um arquivo e uma pasta de destino.");
    setUploading(true);
    setUploadError("");
    setUploadMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("folderId", selectedFolder.id);
      const response = await fetch("/api/documentos", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar o documento.");
      setUploadMessage("Documento enviado para " + selectedFolder.path + ".");
      const uploadedFolderId = selectedFolder.id;
      setFile(null);
      setSelectedFolder(null);
      const input = document.getElementById("document-upload-input") as HTMLInputElement | null;
      if (input) input.value = "";
      if (currentId === uploadedFolderId) void load(currentId, breadcrumbs);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Falha ao enviar documento.");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const visibleFolders = useMemo(() => (data?.folders || []).filter((folder) => folder.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)), [data, normalizedQuery]);
  const visibleFiles = useMemo(() => (data?.files || []).filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery)), [data, normalizedQuery]);

  return (
    <div className="documents-page">
      <section className="documents-hero">
        <div><span className="eyebrow">ORGANIZAÇÃO · GOOGLE DRIVE</span><h1>Gestão Documental</h1><p>Consulte, organize e adicione documentos às pastas da Vice-Presidência.</p></div>
        <div className="documents-hero-actions">
          <button className="documents-add" onClick={openPicker}>＋ Novo documento</button>
          <button className="documents-refresh" onClick={() => void load(currentId, breadcrumbs)} disabled={loading}>{loading ? "Carregando..." : "↻ Atualizar"}</button>
        </div>
      </section>

      <section className="documents-upload-inline">
        <div className="documents-upload-copy"><strong>Adicionar documento ao Drive</strong><span>{selectedFolder ? "Destino: " + selectedFolder.path : "Escolha a pasta e a subpasta de destino antes de enviar."}</span></div>
        <button className="documents-folder-select" onClick={openPicker}>{selectedFolder ? "Alterar pasta" : "Selecionar pasta e subpastas"}</button>
        <label className="documents-file-pick" htmlFor="document-upload-input">{file ? file.name : "Escolher arquivo"}</label>
        <input id="document-upload-input" className="documents-file-input" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt,.ppt,.pptx" onChange={(event) => setFile(event.target.files?.[0] || null)} />
        <button className="documents-send" onClick={() => void sendDocument()} disabled={!file || !selectedFolder || uploading}>{uploading ? "Enviando..." : "Enviar documento"}</button>
      </section>
      {uploadMessage && <div className="documents-upload-success" role="status">{uploadMessage}</div>}
      {uploadError && !pickerOpen && <div className="documents-error" role="alert"><strong>Não foi possível enviar.</strong><p>{uploadError}</p></div>}

      <DocumentAssistant folderId={currentId} currentPath={breadcrumbs.length ? breadcrumbs.map((item) => item.name).join(" / ") : data?.root?.name || "Meu Drive"} />

      <section className="documents-toolbar">
        <label className="documents-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nesta pasta..." /></label>
        <div className="documents-summary"><strong>{data?.folders.length ?? 0}</strong> pastas <span>·</span> <strong>{data?.files.length ?? 0}</strong> arquivos nesta visualização</div>
      </section>

      {error && <div className="documents-error" role="alert"><strong>Não foi possível abrir o Drive.</strong><p>{error}</p><button onClick={() => void load(currentId, breadcrumbs)}>Tentar novamente</button></div>}
      {loading && <div className="documents-empty"><span className="documents-spinner" />{currentId ? "Carregando conteúdo da pasta..." : "Conectando ao Google Drive..."}</div>}

      {!loading && data && <>
        <div className="documents-breadcrumb">
          <button onClick={() => goToBreadcrumb(-1)} className={!currentId ? "current" : ""}>{data.root?.name || "Meu Drive"}</button>
          {breadcrumbs.map((entry, index) => <span key={entry.id}> / <button className={index === breadcrumbs.length - 1 ? "current" : ""} onClick={() => goToBreadcrumb(index)}>{entry.name}</button></span>)}
        </div>
        {data.folder && <a className="documents-back" href={data.folder.url} target="_blank" rel="noreferrer">Abrir esta pasta no Google Drive ↗</a>}
        {visibleFolders.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">{currentId ? "SUBPASTAS" : "ESTRUTURA PRINCIPAL"}</span><h2>{currentId ? "Pastas desta seção" : "Pastas da Vice-Presidência"}</h2></div><span>{visibleFolders.length} pasta(s)</span></div><div className="documents-folder-grid">{visibleFolders.map((folder) => <button className="documents-folder-card" key={folder.id} onClick={() => openFolder(folder)}><span className="folder-symbol">▰</span><span className="folder-card-copy"><strong>{folder.name}</strong><small>{folder.hasChildren ? "Contém subpastas ou arquivos" : "Abrir conteúdo"}</small></span><span className="folder-arrow">→</span></button>)}</div></section>}
        {visibleFiles.length > 0 && <section className="documents-panel"><div className="documents-panel-heading"><div><span className="eyebrow">ARQUIVOS</span><h2>Documentos nesta pasta</h2></div><span>{visibleFiles.length} arquivo(s)</span></div><div className="documents-list">{visibleFiles.map((item) => <a className="document-row" key={item.id} href={item.url || undefined} target="_blank" rel="noreferrer"><span className="document-type">{fileIcon(item.mimeType)}</span><span className="document-main"><strong>{item.name}</strong><small>Atualizado em {formatDate(item.updatedAt)} · {formatSize(item.size)}</small></span><span className="document-open">Abrir ↗</span></a>)}</div></section>}
        {visibleFolders.length === 0 && visibleFiles.length === 0 && <div className="documents-empty">{normalizedQuery ? "Nenhum resultado nesta pasta." : "Esta pasta ainda não possui subpastas ou arquivos."}</div>}
        {data.truncated && <p className="documents-warning">Esta pasta possui muitos itens. A listagem foi limitada por segurança.</p>}
      </>}

      <p className="documents-footnote">Os arquivos permanecem armazenados no Google Drive. O envio cria uma cópia na pasta escolhida e não altera documentos existentes.</p>

      {pickerOpen && <div className="documents-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPickerOpen(false); }}>
        <section className="documents-picker" role="dialog" aria-modal="true" aria-labelledby="documents-picker-title">
          <div className="documents-picker-heading"><div><span className="eyebrow">DESTINO DO ARQUIVO</span><h2 id="documents-picker-title">Selecionar pasta</h2><p>Navegue pelas pastas e subpastas até chegar ao local desejado.</p></div><button className="documents-picker-close" onClick={() => setPickerOpen(false)} aria-label="Fechar">×</button></div>
          <div className="documents-picker-breadcrumb"><button onClick={() => pickerBreadcrumb(-1)} className={pickerPath.length === 0 ? "current" : ""}>{pickerData?.root?.name || "Meu Drive"}</button>{pickerPath.map((entry, index) => <span key={entry.id}> / <button className={index === pickerPath.length - 1 ? "current" : ""} onClick={() => pickerBreadcrumb(index)}>{entry.name}</button></span>)}</div>
          <div className="documents-picker-current"><span>Destino atual</span><strong>{pickerPath.length ? pickerPath.map((entry) => entry.name).join(" / ") : pickerData?.root?.name || "Meu Drive"}</strong><button onClick={chooseCurrentFolder} disabled={pickerLoading || !pickerData}>Usar esta pasta</button></div>
          <div className="documents-picker-list">
            {pickerLoading ? <div className="documents-empty"><span className="documents-spinner" />Carregando pastas...</div> : pickerData?.folders.length ? pickerData.folders.map((folder) => <button className="documents-picker-folder" key={folder.id} onClick={() => openPickerFolder(folder)}><span>▰</span><strong>{folder.name}</strong><span>›</span></button>) : <div className="documents-empty">Não há subpastas neste local. Você pode selecionar a pasta atual.</div>}
          </div>
          {uploadError && <p className="documents-picker-error">{uploadError}</p>}
          <div className="documents-picker-footer"><button className="documents-refresh" onClick={() => setPickerOpen(false)}>Cancelar</button><button className="documents-add" onClick={chooseCurrentFolder} disabled={pickerLoading || !pickerData}>Confirmar esta pasta</button></div>
        </section>
      </div>}
    </div>
  );
}
