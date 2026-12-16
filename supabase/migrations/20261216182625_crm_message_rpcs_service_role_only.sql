BEGIN;

REVOKE ALL PRIVILEGES ON FUNCTION public.registrar_mensaje_webchat(text, text, text, text, jsonb, integer, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_mensaje_webchat(text, text, text, text, jsonb, integer, jsonb, uuid) TO service_role;

REVOKE ALL PRIVILEGES ON FUNCTION public.registrar_mensaje_whatsapp(text, text, text, text, jsonb, text, text, uuid, uuid, text, integer, integer, jsonb, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_mensaje_whatsapp(text, text, text, text, jsonb, text, text, uuid, uuid, text, integer, integer, jsonb, jsonb, uuid) TO service_role;

COMMIT;
