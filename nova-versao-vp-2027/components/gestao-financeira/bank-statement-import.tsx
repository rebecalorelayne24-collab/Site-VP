"use client";

import { useEffect, useState } from "react";

type Account = { id: string; nome: string; banco: string; agencia: string | null; numero_conta: string | null };
type Category = { id: string; nome: string; tipo: string };
type Profile = { user_id: string; nome_exibicao: string | null; cargo: string };
type PreviewLine = { id: string; date: string; time?: string | null; paymentMethod?: string | null; description: string; amount: number; type: "receita" | "despesa"; balance?: number | null; confidence?: number; hash: string; possibleDuplicate: boolean; finalidade?: string | null; categoria_id?: string | null; projeto_atividade?: string | null; observacoes_conferencia?: string | null; responsavel_user_id?: string | null };
type Preview = { importacao: { id: string; nome_arquivo: string; periodo_inicio: string; periodo_fim: string; status?: string }; linhas: PreviewLine[]; saldosDiarios: { date: string; balance: number }[]; count: number; fileArchived: boolean; notice: string; leitor?: string; bancoIdentificado?: string | null; agenciaIdentificada?: string | null; contaIdentificada?: string | null; saldoInicial?: number | null; saldoFinal?: number | null; saldoDisponivel?: number | null; confiancaDocumento?: number | null; alertasConferencia?: string[]; conciliacao?: { expectedClosing: number | null; statedClosing: number | null; difference: number | null; consistent: boolean | null } };

const money = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);
const date = (v: string) => v ? new Date(v + "T12:00:00").toLocaleDateString("pt-BR") : "—";

export default function BankStatementImport() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [humanReviewConfirmed, setHumanReviewConfirmed] = useState(false);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ date: string; description: string; amount: string; type: "receita" | "despesa"; finalidade: string; categoriaNome: string; projetoAtividade: string; observacoes: string; responsavelUserId: string } | null>(null);
  const [savingLineId, setSavingLineId] = useState<string | null>(null);

  async function loadAccounts(importacaoId?: string) {
    const endpoint = "/api/gestao-financeira/extratos" + (importacaoId ? "?importacaoId=" + encodeURIComponent(importacaoId) : "");
    const response = await fetch(endpoint, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Não foi possível carregar as contas.");
    setAccounts(body.accounts || []);
    setCategories(body.categories || []);
    setProfiles(body.profiles || []);
    setCurrentUserId(body.currentUserId || "");
    if (body.pendingImport) {
      setPreview(body.pendingImport);
      setHumanReviewConfirmed(false);
      if (body.pendingImport.importacao?.conta_id) setAccountId(body.pendingImport.importacao.conta_id);
      else if (!accountId && body.accounts?.length) setAccountId(body.accounts[0].id);
    } else if (!accountId && body.accounts?.length) {
      setAccountId(body.accounts[0].id);
    }
  }

  useEffect(() => { loadAccounts().catch(e => setError(e instanceof Error ? e.message : "Erro ao carregar contas.")); }, []);

  async function readStatement(reprocess = false) {
    if (!file) { setError("Selecione novamente o mesmo arquivo para fazer uma nova leitura."); return; }
    setLoading(true); setError(""); setMessage(""); setHumanReviewConfirmed(false);
    try {
      const form = new FormData();
      form.append("file", file);
      if (accountId) form.append("accountId", accountId);
      if (reprocess) form.append("reprocess", "true");
      const response = await fetch("/api/gestao-financeira/extratos", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409 && body.duplicateImportId) {
          try {
            await loadAccounts(body.duplicateImportId);
            setMessage("Importação anterior recuperada. Você pode conferir os dados ou usar ‘Ler novamente o mesmo arquivo’.");
          } catch (reloadError) {
            console.error("[financeiro] Não foi possível recuperar a importação pendente:", reloadError);
          }
        }
        throw new Error(body.error || "Não foi possível ler o extrato.");
      }
      setPreview(body);
      setMessage(body.notice || "Arquivo lido. Confira os dados.");
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao ler o arquivo."); }
    finally { setLoading(false); }
  }


  function startEdit(line: PreviewLine) {
    setEditingLineId(line.id);
    setEditDraft({
      date: line.date, description: line.description, amount: String(line.amount), type: line.type,
      finalidade: line.finalidade || "", categoriaNome: categories.find(c => c.id === line.categoria_id)?.nome || "", projetoAtividade: line.projeto_atividade || "",
      observacoes: line.observacoes_conferencia || "", responsavelUserId: line.responsavel_user_id || currentUserId,
    });
  }

  async function saveLine(line: PreviewLine) {
    if (!preview?.importacao?.id || !editDraft) {
      setError("Não foi possível iniciar o salvamento: a linha ou a importação não está identificada. Atualize a página e tente novamente.");
      return;
    }
    setSavingLineId(line.id); setError(""); setMessage("Enviando classificação para gravação…");
    try {
      const response = await fetch("/api/gestao-financeira/extratos", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importacaoId: preview.importacao.id, linhaId: line.id, date: editDraft.date, description: editDraft.description, type: editDraft.type, amount: Number(editDraft.amount.replace(",", ".")), finalidade: editDraft.finalidade, categoriaNome: editDraft.categoriaNome, projetoAtividade: editDraft.projetoAtividade, observacoes: editDraft.observacoes, responsavelUserId: editDraft.responsavelUserId }),
      });
      const responseText = await response.text();
      let body: any = {};
      try { body = responseText ? JSON.parse(responseText) : {}; }
      catch { throw new Error("O servidor respondeu em formato inesperado (HTTP " + response.status + "). Atualize a página e tente novamente."); }
      if (!response.ok) throw new Error((body.error || "Não foi possível salvar a correção.") + " (HTTP " + response.status + ").");
      if (!body.ok || !body.linha?.id) throw new Error("O servidor não confirmou a gravação da classificação. Atualize a página antes de tentar novamente.");
      const amount = Math.round(Number(editDraft.amount.replace(",", ".")) * 100) / 100;
      const savedCategoryId = body.linha?.categoria_id || categories.find(c => c.nome.toLowerCase() === editDraft.categoriaNome.trim().toLowerCase() && (c.tipo === editDraft.type || c.tipo === "ambos"))?.id || null;
      if (savedCategoryId && editDraft.categoriaNome.trim()) {
        setCategories(previous => previous.some(c => c.id === savedCategoryId) ? previous : [...previous, { id: savedCategoryId, nome: editDraft.categoriaNome.trim(), tipo: editDraft.type }]);
      }
      const linhas = preview.linhas.map(item => item.id === line.id ? { ...item, date: editDraft.date, description: editDraft.description.trim(), amount, type: editDraft.type, finalidade: editDraft.finalidade.trim() || null, categoria_id: savedCategoryId, projeto_atividade: editDraft.projetoAtividade.trim() || null, observacoes_conferencia: editDraft.observacoes.trim() || null, responsavel_user_id: editDraft.responsavelUserId || null } : item);
      const credits = linhas.filter(item => item.type === "receita").reduce((sum, item) => sum + item.amount, 0);
      const debits = linhas.filter(item => item.type === "despesa").reduce((sum, item) => sum + item.amount, 0);
      const expectedClosing = preview.saldoInicial == null ? null : Math.round((preview.saldoInicial + credits - debits) * 100) / 100;
      const statedClosing = preview.saldoFinal ?? (preview.saldosDiarios.length ? preview.saldosDiarios[preview.saldosDiarios.length - 1].balance : null);
      const difference = expectedClosing == null || statedClosing == null ? null : Math.round((expectedClosing - statedClosing) * 100) / 100;
      setPreview({ ...preview, linhas, conciliacao: { expectedClosing, statedClosing, difference, consistent: difference == null ? null : Math.abs(difference) <= 0.02 } });
      setHumanReviewConfirmed(false); setEditingLineId(null); setEditDraft(null);
      setMessage("Correção salva. Confira novamente a conciliação e revise o extrato antes de confirmar.");
    } catch (e) {
      const detail = e instanceof Error ? e.message : "Erro desconhecido ao salvar a classificação.";
      console.error("[financeiro] Falha no salvamento da classificação:", detail);
      setMessage("");
      setError("Não foi possível salvar esta classificação. " + detail);
    }
    finally { setSavingLineId(null); }
  }

  async function confirmImport() {
    if (!preview?.importacao?.id) return;
    if (!accountId) { setError("Selecione a conta bancária antes de confirmar."); return; }
    if (!preview.fileArchived) { setError("O arquivo original precisa estar arquivado no Drive antes da confirmação."); return; }
    const approved = window.confirm("Confirma o lançamento de " + preview.count + " movimentações na Gestão Financeira? Essa ação registrará os lançamentos no financeiro.");
    if (!approved) return;
    setConfirming(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/gestao-financeira/extratos/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importacaoId: preview.importacao.id, accountId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível confirmar o extrato.");
      setPreview({ ...preview, importacao: { ...preview.importacao, status: "confirmada" } });
      setMessage(body.message || "Extrato confirmado com sucesso.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao confirmar o extrato.");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <section className="finance-panel statement-import">
      <div className="finance-panel-heading">
        <div><span className="eyebrow">IMPORTAÇÃO INTELIGENTE</span><h2>Extratos bancários</h2></div>
      </div>
      <p className="finance-help">Envie PDF, CSV ou OFX. Os dados serão lidos e apresentados para conferência antes de qualquer lançamento financeiro.</p>
      {error && <div className="finance-alert error">{error}</div>}
      {message && <div className="finance-alert success">{message}</div>}
      <div className="statement-upload-grid">
        <label className="statement-field">Conta bancária
          <select value={accountId} onChange={e => setAccountId(e.target.value)}>
            <option value="">Identificar conta depois</option>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.nome} · {account.banco}</option>)}
          </select>
        </label>
        <label className="statement-field">Arquivo do extrato
          <input type="file" accept=".pdf,.csv,.ofx,application/pdf,text/csv,application/x-ofx" onChange={e => { setFile(e.target.files?.[0] || null); setPreview(null); }} />
        </label>
        <button className="finance-confirm-button" onClick={() => void readStatement(false)} disabled={loading || !file}>{loading ? "Lendo arquivo…" : "Ler extrato"}</button>
        {preview && preview.importacao.status !== "confirmada" && <button type="button" className="finance-secondary-button" onClick={() => void readStatement(true)} disabled={loading || !file} title="Refaz a leitura do mesmo PDF e preserva a classificação já preenchida">{loading ? "Refazendo leitura…" : "Ler novamente o mesmo arquivo"}</button>}
      </div>
      {loading && preview && <p className="statement-warning" role="status" aria-live="polite">Relendo o arquivo. Os lançamentos que já estão na conferência permanecem preservados até a nova leitura ser validada por completo.</p>}
      {!accounts.length && <div className="statement-account-notice"><span aria-hidden="true">ⓘ</span><div><strong>Nenhuma conta bancária cadastrada ainda</strong><p>Você já pode enviar e ler o extrato. Depois, cadastre a conta em <a href="#contas">Contas bancárias</a> e selecione-a nesta conferência para liberar a confirmação. Nenhuma movimentação será lançada antes dessa etapa.</p></div></div>}
      {preview && <>
        <div className="statement-warning" role="note"><strong>Conferência humana obrigatória</strong><p>A leitura foi realizada por inteligência artificial e deve ser tratada como uma prévia. A assessora responsável precisa conferir o banco, a conta, o período, os saldos, todas as datas, descrições e valores, além de verificar possíveis movimentações ausentes ou duplicadas. A IA pode interpretar algum dado incorretamente. Só confirme depois de comparar as informações com o extrato original.</p></div>
        <div className="statement-preview-heading">
          <div><strong>{preview.importacao.nome_arquivo}</strong><span>{preview.count} movimentações · {date(preview.importacao.periodo_inicio)} a {date(preview.importacao.periodo_fim)}</span></div>
          <span className="finance-count">Em conferência</span>
        </div>
        {!preview.fileArchived && <p className="statement-warning">A leitura foi registrada para conferência, mas o arquivo original ainda não foi arquivado no Drive. Não confirme a importação até concluirmos essa etapa de armazenamento.</p>}
        {(preview.bancoIdentificado || preview.contaIdentificada || preview.saldoInicial != null || preview.saldoFinal != null || preview.saldoDisponivel != null) && <div className="statement-preview-heading"><div><strong>{preview.bancoIdentificado || "Banco não identificado"}</strong><span>{preview.agenciaIdentificada ? "Agência " + preview.agenciaIdentificada + " · " : ""}{preview.contaIdentificada ? "Conta " + preview.contaIdentificada : "Conta não identificada"}</span><span>{preview.saldoInicial != null ? "Saldo inicial " + money(preview.saldoInicial) + " · " : ""}{preview.saldoFinal != null ? "Saldo final " + money(preview.saldoFinal) + " · " : ""}{preview.saldoDisponivel != null ? "Saldo disponível " + money(preview.saldoDisponivel) : ""}</span></div></div>}
        {!!preview.alertasConferencia?.length && <div className="statement-warning"><strong>Atenção: a leitura encontrou pontos que precisam de conferência.</strong><ul>{preview.alertasConferencia.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
        {preview.conciliacao?.consistent === true && <div className="finance-alert success">Conferência matemática concluída: o saldo inicial, as entradas e as saídas correspondem ao saldo final informado.</div>}
        {preview.conciliacao?.consistent === false && <div className="statement-warning"><strong>O saldo não fechou.</strong> A confirmação ficará bloqueada até que os dados do extrato sejam revisados.</div>}

        {!!preview.saldosDiarios?.length && <div className="statement-daily-balances">
          <div className="statement-preview-heading"><div><strong>Saldos de fechamento diário</strong><span>{preview.saldosDiarios.length} registros identificados no extrato</span></div></div>
          <div className="statement-table-wrap"><table className="statement-table"><thead><tr><th>Data</th><th>Saldo ao final do dia</th></tr></thead><tbody>{preview.saldosDiarios.map(item => <tr key={item.date}><td>{date(item.date)}</td><td>{money(item.balance)}</td></tr>)}</tbody></table></div>
        </div>}
        <div className="statement-table-wrap">
          <table className="statement-table">
            <thead><tr><th>Data</th><th>Descrição original</th><th>Tipo</th><th>Valor</th><th>Saldo após</th><th>Confiança IA</th><th>Finalidade / classificação</th><th>Revisão</th></tr></thead>
            <tbody>{preview.linhas.map((line, index) => <tr key={line.id || line.hash + index}>
              {editingLineId === line.id && editDraft ? <>
                <td><input aria-label="Data da movimentação" type="date" value={editDraft.date} onChange={e => setEditDraft({ ...editDraft, date: e.target.value })} /></td>
                <td><input aria-label="Descrição da movimentação" value={editDraft.description} onChange={e => setEditDraft({ ...editDraft, description: e.target.value })} /></td>
                <td><select aria-label="Tipo da movimentação" value={editDraft.type} onChange={e => setEditDraft({ ...editDraft, type: e.target.value as "receita" | "despesa" })}><option value="receita">Entrada</option><option value="despesa">Saída</option></select></td>
                <td><input aria-label="Valor da movimentação" type="number" min="0.01" step="0.01" value={editDraft.amount} onChange={e => setEditDraft({ ...editDraft, amount: e.target.value })} /></td>
                <td>{line.balance == null ? "—" : money(line.balance)}</td>
                <td>{line.confidence == null ? "Não disponível" : Math.round(line.confidence * 100) + "%"}</td>
                <td className="statement-classification-fields">
                  <label>Finalidade<input aria-label="Finalidade real da movimentação" value={editDraft.finalidade} onChange={e => setEditDraft({ ...editDraft, finalidade: e.target.value })} placeholder="Ex.: compra de materiais para evento" /></label>
                  <label>Categoria financeira<input aria-label="Categoria financeira" list={"categorias-" + line.id} value={editDraft.categoriaNome} onChange={e => setEditDraft({ ...editDraft, categoriaNome: e.target.value })} placeholder="Digite ou selecione uma categoria" /><datalist id={"categorias-" + line.id}>{categories.filter(c => c.tipo === "ambos" || c.tipo === editDraft.type).map(c => <option key={c.id} value={c.nome} />)}</datalist></label>
                  <label>Projeto / atividade<input aria-label="Projeto ou atividade" value={editDraft.projetoAtividade} onChange={e => setEditDraft({ ...editDraft, projetoAtividade: e.target.value })} placeholder="Ex.: Integração de membros" /></label>
                  <label>Responsável<select aria-label="Assessora responsável" value={editDraft.responsavelUserId} onChange={e => setEditDraft({ ...editDraft, responsavelUserId: e.target.value })}><option value="">Selecionar responsável</option>{profiles.map(p => <option key={p.user_id} value={p.user_id}>{p.nome_exibicao || p.cargo}</option>)}</select></label>
                  <label>Observações<textarea aria-label="Observações da conferência" value={editDraft.observacoes} onChange={e => setEditDraft({ ...editDraft, observacoes: e.target.value })} rows={2} /></label>
                  <button type="button" onClick={() => void saveLine(line)} disabled={savingLineId === line.id}>{savingLineId === line.id ? "Salvando…" : "Salvar classificação"}</button>
                  {savingLineId === line.id && <span role="status" aria-live="polite">Aguarde: gravando no banco de dados…</span>}
                  <button type="button" onClick={() => { setEditingLineId(null); setEditDraft(null); }}>Cancelar</button>
                </td>
                <td><span>Edite os dados e salve a classificação</span></td>
              </> : <>
                <td>{date(line.date)}</td><td>{line.description}</td><td>{line.type === "receita" ? "Entrada" : "Saída"}</td>
                <td className={line.type === "receita" ? "statement-credit" : "statement-debit"}>{money(line.amount)}</td><td>{line.balance == null ? "—" : money(line.balance)}</td>
                <td>{line.confidence == null ? "Não disponível" : Math.round(line.confidence * 100) + "%"}</td>
                <td className="statement-classification-summary">
                  <div><small>Finalidade</small><strong>{line.finalidade || "Aguardando identificação"}</strong></div>
                  <div><small>Categoria</small><span>{categories.find(c => c.id === line.categoria_id)?.nome || "Sem categoria"}</span></div>
                  <div><small>Projeto / atividade</small><span>{line.projeto_atividade || "Sem projeto/atividade"}</span></div>
                  <div><small>Responsável</small><span>{profiles.find(p => p.user_id === line.responsavel_user_id)?.nome_exibicao || "Responsável não definido"}</span></div>
                </td>
                <td><button type="button" onClick={() => startEdit(line)} disabled={preview.importacao.status === "confirmada" || !line.id}>Editar</button></td>
              </>}
            </tr>)}</tbody>
          </table>
        </div>
        <div className="statement-confirmation">
          {preview.importacao.status === "confirmada" ? (
            <div className="finance-alert success">Este extrato já foi confirmado e suas movimentações foram lançadas.</div>
          ) : (
            <>
              <p className="finance-help">Revise as movimentações acima. Ao confirmar, elas serão registradas na conta selecionada e passarão a compor os saldos e relatórios financeiros.</p>
              <label className="statement-human-review"><input type="checkbox" checked={humanReviewConfirmed} onChange={e => setHumanReviewConfirmed(e.target.checked)} /> Declaro que conferi as informações deste extrato com o arquivo original e verifiquei datas, descrições, valores, saldos e possíveis duplicidades.</label>
              <button
                type="button"
                className="finance-confirm-button"
                onClick={() => void confirmImport()}
                disabled={confirming || !preview.fileArchived || !accountId || !humanReviewConfirmed || preview.conciliacao?.consistent === false}
              >
                {confirming ? "Confirmando…" : "Confirmar extrato e lançar movimentações"}
              </button>
              {!accountId && <p className="statement-warning">Selecione uma conta bancária para habilitar a confirmação.</p>}
              {!humanReviewConfirmed && <p className="statement-warning">Marque a confirmação de revisão humana para habilitar o lançamento.</p>}
            </>
          )}
        </div>
      </>}
    </section>
  );
}
