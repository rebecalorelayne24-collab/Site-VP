"use client";

import { useMemo, useState } from "react";

type DriveFile = { id: string; name: string; mimeType: string; url: string; updatedAt?: string; size?: number };
type DriveFolder = { id: string; name: string; url: string; hasChildren?: boolean };
type DriveResponse = { root: { id: string; name: string } | null; folder?: { id: string; name: string; url: string } | null; folders: DriveFolder[]; files: DriveFile[]; totalItems: number; truncated: boolean; message: string | null };
type Message = { role: "assistant" | "user"; text: string };

function summarize(data: DriveResponse, path: string) {
  const folders = data.folders || [];
  const files = data.files || [];
  const lines = [
    "Resumo de " + path + ":",
    folders.length ? "• " + folders.length + " subpasta(s): " + folders.map((item) => item.name).slice(0, 12).join(", ") + (folders.length > 12 ? "…" : "") : "• Nenhuma subpasta listada.",
    files.length ? "• " + files.length + " arquivo(s): " + files.map((item) => item.name).slice(0, 15).join(", ") + (files.length > 15 ? "…" : "") : "• Nenhum arquivo listado diretamente nesta pasta.",
  ];
  if (data.truncated) lines.push("A listagem foi limitada; pode haver mais itens.");
  lines.push("Este resumo usa nomes e metadados do Drive, não o conteúdo interno dos documentos.");
  return lines.join("\n");
}

function answerQuestion(question: string, data: DriveResponse, path: string) {
  const q = question.toLocaleLowerCase("pt-BR");
  const folders = data.folders || [];
  const files = data.files || [];
  if (/resum|o que tem|conte[uú]do|descrev|organiza[cç][aã]o/.test(q)) return summarize(data, path);

  if (/onde|guardar|salvar|anexar|destino|pasta certa|colocar/.test(q)) {
    if (/reembols|nota fiscal|comprovante de pagamento/.test(q)) {
      return "Para documentos de reembolso, o destino definido é:\n2. Controle Financeiro → Controle 2027 → Reembolsos → subpasta do período/solicitação.\n\nAbra “2. Controle Financeiro” na lista de pastas e avance até “Controle 2027” e “Reembolsos”. Antes de enviar, confira se a subpasta corresponde à solicitação correta.";
    }
    const terms = q.split(/[^\\p{L}\\p{N}]+/u).filter((word) => word.length >= 4);
    const matches = folders.filter((folder) => terms.some((term) => folder.name.toLocaleLowerCase("pt-BR").includes(term)));
    if (matches.length) return "Encontrei estas pastas que podem corresponder ao assunto:\n" + matches.slice(0, 5).map((folder) => "• " + folder.name).join("\n") + "\n\nAbra a pasta mais adequada para eu conferir as subpastas. Não vou escolher um destino definitivo sem confirmar a estrutura.";
    return "Ainda não consigo identificar um destino com segurança a partir da pasta que está aberta. Estou analisando “" + path + "”. " + (folders.length ? "As pastas disponíveis aqui são: " + folders.map((folder) => folder.name).join(", ") + "." : "Esta pasta não possui subpastas listadas.") + "\n\nSe o documento pertencer a uma dessas áreas, abra a pasta correspondente e pergunte novamente.";
  }

  if (/procur|buscar|encontr|existe|tem algum|localiz/.test(q)) {
    const terms = q.split(/[^\\p{L}\\p{N}]+/u).filter((word) => word.length >= 3);
    const foundFiles = files.filter((file) => terms.some((term) => file.name.toLocaleLowerCase("pt-BR").includes(term)));
    const foundFolders = folders.filter((folder) => terms.some((term) => folder.name.toLocaleLowerCase("pt-BR").includes(term)));
    if (!foundFiles.length && !foundFolders.length) return "Não encontrei correspondências nos itens da pasta aberta (“" + path + "”). A busca ainda está limitada à pasta atual; navegue até a área desejada e tente novamente.";
    return "Encontrei na pasta atual:\n" + [...foundFolders.map((item) => "📁 " + item.name), ...foundFiles.map((item) => "📄 " + item.name)].slice(0, 15).join("\n");
  }

  return "Posso ajudar a resumir a pasta aberta, localizar nomes de arquivos e sugerir destinos para novos documentos.\n\nPara uma recomendação mais precisa, diga qual é o tipo de documento ou assunto (por exemplo: nota fiscal de reembolso, contrato ou relatório de evento).";
}

export default function DocumentAssistant({ data, currentPath }: { data: DriveResponse | null; currentPath: string }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Olá! Sou o Flamingo Assist 🦩\nPosso resumir a pasta que está aberta, ajudar a localizar arquivos e orientar onde guardar um documento. O que você precisa?" },
  ]);
  const [busy, setBusy] = useState(false);
  const suggestions = useMemo(() => ["Resuma esta pasta", "Onde guardar uma nota fiscal de reembolso?", "Quais arquivos estão nesta pasta?"], []);

  function send(text = question) {
    const value = text.trim();
    if (!value || busy) return;
    if (!data) {
      setMessages((old) => [...old, { role: "user", text: value }, { role: "assistant", text: "Aguarde o carregamento da pasta para eu consultar os itens do Drive." }]);
      setQuestion("");
      return;
    }
    setBusy(true);
    setMessages((old) => [...old, { role: "user", text: value }, { role: "assistant", text: answerQuestion(value, data, currentPath) }]);
    setQuestion("");
    setBusy(false);
  }

  return (
    <section className="flamingo-assistant">
      <button className="flamingo-assistant-toggle" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="flamingo-assistant-mark">🦩</span>
        <span className="flamingo-assistant-toggle-copy"><strong>Flamingo Assist</strong><small>Ajuda inteligente para encontrar e organizar documentos</small></span>
        <span className="flamingo-assistant-toggle-action">{open ? "Fechar −" : "Conversar +"}</span>
      </button>
      {open && <div className="flamingo-assistant-body">
        <div className="flamingo-assistant-context"><span>Consultando a pasta atual</span><strong>{currentPath}</strong></div>
        <div className="flamingo-assistant-messages" aria-live="polite">
          {messages.map((message, index) => <div className={"flamingo-chat-message " + message.role} key={index}><span>{message.role === "assistant" ? "🦩 Flamingo Assist" : "Você"}</span><p>{message.text}</p></div>)}
        </div>
        <div className="flamingo-assistant-suggestions">{suggestions.map((item) => <button key={item} onClick={() => send(item)} disabled={busy}>{item}</button>)}</div>
        <form className="flamingo-assistant-form" onSubmit={(event) => { event.preventDefault(); send(); }}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Pergunte sobre esta pasta ou um documento..." aria-label="Pergunta para o Flamingo Assist" />
          <button type="submit" disabled={!question.trim() || busy}>Enviar</button>
        </form>
        <p className="flamingo-assistant-note">As respostas usam a listagem atual do Google Drive. Confira o destino antes de enviar; o assistente não move nem exclui arquivos.</p>
      </div>}
    </section>
  );
}
