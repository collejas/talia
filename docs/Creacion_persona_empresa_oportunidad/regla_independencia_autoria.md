# Regla de independencia de la autoría

Estado: **decisión de producto acordada; documentada antes del siguiente refactor**  
Fecha: 2026-12-16 UTC

## Decisión

`Creado por` pertenece a cada registro CRM por separado. Una oportunidad no hereda ni copia el creador de la persona o empresa relacionada. Al crear una oportunidad nueva, se determina su autor según quién realizó esa alta.

La misma persona o empresa puede estar relacionada con varias oportunidades. Cada oportunidad conserva su propio creador, que puede ser distinto del creador de la persona o empresa y distinto del creador de otras oportunidades relacionadas.

| Registro creado | Quién lo dio de alta | `creado_por_tipo` | `creado_por_usuario_id` |
|---|---|---|---|
| Persona o empresa | Usuario GEOACTIV autenticado | `usuario_humano` | ID de ese usuario |
| Persona o empresa | Talia | `talia` | `NULL` |
| Persona o empresa | Persona externa desde formulario/canal público | `humano_externo` | `NULL` |
| Oportunidad nueva | Usuario GEOACTIV autenticado | `usuario_humano` | ID de ese usuario |
| Oportunidad nueva | Automatización o herramienta de Talia | `talia` | `NULL` |
| Oportunidad nueva | Persona externa que inicia el alta | `humano_externo` | `NULL` |

`desconocido` se reserva para registros históricos sin evidencia suficiente y para casos transitorios que todavía no puedan atribuirse. No es un actor que deba elegirse para nuevas altas clasificables.

## Ejemplos

- Una persona creada por Talia puede tener una oportunidad nueva creada por un vendedor. La persona conserva `talia`; la oportunidad registra `usuario_humano` y el ID del vendedor.
- Una empresa creada por un usuario puede tener una oportunidad nueva creada automáticamente por Talia tras una conversación entrante. La empresa conserva `usuario_humano`; la oportunidad registra `talia`.
- Una persona creada por un humano externo puede tener varias oportunidades, cada una con el autor de su propia alta.
- Si una oportunidad ya existente se reutiliza, actualiza o cambia de etapa, esas acciones no cambian su `Creado por`. Solo la inserción de una oportunidad distinta determina una nueva autoría.

## Separación de conceptos

- **Origen/canal**: de dónde llegó el registro o por qué canal entró la comunicación (por ejemplo, WhatsApp, webchat o correo).
- **Creado por**: quién insertó ese registro concreto (usuario GEOACTIV, Talia o humano externo).
- **Propietario/asignado**: quién queda responsable comercialmente; puede cambiar durante el ciclo de vida.

El canal puede ayudar a describir el origen, pero por sí solo no decide la autoría. La autoría se deriva del actor real que crea cada fila. La asociación con una persona o empresa tampoco debe propagar autoría.

## Regla para el refactor

1. Toda ruta o proceso que inserte una oportunidad debe declarar el actor de esa oportunidad de forma confiable.
2. Las rutas humanas deben usar la identidad autenticada y guardar su ID; no deben confiar en valores de creador enviados por el navegador.
3. Los procesos automáticos deben declarar `talia` cuando la oportunidad la crea Talia. Una inserción con service role, por sí sola, no demuestra que el actor sea Talia.
4. Los formularios y acciones externas sin sesión de usuario GEOACTIV deben declarar `humano_externo` cuando esa persona haya iniciado la creación.
5. Si el proceso encuentra y reutiliza una oportunidad existente, debe conservar su creador. Si crea una oportunidad nueva para la misma persona/empresa, debe determinar y guardar el actor de esa nueva alta.
6. Las pruebas de aceptación deben cubrir combinaciones donde el creador de la persona/empresa difiere del creador de la oportunidad, además de verificar que una oportunidad no modifica la autoría de sus entidades relacionadas.

Esta regla complementa el [estado actual](./estado_actual.md) y el [plan de refactor](./plan_refactor.md); no cambia por sí misma el runtime ni los datos existentes.
