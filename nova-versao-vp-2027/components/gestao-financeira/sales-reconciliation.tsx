"use client";

import { useEffect, useMemo, useState } from "react";

type Sale = {
  id: string; created_at: string; categoria: string | null; descricao: string | null;
  forma_pagamento: string | null; membro: string | null; valor: number;
  cliente_nome: string | null; payload: unknown; valorVinculado: number; valorPendente: number;
};
type Movement = {
  id: string; conta_id: string; data_movimento: string; descricao_bancaria: string;
  finalidade: string | null; valor: number; valorVinculado: number; valorPendente: number;
};
type Data = { sales: Sale[]; movements: Movement[]; canReconcile: boolean };

const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
const date = (value: string) => value ? new Date(value + (value.length === 10 ? "T12:00:00" : "")).toLocaleDateString("pt-BR") : "—";

export default function SalesReconciliation() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [movementId, setMovementId] = useState("");
  const [saleId, setSaleId] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [requestKey, setRequestKey] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/gestao-financeira/vendas", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível carregar os dados.");
      setData(body);
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao carregar."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const movement = useMemo(() => data?.movements.find((item) => item.id === movementId), [data, movementId]);
  const sale = useMemo(() => data?.sales.find((item) => item.id === saleId), [data, saleId]);

  useEffect(() => {
    setRequestKey("");
    if (movement && sale) setAmount(Math.min(movement.valorPendente, sale.valorPendente).toFixed(2));
    else setAmount("");
  }, [movementId, saleId]);

  async function reconcile() {
    if (!movement || !sale || !amount) return;
    const idempotencyKey = requestKey || crypto.randomUUID();
    setRequestKey(idempotencyKey);
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/gestao-financeira/vendas", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movementId: movement.id, saleId: sale.id, amount: Number(amount), idempotencyKey }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível conciliar.");
      setMessage("Vínculo registrado. A receita bancária não foi lançada novamente.");
      setMovementId(""); setSaleId(""); setAmount(""); setRequestKey("");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao conciliar."); }
    finally { setSaving(false); }
  }

  return (
    <div className="finance-page">
      <div className="finance-header">
        <div><span className="eyebrow">GESTÃO FINANCEIRA · CONCILIAÇÃO</span><h1>Vendas do Totem</h1><p>Relacione os recebimentos do extrato às vendas já registradas, sem duplicar receitas.</p></div>
        <button className="finance-refresh" onClick={() => void load()} disabled={loading}>↻ Atualizar</button>
      </div>
      <div className="finance-note"><strong>Como funciona:</strong> selecione um recebimento bancário e uma venda correspondente. O sistema permite conciliação parcial e mantém o registro original do Totem.</div>
      {error && <div className="finance-alert error">{error}</div>}
      {message && <div className="finance-alert success">{message}</div>}
      {loading ? <div className="finance-empty">Carregando vendas e recebimentos…</div> : data && <>
        <div className="finance-summary">
          <div><span>Vendas consultadas</span><strong>{data.sales.length}</strong></div>
          <div><span>Recebimentos disponíveis</span><strong>{data.movements.filter(x => x.valorPendente > 0.009).length}</strong></div>
          <div><span>Vendas com saldo pendente</span><strong>{data.sales.filter(x => x.valorPendente > 0.009).length}</strong></div>
        </div>
        <div className="finance-match-grid">
          <section className="finance-panel">
            <div className="finance-panel-heading"><div><span className="eyebrow">EXTRATO BANCÁRIO</span><h2>Recebimentos confirmados</h2></div><span className="finance-count">{data.movements.length}</span></div>
            <p className="finance-help">Escolha a entrada bancária que deseja relacionar.</p>
            <div className="finance-select-list">
              {data.movements.filter(x => x.valorPendente > 0.009).map(item => <button key={item.id} className={"finance-select-card " + (movementId === item.id ? "selected" : "")} onClick={() => { setRequestKey(""); setMovementId(item.id); }}>
                <span className="finance-card-top"><strong>{money(item.valor)}</strong><small>{date(item.data_movimento)}</small></span>
                <span className="finance-card-description">{item.finalidade || item.descricao_bancaria || "Recebimento sem identificação"}</span>
                <span className="finance-card-bottom">Disponível para conciliar: <b>{money(item.valorPendente)}</b></span>
              </button>)}
              {!data.movements.some(x => x.valorPendente > 0.009) && <div className="finance-empty small">Nenhum recebimento confirmado com saldo disponível.</div>}
            </div>
          </section>
          <section className="finance-panel">
            <div className="finance-panel-heading"><div><span className="eyebrow">TOTEM DE VENDAS</span><h2>Vendas registradas</h2></div><span className="finance-count">{data.sales.length}</span></div>
            <p className="finance-help">As vendas são consultadas no Totem sem modificá-las.</p>
            <div className="finance-select-list">
              {data.sales.filter(x => x.valorPendente > 0.009).map(item => <button key={item.id} className={"finance-select-card " + (saleId === item.id ? "selected" : "")} onClick={() => { setRequestKey(""); setSaleId(item.id); }}>
                <span className="finance-card-top"><strong>{money(item.valor)}</strong><small>{date(item.created_at)}</small></span>
                <span className="finance-card-description">{item.descricao || "Venda sem descrição"}</span>
                <span className="finance-card-bottom">{item.categoria || "Categoria não informada"} · {item.forma_pagamento || "Pagamento não informado"}</span>
                <span className="finance-card-bottom">Saldo da venda: <b>{money(item.valorPendente)}</b></span>
              </button>)}
              {!data.sales.some(x => x.valorPendente > 0.009) && <div className="finance-empty small">Nenhuma venda recente com saldo pendente.</div>}
            </div>
          </section>
        </div>
        <section className="finance-panel finance-confirm-panel">
          <div className="finance-panel-heading"><div><span className="eyebrow">CONFIRMAÇÃO</span><h2>Registrar vínculo</h2></div></div>
          <div className="finance-confirm-grid">
            <div><label>Recebimento selecionado</label><strong>{movement ? money(movement.valorPendente) + " disponíveis" : "Selecione um recebimento"}</strong></div>
            <div><label>Venda selecionada</label><strong>{sale ? (sale.descricao || sale.id) : "Selecione uma venda"}</strong></div>
            <div><label htmlFor="finance-match-amount">Valor conciliado (R$)</label><input id="finance-match-amount" type="number" min="0.01" step="0.01" value={amount} onChange={e => { setAmount(e.target.value); setRequestKey(""); }} disabled={!movement || !sale || !data.canReconcile}/></div>
          </div>
          {!data.canReconcile && <p className="finance-help">Seu perfil permite visualizar, mas não confirmar conciliações.</p>}
          <div className="finance-confirm-footer"><span>O vínculo ficará registrado no histórico de auditoria.</span><button onClick={() => void reconcile()} disabled={!data.canReconcile || !movement || !sale || !Number(amount) || saving}>{saving ? "Registrando…" : "Confirmar conciliação"}</button></div>
        </section>
        <p className="finance-footnote">A lista consulta até 500 vendas mais recentes do Totem e até 300 movimentações bancárias confirmadas. Nenhuma venda é recriada como receita na Gestão Financeira.</p>
      </>}
    </div>
  );
}
