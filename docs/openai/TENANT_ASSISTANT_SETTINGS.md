# Configuración de asistentes por tenant

## Idea

El tenant configura el contenido de sus asistentes desde **Settings → Variables → WhatsApp / Webchat**. La configuración se persiste en `organizaciones.config`, que ya es el almacenamiento operativo de ajustes por tenant.

## Alcance

- El perfil local vigente sigue aportando el modelo y las herramientas aprobadas por el backend.
- El tenant puede editar las instrucciones de Atención y Prospección de WhatsApp y las de Webchat; el runtime aplica el texto guardado como reemplazo de las instrucciones del perfil seleccionado.
- Los identificadores/versiones existentes siguen seleccionando el perfil base. Las credenciales y definiciones/ejecución de herramientas no se exponen al navegador.
- El API valida tenant y permiso `settings.manage`; la lectura requiere `settings.view`.

## Operación

El panel carga el texto efectivo (override del tenant, o perfil local como valor inicial), guarda el override en `organizaciones.config` y el runtime lo lee desde la configuración tenant-scoped. Al limpiar el campo se elimina el override y se vuelve al perfil base. La invalidación de caché existente debe aplicarse al guardar.

## Medición y límites

No se hacen llamadas pagadas a OpenAI. La verificación se limita al flujo de configuración y a la composición local del request. Un cambio de instrucciones puede modificar las respuestas; conviene probarlo primero con conversaciones de ejemplo del tenant.
