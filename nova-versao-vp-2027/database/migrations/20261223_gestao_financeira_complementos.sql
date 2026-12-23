-- Complementos da Gestão Financeira 2027
-- Aditivo e seguro: preserva os registros existentes.
ALTER TABLE public.vp_movimentacoes
  ADD COLUMN IF NOT EXISTS departamento text,
  ADD COLUMN IF NOT EXISTS valor_bruto numeric(14,2),
  ADD COLUMN IF NOT EXISTS taxas numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS nota_fiscal_status text NOT NULL DEFAULT 'nao_se_aplica',
  ADD COLUMN IF NOT EXISTS status_contabil text NOT NULL DEFAULT 'nao_enviado';

ALTER TABLE public.vp_movimentacoes
  DROP CONSTRAINT IF EXISTS vp_movimentacoes_valor_bruto_check,
  DROP CONSTRAINT IF EXISTS vp_movimentacoes_taxas_check,
  DROP CONSTRAINT IF EXISTS vp_movimentacoes_nota_fiscal_status_check,
  DROP CONSTRAINT IF EXISTS vp_movimentacoes_status_contabil_check;

ALTER TABLE public.vp_movimentacoes
  ADD CONSTRAINT vp_movimentacoes_valor_bruto_check CHECK (valor_bruto IS NULL OR valor_bruto >= 0),
  ADD CONSTRAINT vp_movimentacoes_taxas_check CHECK (taxas >= 0),
  ADD CONSTRAINT vp_movimentacoes_nota_fiscal_status_check CHECK (nota_fiscal_status IN ('emitida','aguardando_emissao','nao_se_aplica')),
  ADD CONSTRAINT vp_movimentacoes_status_contabil_check CHECK (status_contabil IN ('nao_enviado','enviado'));

ALTER TABLE public.vp_fundo_destinacoes
  ADD COLUMN IF NOT EXISTS conta_destino_id uuid REFERENCES public.vp_contas_bancarias(id),
  ADD COLUMN IF NOT EXISTS movimentacao_destino_id uuid REFERENCES public.vp_movimentacoes(id),
  ADD COLUMN IF NOT EXISTS chave_idempotencia text;

ALTER TABLE public.vp_fundos ADD COLUMN IF NOT EXISTS obrigatoria boolean NOT NULL DEFAULT false;
UPDATE public.vp_fundos SET obrigatoria = true WHERE tipo IN ('reserva_seguranca','reserva_gestao_seguinte');

ALTER TABLE public.vp_fundos DROP CONSTRAINT IF EXISTS vp_fundos_tipo_check;
ALTER TABLE public.vp_fundos
  ADD CONSTRAINT vp_fundos_tipo_check CHECK (
    tipo IN ('reserva_seguranca','reserva_gestao_seguinte','desenvolvimento','reserva_evento','outro')
  );

CREATE UNIQUE INDEX IF NOT EXISTS vp_movimentacoes_linha_extrato_uidx
  ON public.vp_movimentacoes(linha_extrato_id)
  WHERE linha_extrato_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS vp_movimentacoes_conta_data_status_idx
  ON public.vp_movimentacoes(conta_id,data_movimento,status);

CREATE INDEX IF NOT EXISTS vp_fundo_destinacoes_fundo_data_idx
  ON public.vp_fundo_destinacoes(fundo_id,data_destinacao);

CREATE INDEX IF NOT EXISTS vp_orcamentos_competencia_idx
  ON public.vp_orcamentos(competencia);

CREATE UNIQUE INDEX IF NOT EXISTS vp_fundo_destinacoes_chave_idempotencia_uidx
  ON public.vp_fundo_destinacoes(chave_idempotencia)
  WHERE chave_idempotencia IS NOT NULL;

-- A confirmação de extrato pode ser realizada por quem possui permissão de cadastro.
DROP POLICY IF EXISTS vp_fin_import_update ON public.vp_importacoes_extrato;
CREATE POLICY vp_fin_import_update ON public.vp_importacoes_extrato
  FOR UPDATE
  USING (vp_tem_permissao('financeiro','editar') OR vp_tem_permissao('financeiro','cadastrar'))
  WITH CHECK (vp_tem_permissao('financeiro','editar') OR vp_tem_permissao('financeiro','cadastrar'));

-- Permite que qualquer pessoa autorizada pela VP atualize orçamentos,
-- preservando a autoria original no campo criado_por.
DROP POLICY IF EXISTS vp_fin_orcamentos_write ON public.vp_orcamentos;
DROP POLICY IF EXISTS vp_fin_orcamentos_insert ON public.vp_orcamentos;
DROP POLICY IF EXISTS vp_fin_orcamentos_update ON public.vp_orcamentos;
CREATE POLICY vp_fin_orcamentos_insert ON public.vp_orcamentos
  FOR INSERT WITH CHECK (vp_tem_permissao('financeiro','editar') AND criado_por = auth.uid());
CREATE POLICY vp_fin_orcamentos_update ON public.vp_orcamentos
  FOR UPDATE USING (vp_tem_permissao('financeiro','editar'))
  WITH CHECK (vp_tem_permissao('financeiro','editar'));

-- Evita que uma repetição de requisição registre duas vezes a mesma conciliação com o Totem.
ALTER TABLE public.vp_vinculos_vendas
  ADD COLUMN IF NOT EXISTS chave_idempotencia text;
CREATE UNIQUE INDEX IF NOT EXISTS vp_vinculos_vendas_chave_idempotencia_uidx
  ON public.vp_vinculos_vendas(chave_idempotencia)
  WHERE chave_idempotencia IS NOT NULL;
