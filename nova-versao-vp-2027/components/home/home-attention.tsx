"use client";

import { useEffect, useState } from "react";

type Reimbursement = { id: string; codigo: number; membro_nome: string; status: string; data_cadastro: string };
type AgendaEvent = { id: string; titulo: string; inicio: string; status?: string; categoria?: string };

export default function HomeAttention({ canViewReimbursements, canViewAgenda }: { canViewReimbursements: boolean; canViewAgenda: boolean }) {
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    const month = new Date().toISOString().slice(0, 7);
    const requests: Promise<void>[] = [];
    if (canViewReimbursements) requests.push(fetch("/api/reembolsos?month=" + month, { cache: "no-store" }).then(async r => { if (!r.ok) return; const d = await r.json(); if (active) setReimbursements(d.rows || []); }).catch(() => undefined));
    if (canViewAgenda) requests.push(fetch("/api/agenda", { cache: "no-store" }).then(async r => { if (!r.ok) return; const d = await r.json(); if (active) setEvents(d.events || []); }).catch(() => undefined));
    void Promise.all(requests).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [canViewReimbursements, canViewAgenda]);
  const pending = reimbursements.filter(r => ["pendente_complemento", "completo", "em_analise", "aprovado"].includes(r.status));
  const now = new Date(); const weekEnd = new Date(now); weekEnd.setDate(now.getDate() + 7);
  const upcoming = events.filter(e => e.status !== "cancelado" && new Date(e.inicio) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()) && new Date(e.inicio) <= weekEnd).sort((a,b) => new Date(a.inicio).getTime()-new Date(b.inicio).getTime()).slice(0,5);
  const status: Record<string,string> = { pendente_complemento: "Aguardando complementação", completo: "Aguardando análise", em_analise: "Em análise", aprovado: "Aguardando pagamento" };
  if (!canViewReimbursements && !canViewAgenda) return null;
  return <section className="home-attention">
    {canViewReimbursements && <article className="home-attention-card"><span className="eyebrow">FINANCEIRO</span><h2>Reembolsos que merecem atenção</h2>{!loaded ? <p className="home-attention-empty">Carregando informações…</p> : pending.length ? <div className="home-attention-list">{pending.slice(0,4).map(r=><div className="home-attention-row" key={r.id}><div><strong>#{r.codigo} · {r.membro_nome}</strong><span>{status[r.status] || r.status}</span></div><a href={"/reembolsos#reembolso-"+r.id}>Ver pedido</a></div>)}<a className="text-link" href="/reembolsos">Ver todos os reembolsos →</a></div> : <p className="home-attention-empty">Nenhum reembolso pendente neste mês.</p>}</article>}
    {canViewAgenda && <article className="home-attention-card"><span className="eyebrow">PRÓXIMOS 7 DIAS</span><h2>Prazos e compromissos da semana</h2>{!loaded ? <p className="home-attention-empty">Carregando informações…</p> : upcoming.length ? <div className="home-attention-list">{upcoming.map(e=><div className="home-attention-row" key={e.id}><div><strong>{e.titulo}</strong><span>{new Date(e.inicio).toLocaleString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</span></div><a href="/agenda">Abrir agenda</a></div>)}</div> : <p className="home-attention-empty">Nenhum prazo ou compromisso registrado para os próximos sete dias.</p>}</article>}
  </section>;
}
