# Perfiles de WhatsApp

Cada archivo corresponde a una organización, una clave histórica de prompt y una
versión local. La clave y la versión seleccionan el perfil; no se envían como un
objeto prompt a OpenAI. El backend envía el modelo, las instrucciones y las
herramientas directamente a Responses API. El marcador `{{conversacion_id}}` se
sustituye en cada turno.

Para el piloto de Digitalenfa se recuperó la versión 8 desde una respuesta histórica
del proyecto del tenant. El perfil contiene las reglas del asistente y su configuración
de búsqueda documental. Para publicar otra versión hay que verificar su contenido
y probar sus funciones y documentos antes de cambiar la versión del tenant.

Perfiles recuperados y verificados mediante solicitudes directas a OpenAI el 5 de diciembre de 2026:

- IMLUX, atención versión 18 y prospección versión 6.
- 5CC Inmobiliaria, atención versión 10.
- Grupo Gran Peñón, atención versión 32.

Pui-Geoactiv, atención versión 11, y Sinergia Lidera, atención versión 9, se
recuperaron el 5 de diciembre desde respuestas históricas cuyo ID y versión
coincidieron con la configuración de cada tenant. No se hizo una nueva llamada de
generación para esos dos perfiles.

La prospección de 5CC versión 4 y Gran Peñón versión 38 se reconstruyó desde
los archivos prompt.md y funciones.md de docs/openai/5CC/Prompt_prospeccion
y docs/openai/Gran_Peñon/Prompt_prospeccion. Se reutilizó el modelo y la búsqueda
documental del perfil de atención de cada tenant. Esta reconstrucción no permite
afirmar identidad con las versiones publicadas antiguas. Ambos perfiles pasaron
una solicitud directa con búsqueda documental el 5 de diciembre de 2026. Las pruebas directas verifican la configuración
y la respuesta del modelo. La entrega por WhatsApp requiere verificación del canal.

También se recuperaron y probaron los perfiles de prospección de RS RENTAUTO
versión 1, Almacenes del Muro versión 2 y GEOACTIV / TAL-IA versión 1.

La configuración consultada el 5 de diciembre de 2026 muestra seis organizaciones
con prompt de prospección dedicado: 5CC, Almacenes del Muro, GEOACTIV / TAL-IA,
Grupo Gran Peñón, IMLUX y RS RENTAUTO. Digitalenfa, Pui-Geoactiv y Sinergia Lidera
no tienen prompt de prospección separado; conservan su fallback histórico al prompt
de atención. El runtime ya no envía un prompt guardado de OpenAI si falta cualquier
perfil local. En ese caso registra `whatsapp.local_profile_missing` y falla de
forma explícita, tanto para atención como para prospección.

## Fuente canónica de instrucciones y funciones

Para las organizaciones con prompt de WhatsApp configurado, el contenido de
`instructions` y las definiciones de funciones del perfil local se sincronizan
desde los archivos del tenant en `docs/openai`. No se mezclan instrucciones ni
funciones entre tenants. Los perfiles se guardan con la organización, el ID de
prompt y la versión que aparecen en `organizaciones.config.whatsapp`.

| Tenant | Atención WhatsApp | Prospección WhatsApp |
| --- | --- | --- |
| 5CC Inmobiliaria | `docs/openai/5CC/Whatsapp/{Prompt,Funciones}.md` | `docs/openai/5CC/Prompt_prospeccion/{prompt,funciones}.md` |
| Almacenes del Muro / UNIDEL | `docs/openai/Uniden/atencion/whatsapp/whatsapp_{prompt,funciones}.md` | `docs/openai/Uniden/prospeccion/whatsapp_{prompt_prospeccion,funciones_prospeccion}.md` |
| Digitalenfa | `docs/openai/Digitalenfa/WhatsApp/whatsapp_{prompt,funciones}.md` | Usa su perfil de atención porque no tiene prompt separado configurado. |
| GEOACTIV / TAL-IA | `docs/openai/talia/atencion/whatsapp/whatsapp_{prompt,funciones}.md` | `docs/openai/talia/prospeccion/whatsapp_{prompt_prospeccion,funciones_prospeccion}.md` |
| Grupo Gran Peñón | `docs/openai/Gran_Peñon/Whatsapp/{Prompt,Funciones}.md` | `docs/openai/Gran_Peñon/Prompt_prospeccion/{prompt,funciones}.md` |
| IMLUX | `docs/openai/Imlux/atencion/{Prompt,Funciones}.md` | `docs/openai/Imlux/Prospeccion/{Prompt,Funciones}.md` |
| PUI-Geoactiv | `docs/openai/Pui/WhatsApp/{Prompt.md,funciones.md}` | Usa su perfil de atención porque no tiene prompt separado configurado. |
| RS RENTAUTO | `docs/openai/RentaAuto/WhatsApp/{Prompt,Funciones}.md` | `docs/openai/RentaAuto/Prospeccion/{Prompt,Funciones}.md` |
| Sinergia Lidera | `docs/openai/Saul_Martinez/atencion/whatsapp/whatsapp_{prompt,funciones}.md` | Usa su perfil de atención porque no tiene prompt separado configurado. |

El runtime de WhatsApp ahora ejecuta también `set_opt_out`, declarada por los
archivos de funciones y respaldada por las supresiones de contacto del mismo
tenant. La configuración de `file_search` es independiente de los archivos de
prompt y funciones. Se permite reutilizar una vector store entre distintos
flujos de respuesta del mismo tenant únicamente para las organizaciones y los
IDs confirmados aquí:

| Tenant | Organización | Vector store | Alcance confirmado |
| --- | --- | --- | --- |
| Almacenes del Muro / UNIDEL | `3f57cbb4-c2dc-4ac8-bd1b-1862cce0951b` | `vs_6aac16487a488191af7c0b6be9215470` | Atención y prospección del tenant. |
| RS RENTAUTO | `90b152b1-d49f-4289-b4b8-f141f01071ae` | `vs_6a84cda90550819198741c908d59c3b7` | Atención y prospección del tenant. |
| GEOACTIV / TAL-IA | `00000000-0000-0000-0000-000000000001` | Atención: `vs_6adb8f767838819182e8572a834399a2`; prospección: `vs_6adb8ffd560c8191904c0c880e5903f0` | Atención normal y Webchat usan la primera; prospección WhatsApp usa la segunda. |
| GEOACTIV | `cc0b0c64-ef9c-4dbd-bf6a-faeb401922b8` | `vs_6a79250635108191ae908f8e6db94c89` | Flujos del tenant GEOACTIV. |

5CC usa `vs_6a7e03cc5da48191b7dd904bf796247c` y PUI usa
`vs_6a0b45cfe7608191a8ced6498d863346`; cada store solo se reutiliza entre flujos
de su propio tenant. Digitalenfa y los demás tenants mantienen su aislamiento.
