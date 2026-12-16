# Estado actual: autoría de registros CRM

> Este documento conserva el diagnóstico de línea base previo a la primera migración. Para el estado remoto actual y la verificación de autoría independiente por entidad, consultar [Auditoría actual de independencia](./auditoria_actual_independencia_autoria.md).

Fecha de revisión: 2026-12-16 UTC
Estado: diagnóstico base. El refactor local comenzó después de esta revisión; los hallazgos de esquema describen la situación previa a la migración pendiente.

## Objetivo del diagnóstico

Separar tres conceptos que hoy pueden confundirse:

| Dato | Qué responde | Campo actual relevante |
|---|---|---|
| Origen | ¿De dónde llegó o por qué flujo entró el registro? | `origen` en personas/contactos; algunos flujos usan `canal` o campos de prospección |
| Propietario | ¿Quién es responsable comercialmente del registro? | `propietario_usuario_id` |
| Creador | ¿Quién dio de alta el registro: usuario humano o Talia? | No está registrado de forma confiable |

El origen puede ser webchat, una importación u otra fuente. No prueba quién creó el registro. El propietario tampoco: puede asignarse a un vendedor aunque Talia haya creado la persona o la oportunidad.

## Esquema observado en Supabase

Se consultaron las columnas reales de las tablas en el proyecto Supabase conectado. En `personas`, `contactos`, `cuentas` y `oportunidades` no hay una columna que identifique al creador (`creador`, `creado_por_usuario_id` o equivalente). Estas tablas sí tienen `creado_en`; las cuatro tienen `propietario_usuario_id`; `personas` y `contactos` tienen `origen`.

La tabla de empresas `cuentas` y la tabla `oportunidades` no tienen un campo de origen equivalente en el esquema consultado. `oportunidades` tiene `canal`, que describe un canal asociado a la oportunidad y tampoco identifica a su creador.

### Volumen actual observado

Conteos consultados en la base conectada; son una fotografía y pueden cambiar:

| Tabla | Filas |
|---|---:|
| `personas` | 2,947 |
| `contactos` (legado) | 1,244 |
| `cuentas` | 2,311 |
| `oportunidades` | 1,417 |

Al comparar `personas` con `contactos` por el mismo `id` y `organizacion_id`, 996 personas tienen una fila correspondiente en `contactos`, 1,951 no la tienen y 248 filas de `contactos` no tienen persona correspondiente. Esto confirma que no se debe asumir que ambas tablas son espejos completos ni volver a usar `contactos` como entidad canónica.

Después de aplicar la migración `20261216153653_crm_creation_attribution`, se verificaron estos conteos en Supabase: `personas` 2,948, `cuentas` 2,311 y `oportunidades` 1,418. Todas las filas existentes quedaron con `creado_por_tipo = 'desconocido'`; no se hizo atribución retroactiva sin evidencia.

El plan previo ya define como modelo operativo `personas`, `cuentas`, `cuenta_personas` y `cuenta_direcciones`; `contactos` permanece como compatibilidad histórica. Véanse [`resumen_ejecutivo_cierre.md`](../Plan_personas_empresa_contactos/resumen_ejecutivo_cierre.md), [`progreso.md`](../Plan_personas_empresa_contactos/progreso.md) y [`inventario_final_compatibilidad_persona_id.md`](../Plan_personas_empresa_contactos/inventario_final_compatibilidad_persona_id.md).

## Auditoría histórica disponible

La tabla `eventos_auditoria` tiene campos de actor (`actor_usuario_id`), entidad, acción, identificador y fecha. En la consulta de esta revisión la tabla tenía **cero eventos**. Por ello no hay un registro general poblado que permita reconstruir quién creó las filas actuales.

No se debe asignar creador histórico a partir de `propietario_usuario_id`, `origen`, `canal`, fecha o asignación round-robin. Esas señales pueden describir otras decisiones y producirían atribuciones falsas. Se puede evaluar evidencia puntual en otras bitácoras antes de una eventual recuperación; hasta entonces la autoría histórica debe quedar como desconocida.

## RLS y separación por organización

En la base conectada, RLS está habilitado para las cuatro tablas. Las políticas restringen el acceso por organización y, para algunas entidades, por ámbito de usuario/asignación. La solución debe conservar ese aislamiento y validar que un `creador_usuario_id` pertenezca a la misma organización que la fila.

La base ya dispone de una llave única compuesta de usuarios por organización, usada en otras relaciones multi-tenant. El futuro FK del creador debe seguir ese patrón `(organizacion_id, creador_usuario_id)`, en lugar de depender únicamente del UUID.

## Escrituras encontradas en el backend

El acceso compartido a Supabase puede usar el JWT del usuario si el `CRMRepository` lo recibió; si no, usa la clave de servicio. La elección se hace en [`CRMRepository._request`](../../backend/app/repositories/crm.py) y la dependencia de rutas crea el repositorio con el token disponible en [`get_repository`](../../backend/app/api/routes/crm.py).

Los métodos centrales de escritura son [`create_persona`](../../backend/app/repositories/crm.py), [`create_account`](../../backend/app/repositories/crm.py) y [`create_opportunity`](../../backend/app/repositories/crm.py). Sus contratos actuales no reciben un actor explícito y construyen inserciones sin una atribución de creador.

### Altas humanas autenticadas

Se encontraron rutas de alta para personas, cuentas y oportunidades, entre ellas:

- `POST /crm/personas` y `POST /crm/personas/alta`.
- `POST /crm/cuentas`.
- `POST /crm/oportunidades` y `POST /crm/pipeline/opportunities`.
- Importación de personas, donde el backend sí verifica el usuario autenticado para permiso/asignación.

Aunque estas rutas tienen contexto de autenticación y permisos, los métodos de escritura no persisten ese usuario como creador. El propietario que pueda venir en el payload sigue siendo una asignación comercial distinta.

### Procesos internos y flujos de Talia

Se encontraron creaciones de personas u oportunidades desde procesos de promoción automática de prospectos, promoción manual desde prospección, captura pública de agenda y otros flujos internos. Algunos reutilizan los mismos métodos centrales, pero pueden ejecutarse con repositorios que usan service role. En esas escrituras `auth.uid()` no identifica por sí mismo si fue Talia, otro proceso interno o una captura externa.

Por lo tanto, `auth.uid()` ayuda a las inserciones que llegan con JWT humano, pero no basta como estrategia completa. Tampoco es seguro deducir que toda escritura service role es Talia.

### Oportunidades y su historial de etapa

La ruta de creación de oportunidad registra el primer cambio de etapa como evento `fuente = 'api'` e intenta guardar `cambiado_por_usuario_id`. Ese historial es best-effort, ocurre después de crear la oportunidad y describe el cambio inicial de etapa. No sustituye una autoría obligatoria y atómica en la fila de `oportunidades`.

## Hallazgos y conclusiones

1. La base conectada no guarda el creador en ninguna de las entidades CRM pedidas.
2. El listado de personas usa el modelo canónico; `contactos` es legado/compatibilidad y su población no coincide con `personas`.
3. Origen y propietario no permiten reconstruir al creador.
4. El backend tiene un método central por entidad, pero recibe escrituras tanto humanas como internas sin una identidad de actor uniforme.
5. `auth.uid()` identifica escrituras JWT, pero las escrituras con service role necesitan una atribución explícita y confiable.
6. `eventos_auditoria` está vacío en la base consultada; no hay base para completar autoría histórica de forma general.
7. El cambio es viable para altas nuevas si se cubren todas las llamadas de creación y se protegen los campos para que no sean editables por el cliente.

## Referencias del repositorio

- Modelo canónico: [`resumen_ejecutivo_cierre.md`](../Plan_personas_empresa_contactos/resumen_ejecutivo_cierre.md).
- Compatibilidad y progreso `persona_id`: [`progreso.md`](../Plan_personas_empresa_contactos/progreso.md) y [`backlog_compatibilidad_persona_id.md`](../Plan_personas_empresa_contactos/backlog_compatibilidad_persona_id.md).
- Tablas base: [`20280511_000000_crm_personas_cuentas_relacion.sql`](../../supabase/migrations/20280511_000000_crm_personas_cuentas_relacion.sql) y [`20260601_200500_crm_core_entities.sql`](../../supabase/migrations/20260601_200500_crm_core_entities.sql).
- Listado canónico de contactos/personas: [`20280511_030000_contactos_sync_and_panel_new_model.sql`](../../supabase/migrations/20280511_030000_contactos_sync_and_panel_new_model.sql).
- Métodos de escritura: [`crm.py`](../../backend/app/repositories/crm.py).
- Rutas de API CRM: [`crm.py`](../../backend/app/api/routes/crm.py).
