"use client";

import { useRef, useState } from "react";

type Message = { role: "assistant" | "user"; text: string };
type Attachment = { name: string; mimeType: string; text?: string; base64?: string };

export default function DocumentAssistant({ folderId, currentPath }: { folderId: string | null; currentPath: string }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Olá! Sou o Flamingo Assist 🦩\nPosso analisar a estrutura e o conteúdo dos documentos legíveis da pasta aberta, localizar informações e recomendar onde guardar arquivos. Você também pode anexar um documento para eu identificar sua finalidade pelo conteúdo." },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const suggestions = ["Resuma esta pasta", "Onde guardar uma nota fiscal de reembolso?", "Como posso organizar estes documentos?"];

  async function send(text = question) {
    const value = text.trim() || (attachment ? "Analise o conteúdo deste documento e recomende a pasta mais adequada para arquivá-lo." : "");
    if (!value || busy) return;
    setQuestion("");
    setError("");
    setBusy(true);
    try {
      let preparedAttachment: Attachment | undefined;
      if (attachment) {
        const mimeType = attachment.type;
        if (["text/plain", "text/csv"].includes(mimeType)) {
          if (attachment.size > 1024 * 1024) throw new Error("Para TXT e CSV, o limite é de 1 MB.");
          preparedAttachment = { name: attachment.name, mimeType, text: await attachment.text() };
        } else if (["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
          if (attachment.size > 3 * 1024 * 1024) throw new Error("Para PDF e imagens, o limite é de 3 MB.");
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Não foi possível ler o arquivo."));
            reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
            reader.readAsDataURL(attachment);
          });
          preparedAttachment = { name: attachment.name, mimeType, base64: dataUrl.split(",")[1] };
        } else {
          throw new Error("Formato não suportado. Anexe PDF, JPG, PNG, WebP, TXT ou CSV.");
        }
      }

      const userText = value + (attachment ? "\n[Arquivo anexado: " + attachment.name + "]" : "");
      const conversation = [...messages.slice(1).map((message) => ({ role: message.role, content: message.text })), { role: "user" as const, content: userText }];
      setMessages((old) => [...old, { role: "user", text: userText }]);

      const response = await fetch("/api/documentos/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId, currentPath, messages: conversation, attachment: preparedAttachment }),
        cache: "no-store",
        signal: AbortSignal.timeout(60000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível consultar o Flamingo Assist.");
      setMessages((old) => [...old, { role: "assistant", text: result.answer }]);
      setAttachment(null);
      if (fileInput.current) fileInput.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível consultar o Flamingo Assist.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flamingo-assistant">
      <button className="flamingo-assistant-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="flamingo-assistant-mark">🦩</span>
        <span className="flamingo-assistant-toggle-copy"><strong>Flamingo Assist</strong><small>Assistente de IA para compreender e organizar documentos</small></span>
        <span className="flamingo-assistant-toggle-action">{open ? "Fechar −" : "Conversar +"}</span>
      </button>
      {open && <div className="flamingo-assistant-body">
        <div className="flamingo-assistant-context"><span>Contexto da consulta</span><strong>{currentPath}</strong></div>
        <div className="flamingo-assistant-messages" aria-live="polite">
          {messages.map((message, index) => <div className={"flamingo-chat-message " + message.role} key={index}><span>{message.role === "assistant" ? "🦩 Flamingo Assist" : "Você"}</span><p>{message.text}</p></div>)}
          {busy && <div className="flamingo-chat-message assistant"><span>🦩 Flamingo Assist</span><p>Estou analisando sua pergunta e o documento...</p></div>}
        </div>
        {error && <p className="flamingo-assistant-note" role="alert">{error}</p>}
        <div className="flamingo-assistant-suggestions">{suggestions.map((item) => <button key={item} onClick={() => void send(item)} disabled={busy}>{item}</button>)}</div>
        <div className="flamingo-assistant-attachment">
          <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,application/pdf,image/jpeg,image/png,image/webp,text/plain,text/csv" onChange={(event) => setAttachment(event.target.files?.[0] || null)} disabled={busy} aria-label="Anexar documento para análise" />
          {attachment && <span>Arquivo selecionado: {attachment.name} <button type="button" onClick={() => { setAttachment(null); if (fileInput.current) fileInput.current.value = ""; }}>Remover</button></span>}
        </div>
        <form className="flamingo-assistant-form" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Pergunte ou anexe um documento..." aria-label="Pergunta para o Flamingo Assist" />
          <button type="submit" disabled={(!question.trim() && !attachment) || busy}>{busy ? "Aguarde..." : "Enviar"}</button>
        </form>
        <p className="flamingo-assistant-note">A IA analisa a estrutura da pasta aberta e pode ler um documento anexado à conversa (PDF, imagem, TXT ou CSV). Anexos são usados somente para análise e não são enviados ao Drive. A IA não move nem exclui documentos.</p>
      </div>}
    </section>
  );
}
