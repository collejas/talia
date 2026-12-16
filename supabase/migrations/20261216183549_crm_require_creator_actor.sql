BEGIN;

-- Toda alta nueva requiere actor; auth.uid() identifica de forma confiable al usuario.
-- Los procesos internos deben declarar Talia o humano externo explícitamente.
CREATE OR REPLACE FUNCTION public.proteger_autoria_crm()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_actor uuid := auth.uid();
    v_internal_creator text := NULLIF(current_setting('app.crm_creator_type', true), '');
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
    ELSIF v_internal_creator IN ('talia', 'humano_externo') THEN
        NEW.creado_por_tipo := v_internal_creator;
        NEW.creado_por_usuario_id := NULL;
    ELSIF NEW.creado_por_tipo IS NULL OR NEW.creado_por_tipo = 'desconocido' THEN
        RAISE EXCEPTION 'crm_creator_required'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$function$;

-- La cuenta generada por la conversión automatizada tiene autoría propia.
-- El contexto Talia para reconstruir una persona legacy se limita a esa inserción.
CREATE OR REPLACE FUNCTION public.ensure_cliente_from_oportunidad(p_oportunidad_id uuid)
 RETURNS clientes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_op public.oportunidades%ROWTYPE;
    v_contact public.contactos%ROWTYPE;
    v_cliente public.clientes%ROWTYPE;
    v_categoria text;
    v_cuenta_id uuid;
    v_nombre_cuenta text;
    v_metadata jsonb;
    v_previous_creator_type text;
BEGIN
    SELECT o.*
      INTO v_op
      FROM public.oportunidades o
     WHERE o.id = p_oportunidad_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'oportunidad_no_encontrada';
    END IF;

    SELECT lower(coalesce(ep.categoria, ''))
      INTO v_categoria
      FROM public.etapas_pipeline ep
     WHERE ep.id = v_op.etapa_id
       AND ep.organizacion_id = v_op.organizacion_id;

    IF coalesce(v_categoria, '') <> 'ganada'
       AND lower(coalesce(v_op.estado, '')) <> 'ganada' THEN
        RETURN NULL;
    END IF;

    IF v_op.contacto_principal_id IS NULL THEN
        RAISE EXCEPTION 'oportunidad_sin_contacto_principal';
    END IF;

    SELECT c.*
      INTO v_contact
      FROM public.contactos c
     WHERE c.id = v_op.contacto_principal_id
       AND c.organizacion_id = v_op.organizacion_id;

    IF NOT FOUND THEN
        -- Older CRM rows can retain the contact UUID after the contact row was
        -- removed. Recover the minimum identity from the opportunity snapshot
        -- before creating the client, preserving the original UUID.
        v_previous_creator_type := current_setting('app.crm_creator_type', true);
        PERFORM set_config('app.crm_creator_type', 'talia', true);

        INSERT INTO public.contactos (
            id,
            organizacion_id,
            nombre_completo,
            company_name,
            estado,
            captura_estado,
            contacto_datos,
            persona_datos
        ) VALUES (
            v_op.contacto_principal_id,
            v_op.organizacion_id,
            coalesce(nullif(btrim(v_op.contacto_nombre), ''), nullif(btrim(v_op.titulo), ''), 'Contacto recuperado'),
            nullif(btrim(v_op.metadata ->> 'contacto_empresa'), ''),
            'lead',
            'incompleto',
            jsonb_build_object(
                'recovered_from_won_opportunity', v_op.id,
                'recovery_note', 'Identidad mínima reconstruida desde el snapshot de la oportunidad.'
            ),
            '{}'::jsonb
        )
        RETURNING * INTO v_contact;
        PERFORM set_config('app.crm_creator_type', COALESCE(v_previous_creator_type, ''), true);
    END IF;

    -- Repair legacy opportunities without an account before creating the client.
    v_cuenta_id := v_op.cuenta_id;
    IF v_cuenta_id IS NULL THEN
        v_nombre_cuenta := coalesce(
            nullif(btrim(v_contact.company_name), ''),
            nullif(btrim(v_op.titulo), ''),
            nullif(btrim(v_contact.nombre_completo), ''),
            'Cuenta generada desde oportunidad ganada'
        );

        INSERT INTO public.cuentas (
            organizacion_id,
            nombre,
            telefono,
            correo,
            metadata,
            creado_por_tipo,
            creado_por_usuario_id
        ) VALUES (
            v_op.organizacion_id,
            v_nombre_cuenta,
            v_contact.telefono_e164,
            v_contact.correo,
            jsonb_build_object(
                'auto_created_from_won_opportunity', v_op.id
            ),
            'talia',
            NULL
        )
        RETURNING id INTO v_cuenta_id;

        UPDATE public.oportunidades
           SET cuenta_id = v_cuenta_id,
               actualizado_en = now()
         WHERE id = v_op.id
           AND organizacion_id = v_op.organizacion_id;
    END IF;

    SELECT c.*
      INTO v_cliente
      FROM public.clientes c
     WHERE c.organizacion_id = v_op.organizacion_id
       AND c.oportunidad_id = v_op.id
     LIMIT 1
     FOR UPDATE;

    IF FOUND THEN
        RETURN v_cliente;
    END IF;

    v_metadata := coalesce(v_op.metadata, '{}'::jsonb) || jsonb_build_object(
        'oportunidad_id', v_op.id,
        'oportunidad_estado', v_op.estado,
        'conversion_source', 'oportunidad_ganada_automatica'
    );

    INSERT INTO public.clientes (
        contacto_id,
        persona_id,
        oportunidad_id,
        cuenta_id,
        organizacion_id,
        etapa_id,
        monto_estimado,
        moneda,
        fuente,
        metadatos,
        ganado_en
    ) VALUES (
        v_op.contacto_principal_id,
        v_op.contacto_principal_id,
        v_op.id,
        v_cuenta_id,
        v_op.organizacion_id,
        v_op.etapa_id,
        v_op.monto_estimado,
        coalesce(v_op.moneda, 'MXN'),
        coalesce(v_op.metadata ->> 'fuente', v_op.metadata ->> 'origen', 'pipeline'),
        v_metadata,
        coalesce(v_op.cerrado_en, now())
    )
    ON CONFLICT (contacto_id) DO UPDATE
       SET oportunidad_id = excluded.oportunidad_id,
           cuenta_id = excluded.cuenta_id,
           organizacion_id = excluded.organizacion_id,
           etapa_id = excluded.etapa_id,
           monto_estimado = coalesce(excluded.monto_estimado, public.clientes.monto_estimado),
           moneda = coalesce(excluded.moneda, public.clientes.moneda),
           fuente = coalesce(excluded.fuente, public.clientes.fuente),
           metadatos = public.clientes.metadatos || excluded.metadatos,
           ganado_en = coalesce(public.clientes.ganado_en, excluded.ganado_en),
           actualizado_en = now()
    RETURNING * INTO v_cliente;

    RETURN v_cliente;
END;
$function$;

COMMIT;
