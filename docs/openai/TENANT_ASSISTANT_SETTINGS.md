# Configuración de asistentes por tenant

## Idea

Cada tenant administra perfiles separados para WhatsApp Atención, WhatsApp Prospección y Webchat desde **Settings → Variables**. Los perfiles y su historial de versiones se guardan en tablas propias de Talia; OpenAI recibe instrucciones y opciones directamente en el JSON de Responses API usando la clave y el `project_id` del tenant.

Los IDs de estos perfiles son UUID internos de Talia. No son recursos `pmpt_` de OpenAI. OpenAI cerró el endpoint de prompts reutilizables el 30 de noviembre de 2026; la aplicación mantiene sus instrucciones y versiones.

## Persistencia y versiones

- `tenant_assistant_prompts` guarda la identidad del perfil, organización, canal, flujo y versión activa.
- `tenant_assistant_prompt_versions` guarda cada snapshot publicado: instrucciones, modelo, razonamiento, formato, verbosidad, `store`, herramientas y herramientas habilitadas.
- Guardar cambios crea una versión nueva; la versión anterior queda intacta. El UUID permanece estable para ese perfil y el número de versión aumenta.
- Los esquemas de herramientas usan JSONB porque su forma varía según la función de OpenAI; los parámetros de configuración principales son columnas explícitas.
- Al crear un tenant se generan tres perfiles e IDs propios. Para tenants existentes, el backfill importa el archivo local enlazado desde su configuración; si no hay uno asignado, crea una plantilla neutral. En WhatsApp Prospección sin perfil específico se mantiene el perfil de Atención como base. Los vector stores solo se importan desde un archivo asociado al mismo tenant.

## Compatibilidad

Los perfiles históricos enlazados se importaron a sus versiones iniciales en Talia. El runtime prefiere siempre la versión interna activa. El backfill es repetible y no reemplaza perfiles ni versiones ya guardados.

El tenant `fe81d12b-2d3a-45bb-888b-d7debf60a120` no tenía un ID/version histórica ni un archivo local asociado en la configuración. Recibió tres plantillas neutrales propias; no se copió contenido de otro tenant.

La lectura exige `settings.view`; el guardado exige `settings.manage`. Las herramientas se limitan a las definiciones ejecutables conocidas del perfil. El tenant no puede añadir handlers ni cambiar sus esquemas desde el panel.

## Privacidad

`store=false` solicita a OpenAI que no conserve la respuesta para recuperarla después por API. El runtime reconstruye el historial desde Talia; los registros operativos de uso/token de Talia siguen sujetos a sus propias reglas.

No se hacen llamadas pagadas a OpenAI durante el alta del perfil, su lectura ni su edición.
