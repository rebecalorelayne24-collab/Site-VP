create table if not exists public.vp_academia_conteudos (
 id uuid primary key default gen_random_uuid(),
 titulo text not null,
 descricao text not null default '',
 categoria text not null default 'Integração',
 tipo text not null default 'material' check (tipo in ('material','video','link','capacitacao')),
 url text not null default '',
 ordem integer not null default 0,
 ativo boolean not null default true,
 criado_por uuid not null,
 criado_em timestamptz not null default now(),
 atualizado_em timestamptz not null default now()
);
create index if not exists vp_academia_conteudos_categoria_idx on public.vp_academia_conteudos(categoria,ordem);
alter table public.vp_academia_conteudos enable row level security;
drop policy if exists vp_academia_conteudos_admin on public.vp_academia_conteudos;
create policy vp_academia_conteudos_admin on public.vp_academia_conteudos for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
drop policy if exists vp_academia_conteudos_ativos on public.vp_academia_conteudos;
create policy vp_academia_conteudos_ativos on public.vp_academia_conteudos for select to authenticated using (ativo = true);
grant select,insert,update,delete on public.vp_academia_conteudos to authenticated;

create table if not exists public.vp_academia_progresso (
 id uuid primary key default gen_random_uuid(),
 integrante_user_id uuid not null references public.vp_perfis(user_id) on delete cascade,
 conteudo_id uuid not null references public.vp_academia_conteudos(id) on delete cascade,
 concluido boolean not null default false,
 concluido_em timestamptz,
 atualizado_em timestamptz not null default now(),
 unique(integrante_user_id,conteudo_id)
);
create index if not exists vp_academia_progresso_integrante_idx on public.vp_academia_progresso(integrante_user_id);
alter table public.vp_academia_progresso enable row level security;
drop policy if exists vp_academia_progresso_owner on public.vp_academia_progresso;
create policy vp_academia_progresso_owner on public.vp_academia_progresso for all to authenticated using (integrante_user_id = auth.user_id()::uuid) with check (integrante_user_id = auth.user_id());
drop policy if exists vp_academia_progresso_admin on public.vp_academia_progresso;
create policy vp_academia_progresso_admin on public.vp_academia_progresso for select to authenticated using (vp_is_admin());
grant select,insert,update,delete on public.vp_academia_progresso to authenticated;
