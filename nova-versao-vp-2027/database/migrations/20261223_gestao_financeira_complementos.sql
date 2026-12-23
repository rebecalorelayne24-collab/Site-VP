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

CREATE OR REPLACE FUNCTION public.vp_conciliar_venda(
  p_movimentacao_id uuid,
  p_venda_id text,
  p_valor numeric,
  p_valor_venda numeric,
  p_data_venda timestamptz,
  p_descricao_venda text,
  p_categoria_venda text,
  p_detalhes_venda jsonb,
  p_chave_idempotencia text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_movimento public.vp_movimentacoes%ROWTYPE;
  v_vinculo public.vp_vinculos_vendas%ROWTYPE;
  v_total_venda numeric(14,2);
  v_total_movimento numeric(14,2);
BEGIN
  IF auth.uid() IS NULL OR NOT public.vp_tem_permissao('financeiro','conciliar') THEN
    RAISE EXCEPTION 'Sem permissão para conciliar vendas.' USING ERRCODE = '42501';
  END IF;
  IF p_movimentacao_id IS NULL OR COALESCE(trim(p_venda_id),'') = '' OR p_valor IS NULL OR p_valor <= 0
     OR p_valor_venda IS NULL OR p_valor_venda <= 0 OR COALESCE(trim(p_chave_idempotencia),'') = '' THEN
    RAISE EXCEPTION 'Dados da conciliação incompletos ou inválidos.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_vinculo
  FROM public.vp_vinculos_vendas
  WHERE chave_idempotencia = p_chave_idempotencia
  LIMIT 1;
  IF FOUND THEN RETURN to_jsonb(v_vinculo); END IF;

  -- Serializa conciliações concorrentes da mesma venda e trava o recebimento bancário.
  PERFORM pg_advisory_xact_lock(hashtext(p_venda_id)::bigint);
  SELECT * INTO v_movimento
  FROM public.vp_movimentacoes
  WHERE id = p_movimentacao_id
  FOR UPDATE;
  IF NOT FOUND OR v_movimento.tipo <> 'receita' OR v_movimento.status <> 'confirmada'
     OR COALESCE(v_movimento.incluir_conciliacao_totem,false) <> true THEN
    RAISE EXCEPTION 'A movimentação não está disponível para conciliação.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(valor_conciliado),0) INTO v_total_venda
  FROM public.vp_vinculos_vendas
  WHERE registro_origem_id = p_venda_id AND status <> 'desfeito';
  SELECT COALESCE(SUM(valor_conciliado),0) INTO v_total_movimento
  FROM public.vp_vinculos_vendas
  WHERE movimentacao_id = p_movimentacao_id AND status <> 'desfeito';

  IF p_valor > p_valor_venda - v_total_venda + 0.009 THEN
    RAISE EXCEPTION 'O valor ultrapassa o saldo ainda não conciliado desta venda.' USING ERRCODE = '22023';
  END IF;
  IF p_valor > v_movimento.valor - v_total_movimento + 0.009 THEN
    RAISE EXCEPTION 'O valor ultrapassa o saldo ainda não conciliado desta movimentação.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.vp_vinculos_vendas (
    movimentacao_id, sistema_origem, tabela_origem, registro_origem_id,
    valor_venda, valor_conciliado, data_venda, descricao_venda,
    categoria_venda, detalhes_venda, status, vinculado_por, chave_idempotencia
  ) VALUES (
    p_movimentacao_id, 'app_vendas', 'vendas', p_venda_id,
    p_valor_venda, p_valor, p_data_venda, COALESCE(p_descricao_venda,''),
    COALESCE(p_categoria_venda,'Outro'), COALESCE(p_detalhes_venda,'{}'::jsonb),
    'conciliado', auth.uid(), p_chave_idempotencia
  ) RETURNING * INTO v_vinculo;

  INSERT INTO public.vp_financeiro_historico (
    entidade, entidade_id, acao, ator_user_id, detalhes
  ) VALUES (
    'vp_vinculos_vendas', v_vinculo.id, 'venda_conciliada', auth.uid(),
    jsonb_build_object('movimentacao_id',p_movimentacao_id,'venda_id',p_venda_id,'valor_conciliado',p_valor,'chave_idempotencia',p_chave_idempotencia)
  );

  RETURN to_jsonb(v_vinculo);
END;
$$;
REVOKE ALL ON FUNCTION public.vp_conciliar_venda(uuid,text,numeric,numeric,timestamptz,text,text,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vp_conciliar_venda(uuid,text,numeric,numeric,timestamptz,text,text,jsonb,text) TO authenticated;
