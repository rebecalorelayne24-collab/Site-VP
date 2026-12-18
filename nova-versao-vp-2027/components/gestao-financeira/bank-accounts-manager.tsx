"use client";

import { useEffect, useState } from "react";

type Account = { id: string; nome: string; banco: string; agencia: string | null; numero_conta: string | null; tipo_conta: string | null; saldo_inicial: number | string; data_saldo_inicial: string | null; ativa: boolean };
const money = (v: number | string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

export default function BankAccountsManager() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ nome: "", banco: "", agencia: "", numero_conta: "", tipo_conta: "Corrente", saldo_inicial: "0", data_saldo_inicial: "", codigo_banco: "" });
  async function load() {
    setLoading(true);
    try { const r = await fetch("/api/gestao-financeira/contas", { cache: "no-store" }); const b = await r.json(); if (!r.ok) throw new Error(b.error || "Falha ao carregar contas."); setAccounts(b.accounts || []); }
    catch (e) { setError(e instanceof Error ? e.message : "Erro ao carregar contas."); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(""); setMessage("");
    try { const r = await fetch("/api/gestao-financeira/contas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); const b = await r.json(); if (!r.ok) throw new Error(b.error || "Falha ao cadastrar."); setForm({ nome: "", banco: "", agencia: "", numero_conta: "", tipo_conta: "Corrente", saldo_inicial: "0", data_saldo_inicial: "", codigo_banco: "" }); setMessage("Conta bancária cadastrada."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erro ao salvar conta."); } finally { setSaving(false); }
  }
  async function toggle(account: Account) {
    setError(""); setMessage("");
    try { const r = await fetch("/api/gestao-financeira/contas", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: account.id, ativa: !account.ativa }) }); const b = await r.json(); if (!r.ok) throw new Error(b.error || "Falha ao atualizar."); setMessage(account.ativa ? "Conta inativada. O histórico foi preservado." : "Conta reativada."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Erro ao atualizar conta."); }
  }
  return <section className="finance-panel accounts-manager">
    <div className="finance-panel-heading"><div><span className="eyebrow">ESTRUTURA FINANCEIRA</span><h2>Contas bancárias</h2></div><span className="finance-count">{accounts.filter(a => a.ativa).length} ativas</span></div>
    <p className="finance-help">Cadastre cada conta utilizada pela empresa. O saldo inicial precisa corresponder à data informada; contas inativadas continuam disponíveis no histórico.</p>
    {error && <div className="finance-alert error">{error}</div>}{message && <div className="finance-alert success">{message}</div>}
    <form className="account-form" onSubmit={save}>
      <label>Nome de identificação<input required value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} placeholder="Ex.: Conta principal"/></label>
      <label>Banco<input required value={form.banco} onChange={e=>setForm({...form,banco:e.target.value})} placeholder="Ex.: Banco do Brasil"/></label>
      <label>Agência<input value={form.agencia} onChange={e=>setForm({...form,agencia:e.target.value})}/></label>
      <label>Número da conta<input value={form.numero_conta} onChange={e=>setForm({...form,numero_conta:e.target.value})}/></label>
      <label>Tipo de conta<select value={form.tipo_conta} onChange={e=>setForm({...form,tipo_conta:e.target.value})}><option>Corrente</option><option>Poupança</option><option>Pagamento</option><option>Carteira digital</option><option>Outro</option></select></label>
      <label>Código do banco<input value={form.codigo_banco} onChange={e=>setForm({...form,codigo_banco:e.target.value})}/></label>
      <label>Saldo inicial (R$)<input required type="number" step="0.01" value={form.saldo_inicial} onChange={e=>setForm({...form,saldo_inicial:e.target.value})}/></label>
      <label>Data do saldo inicial<input type="date" value={form.data_saldo_inicial} onChange={e=>setForm({...form,data_saldo_inicial:e.target.value})}/></label>
      <button className="finance-confirm-button" disabled={saving}>{saving ? "Salvando…" : "Cadastrar conta"}</button>
    </form>
    <div className="account-list"><h3>Contas cadastradas</h3>{loading ? <p className="finance-help">Carregando…</p> : accounts.length === 0 ? <p className="finance-help">Nenhuma conta cadastrada. Cadastre as contas para habilitar a importação dos extratos.</p> : accounts.map(a=><div className="account-row" key={a.id}><div><strong>{a.nome}</strong><span>{a.banco}{a.agencia ? " · Ag. "+a.agencia : ""}{a.numero_conta ? " · Conta "+a.numero_conta : ""}</span><small>Saldo inicial: {money(a.saldo_inicial)}{a.data_saldo_inicial ? " em "+new Date(a.data_saldo_inicial+"T12:00:00").toLocaleDateString("pt-BR") : ""}</small></div><span className={a.ativa ? "account-active" : "account-inactive"}>{a.ativa ? "Ativa" : "Inativa"}</span><button type="button" className="admin-refresh" onClick={()=>void toggle(a)}>{a.ativa ? "Inativar" : "Reativar"}</button></div>)}</div>
  </section>;
}
