# Configuración de asistentes por tenant

## Idea

El tenant configura el perfil efectivo de cada asistente desde **Settings → Variables → WhatsApp / Webchat**. La configuración variable se persiste en `organizaciones.config`, que ya es el almacenamiento operativo por tenant.

## Alcance

- El perfil local seleccionado sigue aportando valores iniciales, definiciones de funciones ejecutables y vector stores tenant-scoped.
- El tenant puede guardar instrucciones, modelo dentro de la lista aprobada, formato de respuesta, esfuerzo de razonamiento compatible con el modelo, verbosidad, política `store` y funciones habilitadas.
- Se guarda en `whatsapp.assistant_request`, `whatsapp.prospeccion.assistant_request` y `webchat.assistant_request`. Este objeto es variable por tenant y refleja parámetros de una solicitud API; no es una entidad consultable del negocio.
- El tenant puede habilitar/deshabilitar funciones del perfil. No puede crear código de ejecución, editar esquemas que el backend valida ni apuntar a vector stores de otros tenants.
- El API valida tenant, modelo, esfuerzo y pertenencia de las herramientas al perfil local. La lectura requiere `settings.view`; el guardado requiere `settings.manage`.

## Operación

El panel carga la configuración efectiva (override del tenant o perfil local como valor inicial), guarda el objeto en `organizaciones.config` y el runtime lo aplica al JSON de Responses API. Los prompts/versiones identifican perfiles locales; no se envían como objetos `prompt` publicados de OpenAI.

`store=false` pide a OpenAI que no conserve la respuesta para recuperarla después por API. El runtime omite las referencias persistidas de conversación de OpenAI y reconstruye el historial desde Talia; los registros operativos de uso/token de Talia siguen sujetos a sus propias reglas.

## Medición y límites

No se hacen llamadas pagadas a OpenAI. La verificación se limita al flujo de configuración y a la composición local del request. Un cambio de perfil puede modificar respuestas, funciones disponibles, privacidad y costos; conviene validarlo con casos de ejemplo del tenant.
