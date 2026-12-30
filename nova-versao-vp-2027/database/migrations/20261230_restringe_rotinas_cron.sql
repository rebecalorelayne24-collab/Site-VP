-- Rotinas do cron podem consultar e reservar lembretes apenas pelo papel de serviço dedicado.
REVOKE EXECUTE ON FUNCTION public.vp_cron_listar_lembretes_tarefas() FROM PUBLIC, anonymous, authenticated;
REVOKE EXECUTE ON FUNCTION public.vp_cron_reservar_lembrete_tarefa(uuid, text, date, uuid, text) FROM PUBLIC, anonymous, authenticated;
REVOKE EXECUTE ON FUNCTION public.vp_cron_finalizar_lembrete_tarefa(uuid, text, date, uuid, boolean, text) FROM PUBLIC, anonymous, authenticated;

GRANT EXECUTE ON FUNCTION public.vp_cron_listar_lembretes_tarefas() TO vp_task_reminders;
GRANT EXECUTE ON FUNCTION public.vp_cron_reservar_lembrete_tarefa(uuid, text, date, uuid, text) TO vp_task_reminders;
GRANT EXECUTE ON FUNCTION public.vp_cron_finalizar_lembrete_tarefa(uuid, text, date, uuid, boolean, text) TO vp_task_reminders;
