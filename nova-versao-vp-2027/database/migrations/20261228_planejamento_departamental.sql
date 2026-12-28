-- Planejamento financeiro departamental: orçamento previsto por competência.
CREATE TABLE IF NOT EXISTS public.vp_planejamentos_departamentais (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 departamento text NOT NULL,
 ano integer NOT NULL CHECK (ano BETWEEN 2026 AND 2100),
 objetivo text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','enviado','aprovado','devolvido')),
 observacoes text NOT NULL DEFAULT '',
 criado_por uuid,
 atualizado_por uuid,
 criado_em timestamptz NOT NULL DEFAULT now(),
 atualizado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE (departamento, ano)
);
CREATE TABLE IF NOT EXISTS public.vp_planejamento_departamental_itens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 planejamento_id uuid NOT NULL REFERENCES public.vp_planejamentos_departamentais(id) ON DELETE CASCADE,
 competencia date NOT NULL,
 tipo text NOT NULL CHECK (tipo IN ('receita','despesa')),
 categoria text NOT NULL,
 descricao text NOT NULL DEFAULT '',
 valor_previsto numeric(14,2) NOT NULL CHECK (valor_previsto >= 0),
 criado_em timestamptz NOT NULL DEFAULT now(),
 atualizado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE (planejamento_id, competencia, tipo, categoria, descricao)
);
CREATE INDEX IF NOT EXISTS vp_planejamento_departamental_itens_plan_idx ON public.vp_planejamento_departamental_itens(planejamento_id, competencia);
CREATE INDEX IF NOT EXISTS vp_movimentacoes_departamento_data_idx ON public.vp_movimentacoes(departamento, data_movimento) WHERE status = 'confirmado';
ALTER TABLE public.vp_planejamentos_departamentais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_planejamento_departamental_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vp_plan_dep_select ON public.vp_planejamentos_departamentais;
DROP POLICY IF EXISTS vp_plan_dep_write ON public.vp_planejamentos_departamentais;
DROP POLICY IF EXISTS vp_plan_dep_items_select ON public.vp_planejamento_departamental_itens;
DROP POLICY IF EXISTS vp_plan_dep_items_write ON public.vp_planejamento_departamental_itens;
CREATE POLICY vp_plan_dep_select ON public.vp_planejamentos_departamentais FOR SELECT USING (public.vp_is_admin());
CREATE POLICY vp_plan_dep_write ON public.vp_planejamentos_departamentais FOR ALL USING (public.vp_is_admin()) WITH CHECK (public.vp_is_admin());
CREATE POLICY vp_plan_dep_items_select ON public.vp_planejamento_departamental_itens FOR SELECT USING (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND public.vp_is_admin()));
CREATE POLICY vp_plan_dep_items_write ON public.vp_planejamento_departamental_itens FOR ALL USING (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND public.vp_is_admin())) WITH CHECK (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND public.vp_is_admin()));
