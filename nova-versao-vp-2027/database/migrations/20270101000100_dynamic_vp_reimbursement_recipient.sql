-- Resolve the active Vice-President from the authenticated profile instead of hard-coding a user id or email.
CREATE OR REPLACE FUNCTION public.vp_vice_presidente_destinatario()
RETURNS TABLE(user_id uuid, email text, nome text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, public, neon_auth
AS $function$
  SELECT u.id, u.email::text, COALESCE(p.nome_exibicao, u.name)::text
  FROM neon_auth."user" u
  JOIN public.vp_perfis p ON p.user_id = u.id
  WHERE p.status = 'ativo'
    AND p.cargo = 'vice_presidente'
    AND COALESCE(u.banned, false) = false
    AND u.email IS NOT NULL
    AND btrim(u.email) <> ''
    AND (
      public.vp_tem_permissao('reembolsos', 'cadastrar')
      OR public.vp_tem_permissao('reembolsos', 'aprovar')
    )
  ORDER BY p.gestao_inicio DESC NULLS LAST, p.atualizado_em DESC
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.vp_vice_presidente_destinatario() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vp_vice_presidente_destinatario() TO authenticated;
