-- Auditoria de segurança e coerência de permissões da VP 2027.
-- Aplicar somente no Neon Development. Não altera dados existentes.

CREATE OR REPLACE FUNCTION public.vp_is_active_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vp_perfis p
    WHERE p.user_id = auth.uid() AND p.status = 'ativo'
  );
$$;

CREATE OR REPLACE FUNCTION public.vp_is_active_vice_president()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vp_perfis p
    WHERE p.user_id = auth.uid()
      AND p.status = 'ativo'
      AND p.cargo = 'vice_presidente'
  );
$$;

-- Diretório interno: integrantes ativas podem identificar outras integrantes ativas.
DROP POLICY IF EXISTS vp_perfis_active_directory ON public.vp_perfis;
CREATE POLICY vp_perfis_active_directory
ON public.vp_perfis FOR SELECT TO authenticated
USING (status = 'ativo' AND public.vp_is_active_member());

-- Contratos, documentos contratuais e recebíveis.
ALTER TABLE public.vp_contratos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_contratos_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_recebiveis ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vp_contratos_select_access ON public.vp_contratos;
DROP POLICY IF EXISTS vp_contratos_insert_access ON public.vp_contratos;
DROP POLICY IF EXISTS vp_contratos_update_access ON public.vp_contratos;
CREATE POLICY vp_contratos_select_access ON public.vp_contratos FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','visualizar'));
CREATE POLICY vp_contratos_insert_access ON public.vp_contratos FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar')) AND criado_por = auth.uid());
CREATE POLICY vp_contratos_update_access ON public.vp_contratos FOR UPDATE TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar'))
WITH CHECK (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar'));

DROP POLICY IF EXISTS vp_contratos_documentos_select_access ON public.vp_contratos_documentos;
DROP POLICY IF EXISTS vp_contratos_documentos_insert_access ON public.vp_contratos_documentos;
CREATE POLICY vp_contratos_documentos_select_access ON public.vp_contratos_documentos FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','visualizar'));
CREATE POLICY vp_contratos_documentos_insert_access ON public.vp_contratos_documentos FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar')) AND enviado_por = auth.uid());

DROP POLICY IF EXISTS vp_recebiveis_select_access ON public.vp_recebiveis;
DROP POLICY IF EXISTS vp_recebiveis_insert_access ON public.vp_recebiveis;
DROP POLICY IF EXISTS vp_recebiveis_update_access ON public.vp_recebiveis;
CREATE POLICY vp_recebiveis_select_access ON public.vp_recebiveis FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','visualizar'));
CREATE POLICY vp_recebiveis_insert_access ON public.vp_recebiveis FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar')) AND criado_por = auth.uid());
CREATE POLICY vp_recebiveis_update_access ON public.vp_recebiveis FOR UPDATE TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar'))
WITH CHECK (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('contratos','editar'));

-- Precificação.
ALTER TABLE public.vp_precificacoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vp_precificacoes_select_access ON public.vp_precificacoes;
DROP POLICY IF EXISTS vp_precificacoes_insert_access ON public.vp_precificacoes;
DROP POLICY IF EXISTS vp_precificacoes_update_access ON public.vp_precificacoes;
CREATE POLICY vp_precificacoes_select_access ON public.vp_precificacoes FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('precificacao','visualizar'));
CREATE POLICY vp_precificacoes_insert_access ON public.vp_precificacoes FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('precificacao','editar')) AND criado_por = auth.uid());
CREATE POLICY vp_precificacoes_update_access ON public.vp_precificacoes FOR UPDATE TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('precificacao','editar'))
WITH CHECK (public.vp_is_admin() OR public.vp_is_active_vice_president() OR public.vp_tem_permissao('precificacao','editar'));

-- Eventos e seus itens, vendas e snapshots documentais.
ALTER TABLE public.vp_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_eventos_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_eventos_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vp_eventos_vendas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vp_eventos_select_access ON public.vp_eventos;
DROP POLICY IF EXISTS vp_eventos_insert_access ON public.vp_eventos;
DROP POLICY IF EXISTS vp_eventos_update_access ON public.vp_eventos;
CREATE POLICY vp_eventos_select_access ON public.vp_eventos FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','visualizar'));
CREATE POLICY vp_eventos_insert_access ON public.vp_eventos FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','cadastrar')) AND criado_por = auth.uid());
CREATE POLICY vp_eventos_update_access ON public.vp_eventos FOR UPDATE TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','editar'))
WITH CHECK (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','editar'));

DROP POLICY IF EXISTS vp_eventos_documentos_select_access ON public.vp_eventos_documentos;
DROP POLICY IF EXISTS vp_eventos_documentos_insert_access ON public.vp_eventos_documentos;
CREATE POLICY vp_eventos_documentos_select_access ON public.vp_eventos_documentos FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','visualizar'));
CREATE POLICY vp_eventos_documentos_insert_access ON public.vp_eventos_documentos FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','cadastrar')) AND criado_por = auth.uid());

DROP POLICY IF EXISTS vp_eventos_itens_select_access ON public.vp_eventos_itens;
DROP POLICY IF EXISTS vp_eventos_itens_insert_access ON public.vp_eventos_itens;
DROP POLICY IF EXISTS vp_eventos_itens_update_access ON public.vp_eventos_itens;
CREATE POLICY vp_eventos_itens_select_access ON public.vp_eventos_itens FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','visualizar'));
CREATE POLICY vp_eventos_itens_insert_access ON public.vp_eventos_itens FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','cadastrar')) AND criado_por = auth.uid());
CREATE POLICY vp_eventos_itens_update_access ON public.vp_eventos_itens FOR UPDATE TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','editar'))
WITH CHECK (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','editar'));

DROP POLICY IF EXISTS vp_eventos_vendas_select_access ON public.vp_eventos_vendas;
DROP POLICY IF EXISTS vp_eventos_vendas_insert_access ON public.vp_eventos_vendas;
CREATE POLICY vp_eventos_vendas_select_access ON public.vp_eventos_vendas FOR SELECT TO authenticated
USING (public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','visualizar'));
CREATE POLICY vp_eventos_vendas_insert_access ON public.vp_eventos_vendas FOR INSERT TO authenticated
WITH CHECK ((public.vp_is_admin() OR public.vp_is_active_vice_president() OR vp_tem_permissao('eventos','cadastrar')) AND criado_por = auth.uid());

-- Agenda: alinhar a proteção do banco às permissões usadas pela API.
DROP POLICY IF EXISTS vp_agenda_eventos_permission_select ON public.vp_agenda_eventos;
DROP POLICY IF EXISTS vp_agenda_eventos_permission_insert ON public.vp_agenda_eventos;
DROP POLICY IF EXISTS vp_agenda_eventos_permission_update ON public.vp_agenda_eventos;
CREATE POLICY vp_agenda_eventos_permission_select ON public.vp_agenda_eventos FOR SELECT TO authenticated
USING (vp_tem_permissao('agenda','visualizar'));
CREATE POLICY vp_agenda_eventos_permission_insert ON public.vp_agenda_eventos FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('agenda','cadastrar') AND criado_por = auth.uid()::text AND atualizado_por = auth.uid()::text);
CREATE POLICY vp_agenda_eventos_permission_update ON public.vp_agenda_eventos FOR UPDATE TO authenticated
USING (vp_tem_permissao('agenda','editar'))
WITH CHECK (vp_tem_permissao('agenda','editar') AND atualizado_por = auth.uid()::text);

-- Planejamento departamental: acesso conforme permissões do módulo, mantendo trilha de auditoria.
DROP POLICY IF EXISTS vp_plan_dep_permission_select ON public.vp_planejamentos_departamentais;
DROP POLICY IF EXISTS vp_plan_dep_permission_insert ON public.vp_planejamentos_departamentais;
DROP POLICY IF EXISTS vp_plan_dep_permission_update ON public.vp_planejamentos_departamentais;
CREATE POLICY vp_plan_dep_permission_select ON public.vp_planejamentos_departamentais FOR SELECT TO authenticated
USING (vp_tem_permissao('planejamento_departamental','visualizar'));
CREATE POLICY vp_plan_dep_permission_insert ON public.vp_planejamentos_departamentais FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('planejamento_departamental','cadastrar') AND criado_por = auth.uid());
CREATE POLICY vp_plan_dep_permission_update ON public.vp_planejamentos_departamentais FOR UPDATE TO authenticated
USING (vp_tem_permissao('planejamento_departamental','editar'))
WITH CHECK (vp_tem_permissao('planejamento_departamental','editar') AND atualizado_por = auth.uid());

DROP POLICY IF EXISTS vp_plan_dep_items_permission_select ON public.vp_planejamento_departamental_itens;
DROP POLICY IF EXISTS vp_plan_dep_items_permission_insert ON public.vp_planejamento_departamental_itens;
DROP POLICY IF EXISTS vp_plan_dep_items_permission_update ON public.vp_planejamento_departamental_itens;
CREATE POLICY vp_plan_dep_items_permission_select ON public.vp_planejamento_departamental_itens FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND vp_tem_permissao('planejamento_departamental','visualizar')));
CREATE POLICY vp_plan_dep_items_permission_insert ON public.vp_planejamento_departamental_itens FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND vp_tem_permissao('planejamento_departamental','cadastrar')));
CREATE POLICY vp_plan_dep_items_permission_update ON public.vp_planejamento_departamental_itens FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND vp_tem_permissao('planejamento_departamental','editar')))
WITH CHECK (EXISTS (SELECT 1 FROM public.vp_planejamentos_departamentais p WHERE p.id = planejamento_id AND vp_tem_permissao('planejamento_departamental','editar')));

DROP POLICY IF EXISTS vp_plan_dep_history_permission_select ON public.vp_planejamento_departamental_historico;
DROP POLICY IF EXISTS vp_plan_dep_history_permission_insert ON public.vp_planejamento_departamental_historico;
CREATE POLICY vp_plan_dep_history_permission_select ON public.vp_planejamento_departamental_historico FOR SELECT TO authenticated
USING (vp_tem_permissao('planejamento_departamental','visualizar'));
CREATE POLICY vp_plan_dep_history_permission_insert ON public.vp_planejamento_departamental_historico FOR INSERT TO authenticated
WITH CHECK ((vp_tem_permissao('planejamento_departamental','cadastrar') OR vp_tem_permissao('planejamento_departamental','editar')) AND ator_user_id = auth.uid());

DROP POLICY IF EXISTS vp_plan_dep_realizados_permission_select ON public.vp_planejamento_departamental_realizados;
DROP POLICY IF EXISTS vp_plan_dep_realizados_permission_insert ON public.vp_planejamento_departamental_realizados;
CREATE POLICY vp_plan_dep_realizados_permission_select ON public.vp_planejamento_departamental_realizados FOR SELECT TO authenticated
USING (vp_tem_permissao('planejamento_departamental','visualizar'));
CREATE POLICY vp_plan_dep_realizados_permission_insert ON public.vp_planejamento_departamental_realizados FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('planejamento_departamental','editar') AND ator_user_id = auth.uid());

-- Riscos: a API admite permissões específicas, portanto o banco também deve respeitá-las.
DROP POLICY IF EXISTS vp_riscos_permission_select ON public.vp_riscos;
DROP POLICY IF EXISTS vp_riscos_permission_insert ON public.vp_riscos;
DROP POLICY IF EXISTS vp_riscos_permission_update ON public.vp_riscos;
CREATE POLICY vp_riscos_permission_select ON public.vp_riscos FOR SELECT TO authenticated
USING (vp_tem_permissao('riscos','visualizar'));
CREATE POLICY vp_riscos_permission_insert ON public.vp_riscos FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('riscos','cadastrar') AND criado_por = auth.uid()::text);
CREATE POLICY vp_riscos_permission_update ON public.vp_riscos FOR UPDATE TO authenticated
USING (vp_tem_permissao('riscos','editar'))
WITH CHECK (vp_tem_permissao('riscos','editar') AND atualizado_por = auth.uid()::text);

-- A tabela de lembretes é infraestrutura interna do cron; não deve ser acessível diretamente por sessões web.
ALTER TABLE public.vp_tarefa_lembretes_enviados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vp_tarefa_lembretes_enviados FROM PUBLIC, anonymous, authenticated;

-- Auditoria: permitir que os módulos registrem ações próprias, sempre identificando o autor autenticado.
DROP POLICY IF EXISTS vp_auditoria_insert ON public.vp_auditoria;
CREATE POLICY vp_auditoria_insert ON public.vp_auditoria FOR INSERT TO authenticated
WITH CHECK (vp_is_admin() AND (ator_user_id IS NULL OR ator_user_id = auth.uid()));

DROP POLICY IF EXISTS vp_auditoria_insert_contratos ON public.vp_auditoria;
CREATE POLICY vp_auditoria_insert_contratos ON public.vp_auditoria FOR INSERT TO authenticated
WITH CHECK (
  ator_user_id = auth.uid()
  AND entidade IN ('vp_contratos','vp_recebiveis')
  AND (vp_is_active_vice_president() OR vp_tem_permissao('contratos','editar'))
);
DROP POLICY IF EXISTS vp_auditoria_insert_eventos ON public.vp_auditoria;
CREATE POLICY vp_auditoria_insert_eventos ON public.vp_auditoria FOR INSERT TO authenticated
WITH CHECK (
  ator_user_id = auth.uid()
  AND entidade IN ('vp_eventos','vp_eventos_itens')
  AND (vp_is_active_vice_president() OR vp_tem_permissao('eventos','cadastrar') OR vp_tem_permissao('eventos','editar'))
);
DROP POLICY IF EXISTS vp_auditoria_insert_precificacao ON public.vp_auditoria;
CREATE POLICY vp_auditoria_insert_precificacao ON public.vp_auditoria FOR INSERT TO authenticated
WITH CHECK (
  ator_user_id = auth.uid()
  AND entidade = 'vp_precificacoes'
  AND (vp_is_active_vice_president() OR vp_tem_permissao('precificacao','editar'))
);
DROP POLICY IF EXISTS vp_auditoria_select_processos ON public.vp_auditoria;
CREATE POLICY vp_auditoria_select_processos ON public.vp_auditoria FOR SELECT TO authenticated
USING (entidade = 'vp_tarefas' AND vp_tem_permissao('processos','visualizar'));

-- O histórico financeiro não pode receber registros atribuídos a outro usuário.
DROP POLICY IF EXISTS vp_fin_hist_insert ON public.vp_financeiro_historico;
CREATE POLICY vp_fin_hist_insert ON public.vp_financeiro_historico FOR INSERT TO authenticated
WITH CHECK (
  ator_user_id = auth.uid()
  AND (vp_tem_permissao('financeiro','cadastrar') OR vp_tem_permissao('financeiro','editar') OR vp_tem_permissao('financeiro','conciliar'))
);
