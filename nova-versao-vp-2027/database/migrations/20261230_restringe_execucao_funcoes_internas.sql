-- Restringe a execução anônima de funções SECURITY DEFINER que retornam dados internos.
REVOKE EXECUTE ON FUNCTION public.vp_admin_list_users() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.vp_admin_list_users() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.vp_processos_destinatarios(uuid[], boolean) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.vp_processos_destinatarios(uuid[], boolean) TO authenticated;

-- Função usada exclusivamente por trigger de validação de reembolsos.
REVOKE EXECUTE ON FUNCTION public.vp_reembolso_validar_alteracao() FROM PUBLIC, anonymous;

-- Helpers de contexto de perfil são usados pelas políticas RLS da aplicação autenticada.
REVOKE EXECUTE ON FUNCTION public.vp_is_active_member() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.vp_is_active_member() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.vp_is_active_vice_president() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.vp_is_active_vice_president() TO authenticated;
