ALTER TABLE public.vp_reembolsos
  ADD COLUMN IF NOT EXISTS relatorio_final_drive_file_id text,
  ADD COLUMN IF NOT EXISTS relatorio_final_drive_url text,
  ADD COLUMN IF NOT EXISTS relatorio_final_gerado_em timestamptz,
  ADD COLUMN IF NOT EXISTS relatorio_final_status text NOT NULL DEFAULT 'nao_gerado',
  ADD COLUMN IF NOT EXISTS relatorio_final_erro text;

ALTER TABLE public.vp_reembolsos
  DROP CONSTRAINT IF EXISTS vp_reembolsos_relatorio_final_status_check;

ALTER TABLE public.vp_reembolsos
  ADD CONSTRAINT vp_reembolsos_relatorio_final_status_check
  CHECK (relatorio_final_status IN ('nao_gerado', 'gerando', 'gerado', 'pendente', 'erro'));
