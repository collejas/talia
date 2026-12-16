BEGIN;

LOCK TABLE public.personas, public.cuentas, public.oportunidades IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE public.personas DISABLE TRIGGER personas_proteger_autoria_crm;
ALTER TABLE public.cuentas DISABLE TRIGGER cuentas_proteger_autoria_crm;
ALTER TABLE public.oportunidades DISABLE TRIGGER oportunidades_proteger_autoria_crm;

UPDATE public.personas
SET creado_por_tipo = 'talia',
    creado_por_usuario_id = NULL
WHERE creado_por_tipo = 'desconocido'
  AND origen IN ('whatsapp', 'publicidad_whatsapp', 'webchat', 'correo', 'email');

UPDATE public.personas
SET creado_por_tipo = 'usuario_humano',
    creado_por_usuario_id = propietario_usuario_id
WHERE creado_por_tipo = 'desconocido'
  AND origen IN ('embudo_manual', 'inbox_promote_modal', 'manual', 'usuario')
  AND propietario_usuario_id IS NOT NULL;

UPDATE public.cuentas
SET creado_por_tipo = 'usuario_humano',
    creado_por_usuario_id = propietario_usuario_id
WHERE creado_por_tipo = 'desconocido'
  AND metadata->>'source' = 'personas_alta'
  AND propietario_usuario_id IS NOT NULL;

UPDATE public.cuentas
SET creado_por_tipo = 'talia',
    creado_por_usuario_id = NULL
WHERE creado_por_tipo = 'desconocido'
  AND metadata->>'source' = 'prospeccion_email_inbound';

UPDATE public.cuentas
SET creado_por_tipo = 'humano_externo',
    creado_por_usuario_id = NULL
WHERE creado_por_tipo = 'desconocido'
  AND metadata->>'source' = 'public_demo';

UPDATE public.oportunidades
SET creado_por_tipo = 'talia',
    creado_por_usuario_id = NULL
WHERE creado_por_tipo = 'desconocido'
  AND canal IN ('whatsapp', 'webchat', 'correo');

UPDATE public.oportunidades
SET creado_por_tipo = 'usuario_humano',
    creado_por_usuario_id = COALESCE(propietario_usuario_id, asignado_a_usuario_id)
WHERE creado_por_tipo = 'desconocido'
  AND canal = 'manual'
  AND COALESCE(propietario_usuario_id, asignado_a_usuario_id) IS NOT NULL;

ALTER TABLE public.personas ENABLE TRIGGER personas_proteger_autoria_crm;
ALTER TABLE public.cuentas ENABLE TRIGGER cuentas_proteger_autoria_crm;
ALTER TABLE public.oportunidades ENABLE TRIGGER oportunidades_proteger_autoria_crm;

COMMIT;
