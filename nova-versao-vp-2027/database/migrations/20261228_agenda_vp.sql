-- Agenda central da Vice-Presidência: compromissos, eventos e prazos.
CREATE TABLE IF NOT EXISTS public.vp_agenda_eventos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 titulo text NOT NULL CHECK (length(trim(titulo)) BETWEEN 2 AND 180),
 descricao text NOT NULL DEFAULT '',
 categoria text NOT NULL DEFAULT 'compromisso' CHECK (categoria IN ('reuniao','prazo','evento','financeiro','contrato','compromisso','outro')),
 inicio timestamptz NOT NULL,
 fim timestamptz,
 dia_inteiro boolean NOT NULL DEFAULT false,
 local text NOT NULL DEFAULT '',
 responsavel text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'agendado' CHECK (status IN ('agendado','concluido','cancelado')),
 modulo_origem text NOT NULL DEFAULT 'agenda',
 registro_origem text,
 criado_por text NOT NULL,
 atualizado_por text NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now(),
 atualizado_em timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT vp_agenda_eventos_fim_check CHECK (fim IS NULL OR fim >= inicio)
);
CREATE INDEX IF NOT EXISTS vp_agenda_eventos_inicio_idx ON public.vp_agenda_eventos(inicio);
CREATE INDEX IF NOT EXISTS vp_agenda_eventos_status_idx ON public.vp_agenda_eventos(status, inicio);
ALTER TABLE public.vp_agenda_eventos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vp_agenda_eventos_admin ON public.vp_agenda_eventos;
CREATE POLICY vp_agenda_eventos_admin ON public.vp_agenda_eventos FOR ALL USING (public.vp_is_admin()) WITH CHECK (public.vp_is_admin());
