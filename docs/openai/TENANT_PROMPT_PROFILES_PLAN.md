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
- Los tenants existentes conservarán compatibilidad temporal con sus perfiles actuales mientras se ejecuta un backfill desde sus selectores y archivos locales.
- El runtime consultará la versión activa en base de datos; ante ausencia de perfil registrará un error explícito, sin compartir silenciosamente el prompt de otro tenant.
- El panel mostrará el ID interno y la versión activa como datos informativos; permitirá editar instrucciones y parámetros, guardar nueva versión y restaurar versiones anteriores.

## Seguridad y medición

Las operaciones se limitarán al tenant autenticado y a permisos `settings.view` / `settings.manage`. Los esquemas de herramientas se validarán contra los handlers permitidos por canal. No se llamará a OpenAI para crear prompts; las pruebas de integración con generación se harán aparte y solo con aprobación.
