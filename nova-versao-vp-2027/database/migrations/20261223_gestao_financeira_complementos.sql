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
  IF auth.uid() IS NULL OR NOT (public.vp_tem_permissao('financeiro','conciliar') OR public.vp_tem_permissao('financeiro','editar')) THEN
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
  SELECT * INTO v_vinculo FROM public.vp_vinculos_vendas
  WHERE movimentacao_id = p_movimentacao_id AND registro_origem_id = p_venda_id AND status <> 'desfeito'
  LIMIT 1;
  IF FOUND THEN
    IF round(v_vinculo.valor_conciliado,2) = round(p_valor,2) THEN RETURN to_jsonb(v_vinculo); END IF;
    RAISE EXCEPTION 'Esta movimentação já possui vínculo com a venda, mas com outro valor.' USING ERRCODE = '23505';
  END IF;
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


CREATE OR REPLACE FUNCTION public.vp_link_statement_line_to_source(
  p_line_id uuid, p_source_type text, p_source_id text, p_source_value numeric,
  p_source_date date, p_source_description text, p_source_category text, p_source_details jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_line public.vp_linhas_extrato%ROWTYPE;
  v_import public.vp_importacoes_extrato%ROWTYPE;
  v_reembolso public.vp_reembolsos%ROWTYPE;
  v_movement public.vp_movimentacoes%ROWTYPE;
  v_amount numeric(14,2);
  v_source_value numeric(14,2);
  v_source_date date;
  v_days integer;
  v_linked numeric(14,2);
BEGIN
  IF auth.uid() IS NULL OR NOT (public.vp_tem_permissao('financeiro','conciliar') OR public.vp_tem_permissao('financeiro','editar')) THEN
    RAISE EXCEPTION 'Sem permissão para conciliar documentos.' USING ERRCODE = '42501';
  END IF;
  IF p_line_id IS NULL OR COALESCE(trim(p_source_id),'') = '' OR p_source_type NOT IN ('venda','reembolso') THEN
    RAISE EXCEPTION 'Dados da conciliação incompletos.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_line FROM public.vp_linhas_extrato WHERE id = p_line_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linha do extrato não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF v_line.status = 'vinculada' AND v_line.movimentacao_id IS NOT NULL THEN
    SELECT * INTO v_movement FROM public.vp_movimentacoes WHERE id = v_line.movimentacao_id;
    IF FOUND AND v_movement.referencia_origem = p_source_id
       AND ((p_source_type = 'reembolso' AND v_movement.origem = 'reembolso') OR (p_source_type = 'venda' AND v_movement.origem = 'venda_app')) THEN
      RETURN v_movement.id;
    END IF;
    RAISE EXCEPTION 'Esta linha do extrato já está vinculada a outra origem.' USING ERRCODE = '23505';
  END IF;
  IF v_line.status <> 'pendente' OR v_line.movimentacao_id IS NOT NULL THEN
    RAISE EXCEPTION 'Esta linha do extrato não está mais pendente.' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_import FROM public.vp_importacoes_extrato WHERE id = v_line.importacao_id FOR UPDATE;
  IF NOT FOUND OR v_import.status NOT IN ('em_conferencia','parcial') OR v_import.conta_id IS NULL THEN
    RAISE EXCEPTION 'O extrato precisa estar em conferência e associado a uma conta bancária.' USING ERRCODE = '22023';
  END IF;
  v_amount := round(v_line.valor,2);
  IF p_source_type = 'reembolso' THEN
    SELECT * INTO v_reembolso FROM public.vp_reembolsos WHERE id = p_source_id::uuid FOR UPDATE;
    IF NOT FOUND OR v_reembolso.status <> 'pago' THEN
      RAISE EXCEPTION 'O reembolso não está pago ou não foi encontrado.' USING ERRCODE = '22023';
    END IF;
    v_source_value := COALESCE(v_reembolso.valor_aprovado,v_reembolso.valor_solicitado);
    v_source_date := v_reembolso.data_pagamento;
    IF v_line.tipo <> 'despesa' OR round(v_source_value,2) <> v_amount OR v_source_date IS NULL THEN
      RAISE EXCEPTION 'O valor ou tipo do reembolso não corresponde à linha do extrato.' USING ERRCODE = '22023';
    END IF;
    v_days := abs(v_source_date - v_line.data_movimento);
    IF v_days > 2 THEN RAISE EXCEPTION 'A data de pagamento do reembolso difere mais de dois dias do extrato.' USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM public.vp_movimentacoes WHERE origem='reembolso' AND referencia_origem=p_source_id AND status <> 'estornada') THEN
      RAISE EXCEPTION 'Este reembolso já está vinculado a uma movimentação financeira.' USING ERRCODE = '23505';
    END IF;
  ELSE
    v_source_value := p_source_value;
    v_source_date := p_source_date;
    IF v_source_value IS NULL OR v_source_value <= 0 OR v_source_date IS NULL OR v_line.tipo <> 'receita'
       OR round(v_source_value,2) <> v_amount THEN
      RAISE EXCEPTION 'O valor ou tipo da venda não corresponde à linha do extrato.' USING ERRCODE = '22023';
    END IF;
    v_days := abs(v_source_date - v_line.data_movimento);
    IF v_days > 2 THEN RAISE EXCEPTION 'A data da venda difere mais de dois dias do extrato.' USING ERRCODE = '22023'; END IF;
    PERFORM pg_advisory_xact_lock(hashtext(p_source_id)::bigint);
    SELECT COALESCE(SUM(valor_conciliado),0) INTO v_linked FROM public.vp_vinculos_vendas
    WHERE registro_origem_id=p_source_id AND status <> 'desfeito';
    IF v_linked + v_amount > v_source_value + 0.009 THEN
      RAISE EXCEPTION 'A venda já possui conciliações que ultrapassam seu valor disponível.' USING ERRCODE = '23505';
    END IF;
  END IF;
  INSERT INTO public.vp_movimentacoes (
    conta_id,importacao_id,linha_extrato_id,data_movimento,descricao_bancaria,finalidade,tipo,valor,
    valor_bruto,taxas,departamento,nota_fiscal_status,status_contabil,categoria_id,projeto_atividade,
    status_identificacao,status,origem,referencia_origem,registrado_por,confirmado_por,confirmado_em
  ) VALUES (
    v_import.conta_id,v_line.importacao_id,v_line.id,v_line.data_movimento,v_line.descricao_original,
    CASE WHEN p_source_type='reembolso'
      THEN 'Pagamento de reembolso #' || v_reembolso.codigo || ' · ' || v_reembolso.membro_nome
      ELSE 'Recebimento de venda do Totem · ' || COALESCE(p_source_description,p_source_category,'Venda') END,
    v_line.tipo,v_line.valor,NULL,0,'GERAL','nao_se_aplica','nao_enviado',v_line.categoria_id,v_line.projeto_atividade,
    'identificada','confirmada',CASE WHEN p_source_type='reembolso' THEN 'reembolso' ELSE 'venda_app' END,
    p_source_id,auth.uid(),auth.uid(),now()
  ) RETURNING * INTO v_movement;
  IF p_source_type = 'venda' THEN
    INSERT INTO public.vp_vinculos_vendas (
      movimentacao_id,sistema_origem,tabela_origem,registro_origem_id,valor_venda,valor_conciliado,
      data_venda,descricao_venda,categoria_venda,detalhes_venda,status,vinculado_por,chave_idempotencia
    ) VALUES (
      v_movement.id,'app_vendas','vendas',p_source_id,v_source_value,v_amount,v_source_date,
      COALESCE(p_source_description,''),COALESCE(p_source_category,'Outro'),COALESCE(p_source_details,'{}'::jsonb),
      'conciliado',auth.uid(),'statement-line:' || p_line_id::text
    );
  END IF;
  UPDATE public.vp_linhas_extrato SET status='vinculada',movimentacao_id=v_movement.id
  WHERE id=p_line_id AND status='pendente' AND movimentacao_id IS NULL;
  INSERT INTO public.vp_financeiro_historico(entidade,entidade_id,acao,ator_user_id,detalhes)
  VALUES ('vp_movimentacoes',v_movement.id,
    CASE WHEN p_source_type='venda' THEN 'venda_totem_conciliada_extrato' ELSE 'reembolso_conciliado_extrato' END,
    auth.uid(),jsonb_build_object('linha_extrato_id',p_line_id,'source_id',p_source_id,'valor',v_amount,'origem',p_source_type));
  RETURN v_movement.id;
END;
$$;
REVOKE ALL ON FUNCTION public.vp_link_statement_line_to_source(uuid,text,text,numeric,date,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vp_link_statement_line_to_source(uuid,text,text,numeric,date,text,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.vp_link_statement_line_to_manual_movement(p_line_id uuid,p_movement_id uuid,p_actor uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_line public.vp_linhas_extrato%ROWTYPE;
  v_import public.vp_importacoes_extrato%ROWTYPE;
  v_movement public.vp_movimentacoes%ROWTYPE;
  v_days integer;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> p_actor THEN
    RAISE EXCEPTION 'Usuário da conciliação não corresponde à sessão autenticada.';
  END IF;
  SELECT * INTO v_line FROM public.vp_linhas_extrato WHERE id=p_line_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linha do extrato não encontrada.'; END IF;
  IF v_line.status='vinculada' AND v_line.movimentacao_id=p_movement_id THEN RETURN p_movement_id; END IF;
  IF v_line.status<>'pendente' OR v_line.movimentacao_id IS NOT NULL THEN
    RAISE EXCEPTION 'Esta linha do extrato já foi conciliada ou não está disponível.';
  END IF;
  SELECT * INTO v_import FROM public.vp_importacoes_extrato WHERE id=v_line.importacao_id FOR UPDATE;
  IF NOT FOUND OR v_import.status NOT IN ('em_conferencia','parcial') OR v_import.conta_id IS NULL THEN
    RAISE EXCEPTION 'O extrato precisa estar em conferência e associado a uma conta bancária.';
  END IF;
  SELECT * INTO v_movement FROM public.vp_movimentacoes WHERE id=p_movement_id FOR UPDATE;
  IF NOT FOUND OR v_movement.origem<>'manual' OR v_movement.status<>'confirmada' OR v_movement.linha_extrato_id IS NOT NULL THEN
    RAISE EXCEPTION 'A movimentação manual já está vinculada ou não pode ser conciliada.';
  END IF;
  v_days:=abs(v_movement.data_movimento-v_line.data_movimento);
  IF v_movement.conta_id<>v_import.conta_id OR v_movement.tipo<>v_line.tipo OR round(v_movement.valor,2)<>round(v_line.valor,2) OR v_days>2 THEN
    RAISE EXCEPTION 'Os dados não correspondem: confira conta, tipo, valor e diferença de até dois dias.';
  END IF;
  UPDATE public.vp_linhas_extrato SET status='vinculada',movimentacao_id=p_movement_id
  WHERE id=p_line_id AND status='pendente' AND movimentacao_id IS NULL;
  UPDATE public.vp_movimentacoes SET linha_extrato_id=p_line_id,importacao_id=v_line.importacao_id,atualizado_em=now()
  WHERE id=p_movement_id AND linha_extrato_id IS NULL;
  INSERT INTO public.vp_financeiro_historico(entidade,entidade_id,acao,detalhes,ator_user_id)
  VALUES('vp_movimentacoes',p_movement_id,'movimentacao_conciliada_com_extrato',
    jsonb_build_object('importacao_id',v_line.importacao_id,'linha_extrato_id',p_line_id,'descricao_extrato',v_line.descricao_original,'data_extrato',v_line.data_movimento,'valor',v_line.valor,'tipo',v_line.tipo,'diferenca_dias',v_days,'origem_mantida','manual'),p_actor);
  RETURN p_movement_id;
END;
$$
