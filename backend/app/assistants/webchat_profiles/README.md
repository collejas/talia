# Perfiles locales de Webchat

Los archivos siguen el patrón `<organizacion>/<prompt_id>.<version>.json` y contienen `model`, `instructions` y `tools` para llamadas directas a Responses API. La aplicación no envía el objeto `prompt` guardado de OpenAI. Si una organización tiene un ID `pmpt_` activo pero carece del perfil local correspondiente, registra `webchat.local_profile_missing` y corta la generación; no degrada silenciosamente a una configuración distinta.

## Perfiles disponibles

| Tenant | Organización | Prompt y versión | Fuente | Búsqueda documental |
| --- | --- | --- | --- | --- |
| GEOACTIV | `cc0b0c64-ef9c-4dbd-bf6a-faeb401922b8` | `pmpt_69975388db888195b76d2d7db5129bfc081ce80f9441fd78`, v5 | `docs/openai/Geoactiv/webchat_prompt.md` y `webchat_funciones.md` | `vs_6a79250635108191ae908f8e6db94c89`, autorizada para el tenant. |
| GEOACTIV / TAL-IA | `00000000-0000-0000-0000-000000000001` | `pmpt_69001211f6688194b2e27f3cf50e959f08c8cd898208331e`, v88 | `docs/openai/talia/atencion/webchat/webchat_prompt.md` y `webchat_funciones.md` | `vs_6adb8f767838819182e8572a834399a2` (atención normal). |
| 5CC Inmobiliaria | `7608c713-a9fb-460e-8b00-5878591b90d7` | `pmpt_6a81ccf0e67081968bd5dd960623cf680f75a277d7f085ae`, v1 | `docs/openai/5CC/WebChat/webchat_prompt.md` y `webchat_funciones.md` | `vs_6a7e03cc5da48191b7dd904bf796247c`. |
| PUI-Geoactiv | `1afbf5b2-1ee7-4626-bb08-e727ef7f69f4` | `pmpt_69e929940a78819780eee8a3bda789408b706f38968bc46`, v13 | `docs/openai/Pui/Webchat/Prompt.md` y `funciones.md` | `vs_6a0b45cfe7608191a8ced6498d863346`. |

Los perfiles usan `gpt-4.1-2025-04-14`, modelo Webchat registrado en el historial de uso del tenant TAL-IA. Las funciones proceden de los archivos de cada tenant y se pasan por los filtros de herramientas ya existentes.

## Pendiente de fuentes

- Digitalenfa sigue configurado con el assistant ID legado `digitalenfa` y no se localizó una fuente canónica de prompt y funciones de Webchat. No se sustituye con el prompt de WhatsApp.
- Las demás organizaciones no tienen una configuración activa de Webchat en el inventario consultado.

Para activar esos tenants en el flujo local hay que agregar el perfil exacto correspondiente a organización, ID y versión; para Digitalenfa primero se necesita la configuración canónica del canal. No hay cambios de esquema ni migraciones de base de datos en esta transición.
