BEGIN;

-- Las RPC son invocadas por el backend con service role. Clasificar solo la fila nueva;
-- si la identidad de canal ya apunta a una persona, su autoría no se actualiza.
CREATE OR REPLACE FUNCTION public.registrar_mensaje_webchat(p_session_id text, p_author text, p_content text, p_response_id text DEFAULT NULL::text, p_metadata jsonb DEFAULT '{}'::jsonb, p_inactivity_hours integer DEFAULT NULL::integer, p_attachments jsonb DEFAULT '[]'::jsonb, p_organizacion_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(conversacion_id uuid, mensaje_id uuid, contacto_id uuid, persona_id uuid, organizacion_id uuid, conversacion_openai_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_persona_id uuid;
    v_conversacion_id uuid;
    v_mensaje_id uuid;
    v_direction text;
    v_estado text;
    v_now timestamptz := now();
    v_last_activity timestamptz;
    v_conv_openai text;
    v_hours integer := COALESCE(p_inactivity_hours, 24);
    v_minutes integer := GREATEST(1, v_hours * 60);
    v_tipo_contenido text := 'texto';
    v_org uuid := p_organizacion_id;
    v_persona_org uuid;
    v_metadata_clean jsonb := COALESCE(p_metadata, '{}'::jsonb);
    v_minutes_override_raw text;
    v_resolved_name text := 'Visitante Webchat';
BEGIN
    IF p_session_id IS NULL OR length(trim(p_session_id)) = 0 THEN
        RAISE EXCEPTION 'session_id requerido';
    END IF;

    v_minutes_override_raw := NULLIF(trim(v_metadata_clean->>'__inactivity_minutes'), '');
    IF v_minutes_override_raw IS NOT NULL AND v_minutes_override_raw ~ '^[0-9]+$' THEN
        v_minutes := GREATEST(1, v_minutes_override_raw::integer);
    END IF;
    v_metadata_clean := v_metadata_clean - '__inactivity_minutes';

    IF v_org IS NULL AND v_metadata_clean ? 'resolved_organizacion_id' THEN
        BEGIN
            v_org := NULLIF(v_metadata_clean->>'resolved_organizacion_id', '')::uuid;
        EXCEPTION
            WHEN invalid_text_representation THEN
                v_org := NULL;
        END;
    END IF;

    IF v_org IS NULL THEN
        BEGIN
            v_org := public.usuario_organizacion_id(auth.uid());
        EXCEPTION
            WHEN others THEN
                v_org := NULL;
        END;
    END IF;

    SELECT p.id, p.organizacion_id
      INTO v_persona_id, v_persona_org
      FROM public.identidades_canal ic
      JOIN public.personas p
        ON p.id = COALESCE(ic.persona_id, ic.contacto_id)
     WHERE ic.canal = 'webchat'
       AND ic.id_externo = p_session_id
       AND (v_org IS NULL OR p.organizacion_id = v_org)
     ORDER BY ic.creado_en DESC
     LIMIT 1;

    IF FOUND THEN
        v_org := COALESCE(v_org, v_persona_org);
    END IF;

    IF v_persona_id IS NULL THEN
        IF v_org IS NULL THEN
            RAISE EXCEPTION 'organizacion_id requerido (no se pudo inferir el tenant)'
                USING ERRCODE = '23514';
        END IF;

        INSERT INTO public.personas (
            organizacion_id,
            nombre,
            nombre_completo,
            codigo_contacto,
            estado,
            origen,
            metadata,
            persona_datos,
            captura_estado,
            creado_por_tipo,
            creado_por_usuario_id
        )
        VALUES (
            v_org,
            v_resolved_name,
            v_resolved_name,
            public.gen_codigo_contacto(v_org),
            'lead',
            'webchat',
            jsonb_build_object(
                'webchat_session_id', p_session_id,
                'source', 'webchat_runtime'
            ),
            jsonb_build_object(
                'session_id', p_session_id,
                'source', 'webchat_runtime'
            ),
            'incompleto',
            'talia',
            NULL
        )
        RETURNING id INTO v_persona_id;
    END IF;

    INSERT INTO public.identidades_canal (
        contacto_id,
        persona_id,
        canal,
        id_externo,
        metadatos,
        organizacion_id
    )
    VALUES (
        v_persona_id,
        v_persona_id,
        'webchat',
        p_session_id,
        v_metadata_clean,
        v_org
    )
    ON CONFLICT (canal, id_externo) DO UPDATE
    SET contacto_id = EXCLUDED.contacto_id,
        persona_id = EXCLUDED.persona_id,
        metadatos = EXCLUDED.metadatos,
        organizacion_id = EXCLUDED.organizacion_id;

    IF COALESCE(p_author, 'user') = 'user' THEN
        v_direction := 'entrante';
        v_estado := 'entregada';
    ELSE
        v_direction := 'saliente';
        v_estado := 'enviada';
    END IF;

    SELECT c.id, c.ultimo_mensaje_en, c.conversacion_openai_id
      INTO v_conversacion_id, v_last_activity, v_conv_openai
      FROM public.conversaciones AS c
     WHERE c.contacto_id = v_persona_id
       AND c.canal = 'webchat'
       AND c.estado <> 'cerrada'
       AND c.organizacion_id = v_org
     ORDER BY c.iniciada_en DESC
     LIMIT 1;

    IF FOUND THEN
        IF v_last_activity IS NULL OR v_last_activity < (v_now - make_interval(mins => v_minutes)) THEN
            v_conversacion_id := NULL;
        END IF;
    END IF;

    IF v_conversacion_id IS NULL THEN
        INSERT INTO public.conversaciones (
            contacto_id,
            canal,
            estado,
            iniciada_en,
            ultimo_mensaje_en,
            ultimo_entrante_en,
            organizacion_id,
            persona_id
        )
        VALUES (
            v_persona_id,
            'webchat',
            'abierta',
            v_now,
            v_now,
            CASE WHEN v_direction = 'entrante' THEN v_now ELSE NULL END,
            v_org,
            v_persona_id
        )
        RETURNING id INTO v_conversacion_id;
        v_conv_openai := NULL;
    END IF;

    IF jsonb_typeof(p_attachments) = 'array' AND jsonb_array_length(p_attachments) > 0 THEN
        IF COALESCE(trim(COALESCE(p_content, '')), '') = '' THEN
            v_tipo_contenido := 'medio';
        END IF;
    END IF;

    INSERT INTO public.mensajes (
        conversacion_id,
        direccion,
        tipo_contenido,
        texto,
        datos,
        estado,
        creado_en,
        cantidad_medios,
        organizacion_id
    )
    VALUES (
        v_conversacion_id,
        v_direction,
        v_tipo_contenido,
        p_content,
        jsonb_build_object(
            'session_id', p_session_id,
            'author', p_author,
            'attachments', COALESCE(p_attachments, '[]'::jsonb)
        ) || v_metadata_clean,
        v_estado,
        v_now,
        0,
        v_org
    )
    RETURNING id INTO v_mensaje_id;

    IF jsonb_typeof(p_attachments) = 'array' AND jsonb_array_length(p_attachments) > 0 THEN
        INSERT INTO public.adjuntos (
            mensaje_id,
            url,
            mime,
            tamano_bytes,
            proveedor_id,
            nombre,
            size_bytes,
            path
        )
        SELECT
            v_mensaje_id,
            NULLIF(elem->>'url', ''),
            NULLIF(elem->>'mime', ''),
            NULLIF(elem->>'size', '')::bigint,
            NULLIF(elem->>'provider_id', ''),
            NULLIF(elem->>'name', ''),
            NULLIF(elem->>'size', '')::bigint,
            NULLIF(elem->>'path', '')
        FROM jsonb_array_elements(p_attachments) AS elem;

        UPDATE public.mensajes
           SET cantidad_medios = (
               SELECT COUNT(*)
               FROM public.adjuntos
               WHERE public.adjuntos.mensaje_id = v_mensaje_id
           )
         WHERE id = v_mensaje_id;
    END IF;

    IF v_direction = 'saliente' THEN
        v_conv_openai := COALESCE(v_conv_openai, NULLIF((v_metadata_clean->>'openai_conversation_id'), ''));
        IF v_conv_openai IS NOT NULL AND position('conv' IN v_conv_openai) = 1 THEN
            UPDATE public.conversaciones AS c
               SET conversacion_openai_id = v_conv_openai
             WHERE c.id = v_conversacion_id;
        END IF;
    END IF;

    UPDATE public.conversaciones AS c
       SET ultimo_mensaje_en = v_now,
           ultimo_mensaje_id = v_mensaje_id,
           ultimo_entrante_en = CASE WHEN v_direction = 'entrante' THEN v_now ELSE ultimo_entrante_en END,
           ultimo_saliente_en = CASE WHEN v_direction = 'saliente' THEN v_now ELSE ultimo_saliente_en END,
           last_response_id = COALESCE(p_response_id, last_response_id),
           persona_id = COALESCE(c.persona_id, v_persona_id)
     WHERE c.id = v_conversacion_id
     RETURNING c.conversacion_openai_id INTO v_conv_openai;

    RETURN QUERY
    SELECT
        v_conversacion_id,
        v_mensaje_id,
        v_persona_id,
        v_persona_id,
        v_org,
        v_conv_openai;
END;
$function$;

CREATE OR REPLACE FUNCTION public.registrar_mensaje_whatsapp(p_direction text, p_whatsapp_id text DEFAULT NULL::text, p_phone_e164 text DEFAULT NULL::text, p_body text DEFAULT NULL::text, p_metadata jsonb DEFAULT '{}'::jsonb, p_message_sid text DEFAULT NULL::text, p_profile_name text DEFAULT NULL::text, p_conversation_id uuid DEFAULT NULL::uuid, p_contact_id uuid DEFAULT NULL::uuid, p_response_id text DEFAULT NULL::text, p_inactivity_hours integer DEFAULT 24, p_inactivity_minutes integer DEFAULT NULL::integer, p_attachments jsonb DEFAULT '[]'::jsonb, p_webhook_payload jsonb DEFAULT NULL::jsonb, p_organizacion_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(conversacion_id uuid, mensaje_id uuid, contacto_id uuid, conversacion_openai_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_contact_id uuid;
    v_conversacion_id uuid;
    v_mensaje_id uuid;
    v_now timestamptz := now();
    v_last_activity timestamptz;
    v_conv_openai text;
    v_hours integer := GREATEST(1, COALESCE(p_inactivity_hours, 24));
    v_minutes integer := GREATEST(1, COALESCE(p_inactivity_minutes, v_hours * 60));
    v_tipo_contenido text := 'texto';
    v_metadata jsonb := COALESCE(p_metadata, '{}'::jsonb);
    v_existing record;
    v_webhook_id uuid;
    v_org uuid := p_organizacion_id;
    v_tmp_persona uuid;
    v_tmp_org uuid;
    v_phone_digits text := regexp_replace(COALESCE(p_phone_e164, ''), '[^0-9]', '', 'g');
    v_phone_e164 text := NULL;
BEGIN
    IF v_org IS NULL AND v_metadata ? 'resolved_organizacion_id' THEN
        BEGIN
            v_org := NULLIF(v_metadata->>'resolved_organizacion_id', '')::uuid;
        EXCEPTION WHEN invalid_text_representation THEN
            v_org := NULL;
        END;
    END IF;

    IF v_org IS NOT NULL THEN
        PERFORM set_config('app.current_organizacion_id', v_org::text, true);
    ELSE
        PERFORM set_config('app.current_organizacion_id', '', true);
    END IF;

    IF p_webhook_payload IS NOT NULL THEN
        INSERT INTO public.webhooks_entrantes (canal, id_solicitud, carga, processed_ok, organizacion_id)
        VALUES (
            'whatsapp',
            COALESCE(NULLIF(p_message_sid, ''), NULLIF(p_whatsapp_id, ''), NULLIF(v_phone_e164, '')),
            p_webhook_payload,
            NULL,
            v_org
        )
        RETURNING id INTO v_webhook_id;
    END IF;

    IF p_direction NOT IN ('entrante', 'saliente') THEN
        RAISE EXCEPTION 'Dirección inválida %', p_direction;
    END IF;
    -- Los envíos salientes aceptados por Meta pueden registrarse sin conversation_id previa; la RPC resolverá la conversación técnica y Inbox la ocultará hasta la primera respuesta entrante.

    -- This lock covers both the persona lookup/creation and the open-conversation
    -- lookup/creation. It is transaction-scoped and tenant-specific.
    IF v_org IS NOT NULL OR v_phone_e164 IS NOT NULL OR NULLIF(p_whatsapp_id, '') IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(
            hashtext('whatsapp_identity_lock'),
            hashtext(
                concat_ws(
                    '|',
                    COALESCE(v_org::text, 'orgless'),
                    COALESCE(NULLIF(v_phone_e164, ''), NULLIF(p_whatsapp_id, ''))
                )
            )
        );
    END IF;


    IF p_message_sid IS NOT NULL THEN
        SELECT m.conversacion_id, m.id, c.contacto_id, c.conversacion_openai_id
          INTO v_existing
          FROM public.mensajes m
          JOIN public.conversaciones c ON c.id = m.conversacion_id
         WHERE m.twilio_message_sid = p_message_sid
           AND (v_org IS NULL OR c.organizacion_id = v_org)
         LIMIT 1;
        IF FOUND THEN
            RETURN QUERY SELECT v_existing.conversacion_id, v_existing.id, v_existing.contacto_id, v_existing.conversacion_openai_id;
            IF v_webhook_id IS NOT NULL THEN
                UPDATE public.webhooks_entrantes
                   SET processed_ok = TRUE,
                       error = NULL
                 WHERE id = v_webhook_id;
            END IF;
            RETURN;
        END IF;
    END IF;

    LOOP
        EXIT WHEN v_phone_digits = '' OR length(v_phone_digits) <= 13;
        IF v_phone_digits LIKE '521521%' THEN
            v_phone_digits := '521' || substr(v_phone_digits, 7);
            CONTINUE;
        END IF;
        IF v_phone_digits LIKE '52521%' THEN
            v_phone_digits := '521' || substr(v_phone_digits, 6);
            CONTINUE;
        END IF;
        EXIT;
    END LOOP;
    IF v_phone_digits <> '' THEN
        v_phone_e164 := '+' || v_phone_digits;
    END IF;

    IF p_contact_id IS NOT NULL THEN
        SELECT id, organizacion_id INTO v_tmp_persona, v_tmp_org
          FROM public.personas
         WHERE id = p_contact_id
           AND (v_org IS NULL OR organizacion_id = v_org);
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Persona % no existe', p_contact_id;
        END IF;
        v_contact_id := v_tmp_persona;
        IF v_tmp_org IS NOT NULL THEN
            v_org := v_tmp_org;
            PERFORM set_config('app.current_organizacion_id', v_org::text, true);
        END IF;
    END IF;

    IF p_conversation_id IS NOT NULL THEN
        SELECT c.id, c.contacto_id, c.conversacion_openai_id, c.ultimo_mensaje_en
          INTO v_conversacion_id, v_contact_id, v_conv_openai, v_last_activity
          FROM public.conversaciones c
         WHERE c.id = p_conversation_id
           AND c.canal = 'whatsapp'
           AND (v_org IS NULL OR c.organizacion_id = v_org)
         LIMIT 1;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'La conversación % no pertenece al canal WhatsApp', p_conversation_id;
        END IF;
        IF p_contact_id IS NOT NULL AND v_contact_id <> p_contact_id THEN
            RAISE EXCEPTION 'La persona % no coincide con la conversación %', p_contact_id, p_conversation_id;
        END IF;
        IF v_org IS NULL AND v_contact_id IS NOT NULL THEN
            SELECT organizacion_id INTO v_tmp_org
              FROM public.personas
             WHERE id = v_contact_id;
            IF v_tmp_org IS NOT NULL THEN
                v_org := v_tmp_org;
                PERFORM set_config('app.current_organizacion_id', v_org::text, true);
            END IF;
        END IF;
    END IF;

    IF v_contact_id IS NULL AND COALESCE(p_whatsapp_id, '') <> '' THEN
        SELECT ic.contacto_id, p.organizacion_id
          INTO v_tmp_persona, v_tmp_org
          FROM public.identidades_canal ic
          JOIN public.personas p ON p.id = ic.contacto_id
         WHERE ic.canal = 'whatsapp'
           AND ic.id_externo = p_whatsapp_id
           AND (v_org IS NULL OR p.organizacion_id = v_org)
         LIMIT 1;
        IF FOUND THEN
            v_contact_id := v_tmp_persona;
            IF v_tmp_org IS NOT NULL THEN
                v_org := v_tmp_org;
                PERFORM set_config('app.current_organizacion_id', v_org::text, true);
            END IF;
        END IF;
    END IF;

    IF v_contact_id IS NULL AND COALESCE(p_phone_e164, '') <> '' THEN
        SELECT id, organizacion_id
          INTO v_tmp_persona, v_tmp_org
          FROM public.personas
         WHERE regexp_replace(COALESCE(telefono_principal_e164, ''), '[^0-9]', '', 'g') = v_phone_digits
           AND (v_org IS NULL OR organizacion_id = v_org)
         LIMIT 1;
        IF FOUND THEN
            v_contact_id := v_tmp_persona;
            IF v_tmp_org IS NOT NULL THEN
                v_org := v_tmp_org;
                PERFORM set_config('app.current_organizacion_id', v_org::text, true);
            END IF;
        END IF;
    END IF;

    IF v_contact_id IS NULL THEN
        IF v_org IS NULL THEN
            RAISE EXCEPTION 'organizacion_id requerido (no se pudo inferir el tenant)'
                USING ERRCODE = '23514';
        END IF;
        INSERT INTO public.personas (
            nombre,
            telefono_principal_e164,
            telefono_principal_tipo_linea,
            telefono_movil_1_e164,
            telefono_movil_1_tipo_linea,
            origen,
            metadata,
            organizacion_id,
            creado_por_tipo,
            creado_por_usuario_id
        )
        VALUES (
            'Visitante WhatsApp',
            NULLIF(v_phone_e164, ''),
            'movil',
            NULLIF(v_phone_e164, ''),
            'movil',
            'whatsapp',
            jsonb_build_object('wa_id', p_whatsapp_id, 'profile_name', p_profile_name, 'tipo_linea', 'movil'),
            v_org,
            'talia',
            NULL
        )
        RETURNING id INTO v_contact_id;
    END IF;

    IF COALESCE(p_whatsapp_id, '') <> '' THEN
        INSERT INTO public.identidades_canal (contacto_id, canal, id_externo, metadatos, organizacion_id)
        VALUES (
            v_contact_id,
            'whatsapp',
            p_whatsapp_id,
            jsonb_build_object('telefono', v_phone_e164, 'profile_name', p_profile_name),
            v_org
        )
        ON CONFLICT (canal, id_externo) DO UPDATE
        SET contacto_id = EXCLUDED.contacto_id,
            metadatos = EXCLUDED.metadatos,
            organizacion_id = EXCLUDED.organizacion_id;
    END IF;

    IF v_conversacion_id IS NULL THEN
        SELECT c.id, c.ultimo_mensaje_en, c.conversacion_openai_id
          INTO v_conversacion_id, v_last_activity, v_conv_openai
          FROM public.conversaciones c
         WHERE c.contacto_id = v_contact_id
           AND c.canal = 'whatsapp'
           AND c.estado <> 'cerrada'
           AND (v_org IS NULL OR c.organizacion_id = v_org)
         ORDER BY c.iniciada_en DESC
         LIMIT 1;
    END IF;
    -- An open conversation is reusable regardless of idle time. A new\n    -- conversation is created only after the previous one is explicitly closed.
    IF v_conversacion_id IS NULL THEN
        INSERT INTO public.conversaciones (
            contacto_id,
            canal,
            estado,
            iniciada_en,
            ultimo_mensaje_en,
            ultimo_entrante_en
        )
        VALUES (
            v_contact_id,
            'whatsapp',
            'abierta',
            v_now,
            v_now,
            CASE WHEN p_direction = 'entrante' THEN v_now ELSE NULL END
        )
        RETURNING id INTO v_conversacion_id;
        v_conv_openai := NULL;
    END IF;

    IF jsonb_typeof(p_attachments) = 'array' AND jsonb_array_length(p_attachments) > 0 THEN
        IF COALESCE(trim(COALESCE(p_body, '')), '') = '' THEN
            v_tipo_contenido := 'medio';
        END IF;
        v_metadata := v_metadata || jsonb_build_object('attachments', p_attachments);
    END IF;

    INSERT INTO public.mensajes (
        conversacion_id,
        direccion,
        tipo_contenido,
        texto,
        datos,
        proveedor_mensaje_id,
        estado,
        creado_en,
        twilio_message_sid,
        cantidad_medios
    ) VALUES (
        v_conversacion_id,
        p_direction,
        v_tipo_contenido,
        NULLIF(p_body, ''),
        v_metadata,
        p_message_sid,
        CASE WHEN p_direction = 'entrante' THEN 'entregada' ELSE 'enviada' END,
        v_now,
        p_message_sid,
        CASE WHEN jsonb_typeof(p_attachments) = 'array' THEN jsonb_array_length(p_attachments) ELSE 0 END
    )
    RETURNING id INTO v_mensaje_id;

    IF p_direction = 'saliente' THEN
        IF v_metadata ? 'openai_conversation_id' THEN
            v_conv_openai := NULLIF(v_metadata->>'openai_conversation_id', '');
        END IF;
        UPDATE public.conversaciones
           SET conversacion_openai_id = COALESCE(v_conv_openai, public.conversaciones.conversacion_openai_id)
         WHERE id = v_conversacion_id;
    END IF;

    UPDATE public.conversaciones
       SET ultimo_mensaje_en = v_now,
           ultimo_mensaje_id = v_mensaje_id,
           ultimo_entrante_en = CASE WHEN p_direction = 'entrante' THEN v_now ELSE public.conversaciones.ultimo_entrante_en END,
           ultimo_saliente_en = CASE WHEN p_direction = 'saliente' THEN v_now ELSE public.conversaciones.ultimo_saliente_en END,
           last_response_id = COALESCE(p_response_id, public.conversaciones.last_response_id)
     WHERE id = v_conversacion_id
     RETURNING public.conversaciones.conversacion_openai_id INTO v_conv_openai;

    RETURN QUERY SELECT v_conversacion_id, v_mensaje_id, v_contact_id, v_conv_openai;

    IF v_webhook_id IS NOT NULL THEN
        UPDATE public.webhooks_entrantes
           SET processed_ok = TRUE,
               error = NULL
         WHERE id = v_webhook_id;
    END IF;

    RETURN;
EXCEPTION
    WHEN OTHERS THEN
        IF v_webhook_id IS NOT NULL THEN
            UPDATE public.webhooks_entrantes
               SET processed_ok = FALSE,
                   error = left(SQLERRM, 500)
             WHERE id = v_webhook_id;
        END IF;
        RAISE;
END;
$function$;

COMMIT;

