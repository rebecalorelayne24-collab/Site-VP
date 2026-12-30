-- Integração entre planejamento departamental e solicitações de compra.
DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vp_plan_item_id_plan_unique') THEN
    ALTER TABLE public.vp_planejamento_departamental_itens
      ADD CONSTRAINT vp_plan_item_id_plan_unique UNIQUE (id, planejamento_id);
  END IF;
END $;

ALTER TABLE public.vp_compras_solicitacoes
  ADD COLUMN IF NOT EXISTS planejamento_id uuid,
  ADD COLUMN IF NOT EXISTS planejamento_item_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vp_compras_planejamento_fk') THEN
    ALTER TABLE public.vp_compras_solicitacoes
      ADD CONSTRAINT vp_compras_planejamento_fk
      FOREIGN KEY (planejamento_id) REFERENCES public.vp_planejamentos_departamentais(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vp_compras_planejamento_item_fk') THEN
    ALTER TABLE public.vp_compras_solicitacoes
      ADD CONSTRAINT vp_compras_planejamento_item_fk
      FOREIGN KEY (planejamento_item_id, planejamento_id)
      REFERENCES public.vp_planejamento_departamental_itens(id, planejamento_id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS vp_compras_planejamento_idx
  ON public.vp_compras_solicitacoes(planejamento_id, planejamento_item_id)
  WHERE planejamento_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.vp_planejamento_departamental_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  planejamento_id uuid NOT NULL REFERENCES public.vp_planejamentos_departamentais(id) ON DELETE CASCADE,
  item_id uuid,
  ator_user_id uuid,
  acao text NOT NULL,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  ocorrido_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vp_plan_dep_historico_idx
  ON public.vp_planejamento_departamental_historico(planejamento_id, ocorrido_em DESC);
ALTER TABLE public.vp_planejamento_departamental_historico ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vp_plan_dep_history_select ON public.vp_planejamento_departamental_historico;
DROP POLICY IF EXISTS vp_plan_dep_history_write ON public.vp_planejamento_departamental_historico;
CREATE POLICY vp_plan_dep_history_select ON public.vp_planejamento_departamental_historico
  FOR SELECT USING (public.vp_is_admin());
CREATE POLICY vp_plan_dep_history_write ON public.vp_planejamento_departamental_historico
  FOR ALL USING (public.vp_is_admin()) WITH CHECK (public.vp_is_admin());