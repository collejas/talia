# Perfiles de WhatsApp

Cada archivo corresponde a una organización, un ID de prompt y una versión publicada.
El backend usa esos tres datos para seleccionar un archivo local y envía el modelo,
las instrucciones y las herramientas directamente a Responses API. El marcador
`{{conversacion_id}}` se sustituye en cada turno.

Para el piloto de Digitalenfa se recuperó la versión 8 desde una respuesta histórica
del proyecto del tenant. El perfil contiene las reglas del asistente y su configuración
de búsqueda documental. Para publicar otra versión hay que verificar su contenido
y probar sus funciones y documentos antes de cambiar la versión del tenant.
