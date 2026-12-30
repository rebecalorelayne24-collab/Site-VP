ALTER TABLE public.vp_eventos_itens
  ADD COLUMN IF NOT EXISTS movimentacao_id uuid REFERENCES public.vp_movimentacoes(id);

CREATE UNIQUE INDEX IF NOT EXISTS vp_eventos_itens_movimentacao_id_uidx
  ON public.vp_eventos_itens (movimentacao_id)
  WHERE movimentacao_id IS NOT NULL;
