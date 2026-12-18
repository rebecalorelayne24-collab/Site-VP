"use client";

import { useEffect, useState } from "react";

type Candidate = {
  id: string; data_movimento: string; descricao_bancaria: string | null; finalidade: string | null;
  tipo: "receita" | "despesa"; valor: number | string; differenceDays: number;
};
type Suggestion = {
  line: { id: string; importacao_id: string; data_movimento: string; descricao_original: string; valor: number | string; tipo: "receita" | "despesa" };
  importacao: { id: string; nome_arquivo: string; conta_id: string; status: string } | null;
  candidates: Candidate[];
};
type Data = { suggestions: Suggestion[]; pendingLines: number; canReconcile: boolean };
const money = (v: number | string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));
const date = (v: string) => v ? new Date(v + "T12:00:00").toLocaleDateString("pt-BR") : "—";

export default function FinancialReconciliation() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Record<string,string>>({});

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
    const movementId = selected[item.line.id] || item.candidates[0]?.id;
    if (!movementId) return;
    const candidate = item.candidates.find(x => x.id === movementId);
    if (!candidate || !window.confirm("Vincular esta movimentação manual à linha do extrato? O lançamento manual será preservado e o extrato não criará um segundo lançamento.")) return;
    setBusy(item.line.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/gestao-financeira/conciliacao", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineId: item.line.id, movementId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível vincular.");
      setMessage(body.message || "Conciliação registrada.");
      setSelected(previous => { const next = { ...previous }; delete next[item.line.id]; return next; });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao conciliar."); }
    finally { setBusy(""); }
  }

  const suggested = data?.suggestions.filter(item => item.candidates.length) || [];
  const unmatched = data?.suggestions.filter(item => !item.candidates.length) || [];

  return <section className="finance-panel reconciliation-panel">
    <div className="finance-panel-heading">
      <div><span className="eyebrow">CONFERÊNCIA E AUDITORIA</span><h2>Conciliação financeira</h2></div>
      <button type="button" className="admin-refresh" onClick={() => void load()} disabled={loading}>Atualizar</button>
    </div>
    <p className="finance-help">Compare linhas de extratos em conferência com movimentações manuais já cadastradas. As sugestões exigem mesma conta, tipo e valor, com diferença máxima de dois dias. Nada é vinculado automaticamente.</p>
    {error && <div className="finance-alert error">{error}</div>}
    {message && <div className="finance-alert success">{message}</div>}
    {loading ? <div className="finance-empty">Buscando possíveis correspondências…</div> : !data?.suggestions.length ? (
      <div className="finance-empty">Não há linhas de extratos em conferência associadas a uma conta bancária para conciliar.</div>
    ) : <>
      <div className="finance-summary">
        <div><span>Linhas pendentes</span><strong>{data.pendingLines}</strong></div>
        <div><span>Com sugestão</span><strong>{suggested.length}</strong></div>
        <div><span>Sem correspondência</span><strong>{unmatched.length}</strong></div>
      </div>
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
            <span className="eyebrow">MOVIMENTAÇÃO MANUAL SUGERIDA</span>
            <select aria-label="Escolher movimentação correspondente" value={chosen} onChange={e => setSelected(previous => ({ ...previous, [item.line.id]: e.target.value }))}>
              {item.candidates.map(c => <option key={c.id} value={c.id}>{date(c.data_movimento)} · {c.finalidade || c.descricao_bancaria || "Sem descrição"} · {money(c.valor)}{c.differenceDays ? " · " + c.differenceDays + " dia(s) de diferença" : " · mesma data"}</option>)}
            </select>
            {candidate && <span>{candidate.differenceDays === 0 ? "Datas iguais" : "Diferença de " + candidate.differenceDays + " dia(s)"} · conta, tipo e valor conferem</span>}
          </div>
          <div className="reconciliation-action">
            <button type="button" className="finance-confirm-button" disabled={!data.canReconcile || busy === item.line.id} onClick={() => void link(item)}>
              {busy === item.line.id ? "Vinculando…" : "Confirmar vínculo"}
            </button>
          </div>
        </div>;
      })}
      {!!unmatched.length && <div className="statement-warning"><strong>{unmatched.length} linha(s) sem sugestão automática.</strong><p>Elas permanecem pendentes e não serão alteradas. Verifique se a movimentação manual ainda não foi cadastrada, se a conta está correta ou se a data/valor diferem do extrato.</p></div>}
      {!data.canReconcile && <p className="statement-warning">Seu perfil pode consultar as sugestões, mas não tem permissão para confirmar vínculos.</p>}
    </>}
    <p className="finance-footnote">Cada vínculo registra usuário, data e dados de origem no histórico financeiro. A movimentação original não é apagada nem duplicada.</p>
  </section>;
}
