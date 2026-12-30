-- Complementos da auditoria: privilégio mínimo e integridade de autoria.

-- Contas, categorias, fundos e linhas de extrato não precisam de exclusão direta pelo cliente.
DROP POLICY IF EXISTS vp_fin_categorias_write ON public.vp_categorias_financeiras;
DROP POLICY IF EXISTS vp_fin_categorias_insert ON public.vp_categorias_financeiras;
DROP POLICY IF EXISTS vp_fin_categorias_update ON public.vp_categorias_financeiras;
CREATE POLICY vp_fin_categorias_insert ON public.vp_categorias_financeiras FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('financeiro','editar'));
CREATE POLICY vp_fin_categorias_update ON public.vp_categorias_financeiras FOR UPDATE TO authenticated
USING (vp_tem_permissao('financeiro','editar')) WITH CHECK (vp_tem_permissao('financeiro','editar'));

DROP POLICY IF EXISTS vp_fin_contas_write ON public.vp_contas_bancarias;
DROP POLICY IF EXISTS vp_fin_contas_insert ON public.vp_contas_bancarias;
DROP POLICY IF EXISTS vp_fin_contas_update ON public.vp_contas_bancarias;
CREATE POLICY vp_fin_contas_insert ON public.vp_contas_bancarias FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('financeiro','editar'));
CREATE POLICY vp_fin_contas_update ON public.vp_contas_bancarias FOR UPDATE TO authenticated
USING (vp_tem_permissao('financeiro','editar')) WITH CHECK (vp_tem_permissao('financeiro','editar'));

DROP POLICY IF EXISTS vp_fin_fundos_write ON public.vp_fundos;
DROP POLICY IF EXISTS vp_fin_fundos_insert ON public.vp_fundos;
DROP POLICY IF EXISTS vp_fin_fundos_update ON public.vp_fundos;
CREATE POLICY vp_fin_fundos_insert ON public.vp_fundos FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('financeiro','editar'));
CREATE POLICY vp_fin_fundos_update ON public.vp_fundos FOR UPDATE TO authenticated
USING (vp_tem_permissao('financeiro','editar')) WITH CHECK (vp_tem_permissao('financeiro','editar'));

DROP POLICY IF EXISTS vp_fin_linhas_write ON public.vp_linhas_extrato;
DROP POLICY IF EXISTS vp_fin_linhas_insert ON public.vp_linhas_extrato;
DROP POLICY IF EXISTS vp_fin_linhas_update ON public.vp_linhas_extrato;
CREATE POLICY vp_fin_linhas_insert ON public.vp_linhas_extrato FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('financeiro','cadastrar') OR vp_tem_permissao('financeiro','editar'));
CREATE POLICY vp_fin_linhas_update ON public.vp_linhas_extrato FOR UPDATE TO authenticated
USING (vp_tem_permissao('financeiro','cadastrar') OR vp_tem_permissao('financeiro','editar'))
WITH CHECK (vp_tem_permissao('financeiro','cadastrar') OR vp_tem_permissao('financeiro','editar'));

DROP POLICY IF EXISTS vp_fin_destinacoes_write ON public.vp_fundo_destinacoes;
DROP POLICY IF EXISTS vp_fin_destinacoes_insert ON public.vp_fundo_destinacoes;
CREATE POLICY vp_fin_destinacoes_insert ON public.vp_fundo_destinacoes FOR INSERT TO authenticated
WITH CHECK (vp_tem_permissao('financeiro','editar') AND registrado_por = auth.uid());

-- A API do módulo Academia deve atender somente integrantes ativas.
DROP POLICY IF EXISTS vp_academia_conteudos_ativos ON public.vp_academia_conteudos;
CREATE POLICY vp_academia_conteudos_ativos ON public.vp_academia_conteudos FOR SELECT TO authenticated
USING (ativo = true AND vp_is_active_member());
DROP POLICY IF EXISTS vp_academia_progresso_owner ON public.vp_academia_progresso;
CREATE POLICY vp_academia_progresso_owner ON public.vp_academia_progresso FOR ALL TO authenticated
USING (integrante_user_id = auth.uid() AND vp_is_active_member())
WITH CHECK (integrante_user_id = auth.uid() AND vp_is_active_member());

-- Impedir que um usuário atribua a si mesmo o envio de documento de outra pessoa.
DROP POLICY IF EXISTS vp_reembolso_documentos_insert ON public.vp_reembolso_documentos;
CREATE POLICY vp_reembolso_documentos_insert ON public.vp_reembolso_documentos FOR INSERT TO authenticated
WITH CHECK (
  enviado_por = auth.uid()
  AND (vp_tem_permissao('reembolsos','cadastrar') OR vp_tem_permissao('reembolsos','editar'))
);

-- Eliminar permissões de exclusão direta que não são oferecidas pelas APIs dos módulos.
DROP POLICY IF EXISTS vp_agenda_eventos_admin ON public.vp_agenda_eventos;
DROP POLICY IF EXISTS vp_riscos_admin_all ON public.vp_riscos;
DROP POLICY IF EXISTS vp_plan_dep_write ON public.vp_planejamentos_departamentais;
DROP POLICY IF EXISTS vp_plan_dep_items_write ON public.vp_planejamento_departamental_itens;
DROP POLICY IF EXISTS vp_plan_dep_history_write ON public.vp_planejamento_departamental_historico;
DROP POLICY IF EXISTS vp_plan_dep_realizados_write ON public.vp_planejamento_departamental_realizados;
