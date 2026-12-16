BEGIN;

-- La autoría pertenece a la entidad canónica; contactos sigue siendo legado.
ALTER TABLE public.personas
    ADD COLUMN IF NOT EXISTS creado_por_tipo text NOT NULL DEFAULT 'desconocido',
    ADD COLUMN IF NOT EXISTS creado_por_usuario_id uuid;
ALTER TABLE public.cuentas
    ADD COLUMN IF NOT EXISTS creado_por_tipo text NOT NULL DEFAULT 'desconocido',
    ADD COLUMN IF NOT EXISTS creado_por_usuario_id uuid;
ALTER TABLE public.oportunidades
    ADD COLUMN IF NOT EXISTS creado_por_tipo text NOT NULL DEFAULT 'desconocido',
    ADD COLUMN IF NOT EXISTS creado_por_usuario_id uuid;

DO $$
DECLARE
    v_table text;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['personas', 'cuentas', 'oportunidades'] LOOP
        EXECUTE format(
            'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (creado_por_tipo IN (%L, %L, %L, %L))',
            v_table, v_table || '_creado_por_tipo_check',
            'usuario_humano', 'humano_externo', 'talia', 'desconocido'
        );
        EXECUTE format(
            'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK ((creado_por_tipo = %L AND creado_por_usuario_id IS NOT NULL) OR (creado_por_tipo <> %L AND creado_por_usuario_id IS NULL))',
            v_table, v_table || '_creador_consistente_check', 'usuario_humano', 'usuario_humano'
        );
        EXECUTE format(
            'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (organizacion_id, creado_por_usuario_id) REFERENCES public.usuarios (organizacion_id, id) ON DELETE RESTRICT',
            v_table, v_table || '_creador_usuario_org_fkey'
        );
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS %I ON public.%I (organizacion_id, creado_por_usuario_id) WHERE creado_por_usuario_id IS NOT NULL',
            v_table || '_creador_usuario_org_idx', v_table
        );
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.proteger_autoria_crm()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_actor uuid := auth.uid();
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.creado_por_tipo IS DISTINCT FROM OLD.creado_por_tipo
           OR NEW.creado_por_usuario_id IS DISTINCT FROM OLD.creado_por_usuario_id THEN
            RAISE EXCEPTION 'La autoría de un registro CRM es inmutable';
        END IF;
        RETURN NEW;
    END IF;

    -- Un JWT humano prevalece sobre cualquier valor enviado por el cliente.
    IF v_actor IS NOT NULL THEN
        NEW.creado_por_tipo := 'usuario_humano';
        NEW.creado_por_usuario_id := v_actor;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER personas_proteger_autoria_crm
    BEFORE INSERT OR UPDATE ON public.personas
    FOR EACH ROW EXECUTE FUNCTION public.proteger_autoria_crm();
CREATE TRIGGER cuentas_proteger_autoria_crm
    BEFORE INSERT OR UPDATE ON public.cuentas
    FOR EACH ROW EXECUTE FUNCTION public.proteger_autoria_crm();
CREATE TRIGGER oportunidades_proteger_autoria_crm
    BEFORE INSERT OR UPDATE ON public.oportunidades
    FOR EACH ROW EXECUTE FUNCTION public.proteger_autoria_crm();

-- Devuelve identidad canónica y etiqueta del creador para las filas del RPC
-- legado que solo expone contacto_id. El scope siempre queda limitado al tenant.
CREATE OR REPLACE FUNCTION public.panel_personas_creadores(
    p_organizacion_id uuid,
    p_ids uuid[]
) RETURNS TABLE (
    contacto_id uuid,
    persona_id uuid,
    creado_por_tipo text,
    creado_por_usuario_id uuid,
    creado_por_nombre text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        public._contacto_legacy_uuid(p.metadata, p.id) AS contacto_id,
        p.id AS persona_id,
        p.creado_por_tipo,
        p.creado_por_usuario_id,
        CASE p.creado_por_tipo
            WHEN 'talia' THEN 'Talia'
            WHEN 'humano_externo' THEN 'Humano externo'
            WHEN 'usuario_humano' THEN COALESCE(NULLIF(u.nombre_completo, ''), 'Usuario')
            ELSE 'Desconocido'
        END AS creado_por_nombre
    FROM public.personas p
    LEFT JOIN public.usuarios u
      ON u.id = p.creado_por_usuario_id
     AND u.organizacion_id = p.organizacion_id
    WHERE p.organizacion_id = p_organizacion_id
      AND public._contacto_legacy_uuid(p.metadata, p.id) = ANY(COALESCE(p_ids, ARRAY[]::uuid[]))
      AND (
          auth.role() = 'service_role'
          OR p_organizacion_id = public.usuario_organizacion_id(auth.uid())
          OR public.es_admin(auth.uid())
      );
$$;

REVOKE ALL ON FUNCTION public.panel_personas_creadores(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.panel_personas_creadores(uuid, uuid[]) TO authenticated, service_role;

COMMIT;
