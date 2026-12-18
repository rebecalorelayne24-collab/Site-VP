-- Gestão Financeira: preserva os saldos de fechamento diário separados das movimentações.
ALTER TABLE public.vp_importacoes_extrato
  ADD COLUMN IF NOT EXISTS drive_file_id text,
  ADD COLUMN IF NOT EXISTS drive_web_view_link text,
  ADD COLUMN IF NOT EXISTS drive_folder_id text,
  ADD COLUMN IF NOT EXISTS arquivo_arquivado_em timestamptz;

CREATE TABLE IF NOT EXISTS public.vp_saldos_diarios_extrato (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_id uuid NOT NULL REFERENCES public.vp_importacoes_extrato(id) ON DELETE CASCADE,
  data_saldo date NOT NULL,
  saldo_fechamento numeric(14,2) NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (importacao_id, data_saldo)
);

ALTER TABLE public.vp_saldos_diarios_extrato ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_saldos_diarios_extrato FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vp_fin_saldos_diarios_select ON public.vp_saldos_diarios_extrato;
CREATE POLICY vp_fin_saldos_diarios_select
  ON public.vp_saldos_diarios_extrato FOR SELECT
  USING (vp_tem_permissao('financeiro', 'visualizar'));

DROP POLICY IF EXISTS vp_fin_saldos_diarios_insert ON public.vp_saldos_diarios_extrato;
CREATE POLICY vp_fin_saldos_diarios_insert
  ON public.vp_saldos_diarios_extrato FOR INSERT
  WITH CHECK (vp_tem_permissao('financeiro', 'cadastrar') OR vp_tem_permissao('financeiro', 'editar'));

NOTIFY pgrst, 'reload schema';


-- Classificação humana das linhas do extrato e rastreio da assessora responsável.
ALTER TABLE public.vp_linhas_extrato
  ADD COLUMN IF NOT EXISTS observacoes_conferencia text,
  ADD COLUMN IF NOT EXISTS responsavel_user_id uuid;

ALTER TABLE public.vp_movimentacoes
  ADD COLUMN IF NOT EXISTS responsavel_user_id uuid;

NOTIFY pgrst, 'reload schema';
