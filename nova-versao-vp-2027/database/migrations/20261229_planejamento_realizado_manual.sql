CREATE TABLE IF NOT EXISTS public.vp_planejamento_departamental_realizados (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 planejamento_id uuid NOT NULL REFERENCES public.vp_planejamentos_departamentais(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES public.vp_planejamento_departamental_itens(id) ON DELETE CASCADE,
 data_realizacao date NOT NULL,
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 descricao text NOT NULL,
 ator_user_id uuid NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vp_plan_dep_realizados_plan_idx ON public.vp_planejamento_departamental_realizados(planejamento_id,data_realizacao);
CREATE INDEX IF NOT EXISTS vp_plan_dep_realizados_item_idx ON public.vp_planejamento_departamental_realizados(item_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vp_planejamento_departamental_realizados TO authenticated;
ALTER TABLE public.vp_planejamento_departamental_realizados ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vp_plan_dep_realizados_select ON public.vp_planejamento_departamental_realizados;
CREATE POLICY vp_plan_dep_realizados_select ON public.vp_planejamento_departamental_realizados FOR SELECT TO public USING (vp_is_admin());
DROP POLICY IF EXISTS vp_plan_dep_realizados_write ON public.vp_planejamento_departamental_realizados;
CREATE POLICY vp_plan_dep_realizados_write ON public.vp_planejamento_departamental_realizados FOR ALL TO public USING (vp_is_admin()) WITH CHECK (vp_is_admin());
