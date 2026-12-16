BEGIN;

REVOKE ALL PRIVILEGES ON FUNCTION public.registrar_mensaje_webchat(text, text, text, text, jsonb, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_mensaje_webchat(text, text, text, text, jsonb, integer, jsonb) TO service_role;

COMMIT;
