-- Allow reimbursement notifications to target the active Vice-President, not a fixed user id.
DROP POLICY IF EXISTS vp_notificacoes_insert_for_vp ON public.vp_notificacoes;

CREATE POLICY vp_notificacoes_insert_for_vp
ON public.vp_notificacoes
FOR INSERT
TO authenticated
WITH CHECK (
  public.vp_tem_permissao('reembolsos', 'cadastrar')
  AND EXISTS (
    SELECT 1
    FROM public.vp_perfis p
    WHERE p.user_id = vp_notificacoes.destinatario_user_id
      AND p.status = 'ativo'
      AND p.cargo = 'vice_presidente'
  )
);
