ALTER TABLE public.vp_reembolsos
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS fornecedor text;

COMMENT ON COLUMN public.vp_reembolsos.categoria IS 'Categoria informada para a despesa do reembolso.';
COMMENT ON COLUMN public.vp_reembolsos.fornecedor IS 'Fornecedor ou estabelecimento relacionado à despesa.';
