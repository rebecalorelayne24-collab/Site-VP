-- Gestão e Desenvolvimento da Equipe: registros restritos à administração da VP.
create table if not exists public.vp_equipe_avaliacoes (
  id uuid primary key default gen_random_uuid(),
  integrante_user_id text not null references public.vp_perfis(user_id) on delete cascade,
  avaliador_user_id text not null,
  periodo text not null,
  criterios jsonb not null default '{}'::jsonb,
  pontos_fortes text not null default '',
  pontos_desenvolver text not null default '',
  observacoes text not null default '',
  status text not null default 'rascunho' check (status in ('rascunho','finalizada')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists vp_equipe_avaliacoes_integrante_idx on public.vp_equipe_avaliacoes(integrante_user_id, criado_em desc);
alter table public.vp_equipe_avaliacoes enable row level security;
drop policy if exists vp_equipe_avaliacoes_admin on public.vp_equipe_avaliacoes;
create policy vp_equipe_avaliacoes_admin on public.vp_equipe_avaliacoes for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
grant select, insert, update, delete on public.vp_equipe_avaliacoes to authenticated;

create table if not exists public.vp_equipe_metas (
  id uuid primary key default gen_random_uuid(),
  integrante_user_id text not null references public.vp_perfis(user_id) on delete cascade,
  titulo text not null,
  descricao text not null default '',
  plano_acao text not null default '',
  prazo date,
  status text not null default 'em_andamento' check (status in ('em_andamento','concluida','pausada')),
  progresso integer not null default 0 check (progresso between 0 and 100),
  criado_por text not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists vp_equipe_metas_integrante_idx on public.vp_equipe_metas(integrante_user_id, prazo);
alter table public.vp_equipe_metas enable row level security;
drop policy if exists vp_equipe_metas_admin on public.vp_equipe_metas;
create policy vp_equipe_metas_admin on public.vp_equipe_metas for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
grant select, insert, update, delete on public.vp_equipe_metas to authenticated;

create table if not exists public.vp_equipe_feedbacks (
  id uuid primary key default gen_random_uuid(),
  integrante_user_id text not null references public.vp_perfis(user_id) on delete cascade,
  autor_user_id text not null,
  tipo text not null default 'acompanhamento' check (tipo in ('reconhecimento','orientacao','acompanhamento')),
  registro text not null,
  data_registro date not null default current_date,
  criado_em timestamptz not null default now()
);
create index if not exists vp_equipe_feedbacks_integrante_idx on public.vp_equipe_feedbacks(integrante_user_id, data_registro desc);
alter table public.vp_equipe_feedbacks enable row level security;
drop policy if exists vp_equipe_feedbacks_admin on public.vp_equipe_feedbacks;
create policy vp_equipe_feedbacks_admin on public.vp_equipe_feedbacks for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
grant select, insert, update, delete on public.vp_equipe_feedbacks to authenticated;