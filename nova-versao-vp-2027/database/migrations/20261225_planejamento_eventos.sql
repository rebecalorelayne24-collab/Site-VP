CREATE TABLE IF NOT EXISTS public.vp_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL CHECK (length(btrim(nome)) > 0),
  tipo text NOT NULL DEFAULT 'outro',
  descricao text,
  data_inicio date,
  data_fim date,
  local text,
  publico_estimado integer CHECK (publico_estimado IS NULL OR publico_estimado >= 0),
  coordenador text,
  diretoria_setor text,
  assessora_responsavel uuid REFERENCES public.vp_perfis(user_id) ON DELETE RESTRICT,
  assessora_suplente uuid REFERENCES public.vp_perfis(user_id) ON DELETE RESTRICT,
  objetivos text,
  orcamento_limite numeric(14,2) CHECK (orcamento_limite IS NULL OR orcamento_limite >= 0),
  receita_prevista numeric(14,2) CHECK (receita_prevista IS NULL OR receita_prevista >= 0),
  status text NOT NULL DEFAULT 'planejamento' CHECK (status IN ('planejamento','aprovacao','confirmado','em_execucao','encerrado','cancelado')),
  criado_por uuid NOT NULL REFERENCES neon_auth."user"(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vp_eventos_data_idx ON public.vp_eventos(data_inicio);
CREATE INDEX IF NOT EXISTS vp_eventos_status_idx ON public.vp_eventos(status);
CREATE TABLE IF NOT EXISTS public.vp_eventos_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid NOT NULL REFERENCES public.vp_eventos(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('gasto_previsto','contratacao','compra','despesa','documento','pendencia')),
  titulo text NOT NULL CHECK (length(btrim(titulo)) > 0),
  fornecedor text,
  valor_previsto numeric(14,2) CHECK (valor_previsto IS NULL OR valor_previsto >= 0),
  valor_realizado numeric(14,2) CHECK (valor_realizado IS NULL OR valor_realizado >= 0),
  data_prevista date,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','em_andamento','concluido','cancelado')),
  referencia_documento text,
  observacoes text,
  criado_por uuid NOT NULL REFERENCES neon_auth."user"(id),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vp_eventos_itens_evento_idx ON public.vp_eventos_itens(evento_id, tipo, data_prevista);
INSERT INTO public.vp_permissoes (user_id, modulo, acao, permitido)
SELECT p.user_id, 'eventos', a.acao, true
FROM public.vp_perfis p
CROSS JOIN (VALUES ('visualizar'),('cadastrar'),('editar')) AS a(acao)
WHERE p.status = 'ativo'
ON CONFLICT (user_id, modulo, acao) DO UPDATE SET permitido = true, atualizado_em = now();