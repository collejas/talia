# Perfiles de prompt administrados por Talia

## Alcance

Cada tenant tendrá perfiles propios de WhatsApp Atención, WhatsApp Prospección y Webchat. Talia generará un UUID interno por perfil y comenzará en la versión 1. El prompt y sus opciones se guardarán en PostgreSQL; OpenAI recibirá el JSON de Responses API mediante la clave y el proyecto configurados para ese tenant. No se crearán recursos `pmpt_` de OpenAI.

## Persistencia y versiones

- `tenant_assistant_prompts`: identidad estable del prompt, tenant, canal, flujo y versión activa.
- `tenant_assistant_prompt_versions`: instrucciones, modelo, razonamiento, formato, verbosidad, almacenamiento y herramientas por versión.
- `tools` se conservará como JSONB porque son esquemas variables de funciones OpenAI, no columnas de negocio consultables. Los campos de configuración editables serán columnas explícitas.
- Cada guardado que publique cambios creará una versión nueva; la versión anterior permanece disponible para auditoría y reversión.

## Alta y transición

- El alta crea instrucciones iniciales neutrales para esos tres flujos, reutiliza solo esquemas de funciones compatibles y crea identidades/versiones propias del tenant.
- Los tenants existentes se inicializan desde su selector y archivo local cuando ambos coinciden. Si no existe perfil histórico asignado, reciben una plantilla neutral propia. En WhatsApp Prospección sin perfil separado se conserva el fallback al perfil de Atención.
- El runtime consultará la versión activa en base de datos; ante ausencia de perfil registrará un error explícito, sin compartir silenciosamente el prompt de otro tenant.
- El panel mostrará el ID interno y la versión activa como datos informativos; permitirá editar instrucciones y parámetros, guardar nueva versión y restaurar versiones anteriores.

## Estado de la primera migración

- Migración aplicada a Supabase el 14 de diciembre de 2026; su versión remota es `20261214183404`.
- Backfill idempotente ejecutado para los 11 tenants existentes: tres identidades y versiones activas por tenant.
- Se importaron los perfiles locales de cada tenant cuando estaban enlazados desde `organizaciones.config`; el resto recibió una plantilla inicial neutral.
- El tenant `fe81d12b-2d3a-45bb-888b-d7debf60a120` no tenía selector histórico ni archivos asociados. Sus tres perfiles son plantillas nuevas de Talia, no una recuperación de un prompt previo de OpenAI.
- El script `backend/scripts/backfill_tenant_assistant_prompts.py` permite revisar el alcance en modo lectura y volver a ejecutar el backfill con `--apply`.

## Seguridad y medición

Las operaciones se limitarán al tenant autenticado y a permisos `settings.view` / `settings.manage`. Los esquemas de herramientas se validarán contra los handlers permitidos por canal. No se llamará a OpenAI para crear prompts; las pruebas de integración con generación se harán aparte y solo con aprobación.
