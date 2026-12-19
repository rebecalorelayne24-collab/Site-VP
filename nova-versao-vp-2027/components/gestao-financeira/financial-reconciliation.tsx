"use client";

import { useEffect, useState } from "react";

type Candidate = {
  id: string; data_movimento: string; descricao_bancaria: string | null; finalidade: string | null;
  tipo: "receita" | "despesa"; valor: number | string; differenceDays: number;
  sourceType?: "manual" | "venda" | "reembolso" | "venda_existente"; sourceId?: string; sourceLabel?: string;
};
type Suggestion = {
  line: { id: string; importacao_id: string; data_movimento: string; descricao_original: string; valor: number | string; tipo: "receita" | "despesa"; status: string };
  importacao: { id: string; nome_arquivo: string; conta_id: string; status: string } | null;
  candidates: Candidate[];
  linkedMovement?: { id: string; finalidade: string | null; descricao_bancaria: string | null; valor: number | string; tipo: string; data_movimento: string; status: string } | null;
};
type TotemSuggestion = { movement: { id: string; data_movimento: string; descricao_bancaria: string | null; finalidade: string | null; valor: number | string }; candidates: Candidate[] };
type ReconciledTotem = { link: { id: string; data_venda: string; descricao_venda: string | null; valor_venda: number | string; valor_conciliado: number | string; registro_origem_id: string }; movement: { id: string; data_movimento: string; finalidade: string | null; descricao_bancaria: string | null; valor: number | string; tipo: string } };
type Data = { suggestions: Suggestion[]; reconciled: Suggestion[]; reconciledTotem: ReconciledTotem[]; totemSuggestions: TotemSuggestion[]; pendingLines: number; canReconcile: boolean };
const money = (v: number | string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));
const date = (v: string) => {
  if (!v) return "—";
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v + "T12:00:00" : v;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

export default function FinancialReconciliation() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Record<string,string>>({});
  const [selectedTotem, setSelectedTotem] = useState<Record<string,string>>({});

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/gestao-financeira/conciliacao", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível carregar a conciliação.");
      setData(body);
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao carregar conciliação."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function link(item: Suggestion) {
    const candidateId = selected[item.line.id] || item.candidates[0]?.id;
    if (!candidateId) return;
    const candidate = item.candidates.find(x => x.id === candidateId);
    if (!candidate || !window.confirm("Confirmar o vínculo com " + (candidate.sourceLabel || "a movimentação manual") + "? O sistema registrará a origem e evitará contabilizar o mesmo valor duas vezes.")) return;
    setBusy(item.line.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/gestao-financeira/conciliacao", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId: item.line.id, movementId: candidate.sourceType === "manual" ? candidate.sourceId : undefined, sourceType: candidate.sourceType || "manual", sourceId: candidate.sourceId || candidate.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível vincular.");
      setMessage(body.message || "Conciliação registrada.");
      setSelected(previous => { const next = { ...previous }; delete next[item.line.id]; return next; });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao conciliar."); }
    finally { setBusy(""); }
  }

  async function linkExistingMovement(item: TotemSuggestion) {
    const chosen = selectedTotem[item.movement.id] || item.candidates[0]?.id || "";
    const candidate = item.candidates.find(x => x.id === chosen);
    if (!candidate?.sourceId) return;
    if (!window.confirm("Vincular esta movimentação já existente à venda selecionada do Totem? Nenhum novo lançamento financeiro será criado.")) return;
    setBusy(item.movement.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/gestao-financeira/conciliacao", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceType: "venda_existente", movementId: item.movement.id, sourceId: candidate.sourceId })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível vincular a venda.");
      setMessage(body.message || "Venda do Totem vinculada.");
      setSelectedTotem(previous => { const next = { ...previous }; delete next[item.movement.id]; return next; });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao vincular venda."); }
    finally { setBusy(""); }
  }

  const suggested = data?.suggestions.filter(item => item.candidates.length) || [];
  const unmatched = data?.suggestions.filter(item => !item.candidates.length) || [];
  const reconciled = data?.reconciled || [];
  const reconciledTotem = data?.reconciledTotem || [];

  return <section className="finance-panel reconciliation-panel">
    <div className="finance-panel-heading">
      <div><span className="eyebrow">CONFERÊNCIA E AUDITORIA</span><h2>Conciliação bancária</h2></div>
      <button type="button" className="admin-refresh" onClick={() => void load()} disabled={loading}>Atualizar</button>
    </div>
    <p className="finance-help">Confira os lançamentos dos extratos com movimentações manuais, vendas do Totem e reembolsos pagos. O sistema sugere correspondências por tipo, valor exato e diferença máxima de dois dias. Nenhum vínculo é feito automaticamente.</p>
    {error && <div className="finance-alert error">{error}</div>}
    {message && <div className="finance-alert success">{message}</div>}
    {loading ? <div className="finance-empty">Carregando conciliação bancária…</div> : <>
      <div className="finance-summary">
        <div><span>A conciliar</span><strong>{data?.pendingLines || 0}</strong></div>
        <div><span>Com correspondência</span><strong>{suggested.length}</strong></div>
        <div><span>Sem correspondência</span><strong>{unmatched.length}</strong></div>
        <div><span>Conciliados</span><strong>{reconciled.length}</strong></div>
      </div>

      <div className="finance-panel-heading"><div><span className="eyebrow">ETAPA 1</span><h3>Movimentações marcadas para o Totem</h3></div></div>
      {!data?.totemSuggestions?.length ? <div className="finance-empty">Nenhum recebimento foi marcado para conciliação com o Totem. Marque essa opção ao editar uma movimentação de entrada e salve.</div> : data.totemSuggestions.map(item => {
        const chosen = selectedTotem[item.movement.id] || item.candidates[0]?.id || "";
        const candidate = item.candidates.find(x => x.id === chosen);
        return <div className="reconciliation-match" key={"totem-" + item.movement.id}>
          <div className="reconciliation-side">
            <span className="eyebrow">MOVIMENTAÇÃO FINANCEIRA EXISTENTE</span>
            <strong>{item.movement.finalidade || item.movement.descricao_bancaria || "Recebimento"}</strong>
            <span>{date(item.movement.data_movimento)} · Entrada · {money(item.movement.valor)}</span>
          </div>
          <div className="reconciliation-arrow">↔</div>
          <div className="reconciliation-side">
            <span className="eyebrow">VENDA CORRESPONDENTE NO TOTEM</span>
            {candidate ? <>
              <select aria-label="Escolher venda correspondente no Totem" value={chosen} onChange={e => setSelectedTotem(previous => ({ ...previous, [item.movement.id]: e.target.value }))}>
                {item.candidates.map(x => <option key={x.id} value={x.id}>{date(x.data_movimento)} · {x.finalidade || x.descricao_bancaria || "Venda"} · {money(x.valor)}{x.differenceDays ? " · " + x.differenceDays + " dia(s)" : " · mesma data"}</option>)}
              </select>
              <span>{candidate.differenceDays === 0 ? "Datas iguais" : "Diferença de " + candidate.differenceDays + " dia(s)"} · valor confere</span>
            </> : <span>Nenhuma venda com o mesmo valor e data próxima foi encontrada.</span>}
          </div>
          <div className="reconciliation-action">
            <button type="button" className="finance-confirm-button" disabled={!data?.canReconcile || !candidate || busy === item.movement.id} onClick={() => void linkExistingMovement(item)}>
              {busy === item.movement.id ? "Vinculando…" : "Vincular venda"}
            </button>
          </div>
        </div>;
      })}

      <div className="finance-panel-heading"><div><span className="eyebrow">ETAPA 1</span><h3>A conciliar · possíveis correspondências</h3></div></div>
      {!data?.suggestions.length ? <div className="finance-empty">Não há lançamentos pendentes. Quando um extrato for lido e associado a uma conta, as linhas aparecerão aqui.</div> : <>
        {suggested.map(item => {
          const chosen = selected[item.line.id] || item.candidates[0]?.id || "";
          const candidate = item.candidates.find(x => x.id === chosen);
          return <div className="reconciliation-match" key={item.line.id}>
            <div className="reconciliation-side">
              <span className="eyebrow">LINHA DO EXTRATO · {item.importacao?.nome_arquivo || "Arquivo"}</span>
              <strong>{item.line.descricao_original}</strong>
              <span>{date(item.line.data_movimento)} · {item.line.tipo === "receita" ? "Entrada" : "Saída"} · {money(item.line.valor)}</span>
            </div>
            <div className="reconciliation-arrow">↔</div>
            <div className="reconciliation-side">
              <span className="eyebrow">{candidate?.sourceLabel || "CORRESPONDÊNCIA SUGERIDA"}</span>
              <select aria-label="Escolher movimentação correspondente" value={chosen} onChange={e => setSelected(previous => ({ ...previous, [item.line.id]: e.target.value }))}>
                {item.candidates.map(c => <option key={c.id} value={c.id}>{date(c.data_movimento)} · {c.finalidade || c.descricao_bancaria || "Sem descrição"} · {money(c.valor)}{c.differenceDays ? " · " + c.differenceDays + " dia(s) de diferença" : " · mesma data"}</option>)}
              </select>
              {candidate && <span>{candidate.differenceDays === 0 ? "Datas iguais" : "Diferença de " + candidate.differenceDays + " dia(s)"} · tipo e valor conferem</span>}
            </div>
            <div className="reconciliation-action">
              <button type="button" className="finance-confirm-button" disabled={!data?.canReconcile || busy === item.line.id} onClick={() => void link(item)}>
                {busy === item.line.id ? "Vinculando…" : "Confirmar vínculo"}
              </button>
            </div>
          </div>;
        })}
        {!!unmatched.length && <div className="statement-warning"><strong>{unmatched.length} linha(s) ainda sem correspondência.</strong><p>Confira se a movimentação já foi cadastrada manualmente. Se não existir, ela será lançada normalmente quando o extrato for confirmado. Não é necessário criar um lançamento manual só para preencher esta etapa.</p></div>}
      </>}

      <div className="finance-panel-heading"><div><span className="eyebrow">ETAPA 2</span><h3>Conciliações concluídas</h3></div></div>
      {!reconciled.length && !reconciledTotem.length ? <div className="finance-empty">As linhas conciliadas e os vínculos com vendas do Totem aparecerão aqui depois da confirmação.</div> : <div className="statement-table-wrap"><table className="statement-table"><thead><tr><th>Data</th><th>Origem</th><th>Movimentação vinculada</th><th>Tipo</th><th>Valor</th><th>Status</th></tr></thead><tbody>
        {reconciled.map(item => <tr key={item.line.id}>
          <td>{date(item.line.data_movimento)}</td>
          <td><strong>{item.line.descricao_original}</strong><small className="movement-description">{item.importacao?.nome_arquivo || "Extrato bancário"}</small></td>
          <td>{item.linkedMovement?.finalidade || item.linkedMovement?.descricao_bancaria || "Movimentação vinculada"}</td>
          <td>{item.line.tipo === "receita" ? "Entrada" : "Saída"}</td>
          <td>{money(item.line.valor)}</td>
          <td><span className="account-active">Conciliado</span></td>
        </tr>)}
        {reconciledTotem.map(item => <tr key={"totem-link-" + item.link.id}>
          <td>{date(item.link.data_venda || item.movement.data_movimento)}</td>
          <td><strong>Venda do Totem</strong><small className="movement-description">{item.link.descricao_venda || "Venda vinculada manualmente"}</small></td>
          <td>{item.movement.finalidade || item.movement.descricao_bancaria || "Recebimento existente"}</td>
          <td>Entrada</td>
          <td>{money(item.link.valor_conciliado)}</td>
          <td><span className="account-active">Conciliado com Totem</span></td>
        </tr>)}
      </tbody></table></div>}
      {!data?.canReconcile && <p className="statement-warning">Seu perfil pode consultar as sugestões, mas não tem permissão para confirmar vínculos.</p>}
    </>}
    <p className="finance-footnote">Cada vínculo registra usuário, data e dados de origem no histórico financeiro. O lançamento original é preservado e não é duplicado.</p>
  </section>;
}
