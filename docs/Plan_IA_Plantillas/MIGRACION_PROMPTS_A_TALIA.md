# Migración de prompts de OpenAI a Talia

## Estado de implementación — 5 de diciembre de 2026

- La migración `20281003_000000_migrate_prospeccion_ai_prompts_to_talia.sql` se aplicó en Supabase con MCP.
- Se verificaron las filas activas de correo y WhatsApp: modelo `gpt-5.1-2025-11-13`, versión local `1` e instrucciones iniciales de 5,784 y 3,633 caracteres, respectivamente.
- Los IDs/versiones antiguos (`correo` 8 y `whatsapp` 6) permanecen en la configuración como referencia histórica; las generaciones nuevas no los usan.
- El código de backend y panel todavía requiere despliegue. La migración de base de datos por sí sola no activa el nuevo flujo.
- La prospección WhatsApp tiene seis perfiles dedicados. Digitalenfa, Pui-Geoactiv y Sinergia Lidera usan el fallback local de atención; Pui-Geoactiv y Sinergia se recuperaron de respuestas históricas coincidentes. Los perfiles de prospección de 5CC y Gran Peñón continúan documentados como reconstruidos, no idénticos verificados.
- Las instrucciones iniciales de plantillas se tomaron de los documentos base del repositorio. No se pudo comparar su igualdad exacta con los prompts reutilizables retirados.

## Alcance

La generación asistida de plantillas de correo y WhatsApp usará instrucciones almacenadas en la configuración de Talia y enviadas directamente a Responses API. El modelo y la versión local se configuran en la misma pantalla administrativa.

Las conversaciones de prospección de WhatsApp usarán los perfiles locales versionados por organización que ya existen en `backend/app/assistants/whatsapp_profiles/`. Si una organización no tiene el perfil configurado, el backend debe detener ese flujo con un error claro y no intentar llamar al objeto `pmpt_` retirado.

## Persistencia

La tabla central `prospeccion_plantilla_ai_prompt_config` mantiene una fila por canal. Se agregan columnas explícitas para `instrucciones`, `modelo` y `version_app`. Los campos históricos `prompt_id` y `prompt_version` se conservan para no alterar auditorías anteriores; ya no se envían a OpenAI.

Las instrucciones iniciales de correo y WhatsApp se copian de los documentos base existentes en `docs/Plan_IA_Plantillas/Promps_plantillas/`. Los cambios posteriores se editan en Talia y quedan centralizados para todas las organizaciones.

## API y permisos

La configuración de plantillas solo se consulta o modifica desde el tenant maestro y requiere `settings.manage`. La generación conserva el aislamiento de datos de la organización autenticada para campaña, variables, contexto y auditoría.

## Llamadas a OpenAI

Cada solicitud envía el modelo, las instrucciones locales, la solicitud del usuario y el esquema JSON estructurado. Las conversaciones de WhatsApp usan el modelo, las instrucciones y herramientas de su perfil local. No se envían objetos `prompt` con IDs `pmpt_` en estos dos flujos.

## Límite de equivalencia

Los objetos de prompts reutilizables ya no se pueden leer desde la API. El contenido local documentado es la base disponible para las plantillas. Los perfiles de WhatsApp previamente reconstruidos desde documentación quedan marcados como reconstruidos; la migración no afirma que sean idénticos a una versión publicada inaccesible.
