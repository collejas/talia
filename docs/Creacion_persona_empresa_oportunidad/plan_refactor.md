# Plan de refactor: autoría de personas, empresas y oportunidades

Estado: **modelo y columnas desplegados; RPC de WhatsApp/webchat atribuyen Talia; reconciliación de backfill completada; cobertura global aún pendiente**
Fecha: 2026-12-16 UTC

> La auditoría live posterior a la aplicación de la migración está en [auditoria_actual_independencia_autoria.md](./auditoria_actual_independencia_autoria.md). El modelo de columnas está desplegado. Las RPC de alta de personas por WhatsApp/webchat ya registran Talia y sus permisos quedaron limitados al backend service role; faltan otros procesos service role y la verificación funcional de mensajes nuevos.

## Objetivo

Poder responder de forma confiable, para cada alta nueva del CRM:

1. Si la creó un usuario humano autenticado o Talia.
2. Qué usuario humano la creó, cuando exista un usuario GEOACTIV identificable.
3. Cuándo se creó, usando `creado_en`.

La autoría es independiente del origen, del propietario y de las asignaciones posteriores. La primera versión se limita a `personas`, `cuentas` y `oportunidades`, que son las entidades actuales. `contactos` no vuelve a ser fuente canónica.

La autoría también es independiente entre entidades relacionadas: una oportunidad nueva registra a quien la creó, aunque la persona o empresa asociada ya existiera y tenga otro creador. La relación no propaga ni modifica `creado_por`; una persona o empresa puede tener varias oportunidades con autores distintos. La [regla de independencia de la autoría](./regla_independencia_autoria.md) documenta la decisión y sus ejemplos antes del siguiente refactor.

## Decisión de producto

Las categorías son `usuario_humano`, `humano_externo`, `talia` y `desconocido`. Los formularios públicos y la agenda sin sesión de CRM se atribuyen a `humano_externo`; `talia` se reserva para altas efectuadas por sus herramientas o automatizaciones identificadas. Las filas históricas sin evidencia quedan `desconocido`.

## Modelo de datos propuesto

Agregar columnas reales —no JSON— en `personas`, `cuentas` y `oportunidades`:

| Columna | Uso |
|---|---|
| `creado_por_tipo` | `usuario_humano`, `humano_externo`, `talia` o `desconocido` durante transición/histórico |
| `creado_por_usuario_id` | FK al usuario de la misma organización; solo aplica si el actor fue un usuario GEOACTIV |

Usar `creado_en` existente como instante del alta. No cambiar ni reutilizar `propietario_usuario_id`.

Constraints recomendados:

- `CHECK` para los valores aceptados de `creado_por_tipo`.
- FK compuesta `(organizacion_id, creado_por_usuario_id)` hacia `usuarios (organizacion_id, id)`.
- Regla coherente entre tipo e ID: un usuario autenticado debe guardar su UUID; Talia no debe tener UUID de usuario humano; `desconocido` no debe inventar uno.
- Índice `(organizacion_id, creado_por_tipo, creado_en DESC)` si se habilitan filtros o métricas por creador. La consulta de listado debe justificar si también necesita un índice sobre `creado_por_usuario_id`.

`contactos` permanece como legado. Si un subsistema todavía lee o crea una sombra legacy con el mismo ID de una persona, debe definir si replica estos valores para compatibilidad o si los consulta desde la persona canónica. No se debe mantener una segunda autoría independiente que pueda divergir.

## Fuente de verdad para el actor

### Solicitudes de usuarios

- Resolver el actor desde el JWT ya validado y el contexto autenticado del backend.
- No aceptar `creado_por_tipo` ni `creado_por_usuario_id` como campos controlados por el formulario.
- Verificar que el usuario pertenece a `organizacion_id`; la FK compuesta agrega una segunda barrera de integridad.
- En solicitudes PostgREST con JWT de usuario, la base puede validar el `auth.uid()`. En rutas que escriban usando service role aunque exista un usuario autenticado, el backend debe propagar el actor verificado explícitamente.

### Altas de Talia

- Marcar `talia` solo cuando el flujo backend esté identificado como creación hecha por Talia (herramienta/cierre de lead o automatización de Talia definida como tal).
- Pasar la identidad mediante contexto interno confiable del backend o una función/RPC privilegiada; nunca confiar en un campo libre enviado desde navegador o webhook.
- No inferir Talia solamente porque una inserción usó service role. Revisar y clasificar importaciones, procesos, capturas públicas, conversiones y tareas administrativas.

### Inmutabilidad

La autoría describe el alta, no la última modificación. Una edición, reasignación, cambio de propietario, fusión o actualización de origen no debe cambiarla. La base debe impedir cambios a `creado_por_tipo` y `creado_por_usuario_id` después del `INSERT`, salvo una reparación administrativa documentada y controlada.

## Cambios de backend

1. Introducir un contexto interno de actor con tipo y usuario opcional, derivado de autenticación en rutas humanas y establecido explícitamente en los flujos de Talia.
2. Hacer que `CRMRepository.create_persona`, `create_account` y `create_opportunity` reciban ese contexto de forma obligatoria para evitar altas sin clasificación.
3. Actualizar todos los call sites; no dejar un valor por defecto que clasifique silenciosamente como humano o Talia.
4. Auditar especialmente:
   - alta manual persona/empresa/oportunidad;
   - alta guiada que puede crear simultáneamente persona y cuenta;
   - importación de personas;
   - creación automática de cuenta desde oportunidad;
   - promoción de prospección y auto-promoción;
   - herramientas de WhatsApp/webchat/correo que cierran o convierten leads;
   - agenda pública y flujos externos;
   - reintentos idempotentes, para que reutilizar un registro no sobrescriba su creador.
5. Mantener transacción/consistencia en flujos que crean varias entidades. Si una alta guiada crea cuenta y persona, ambas deben llevar el actor que inició esa operación; si reutiliza una cuenta existente, no debe actualizar su autoría.
6. Completar los schemas de salida y consultas/listados para devolver creador y, cuando aplique, nombre del usuario. La etiqueta visible puede ser `Talia`, el nombre del usuario o `Desconocido`.

## Cambios de base de datos y seguridad

1. Crear una migración aditiva para las tres entidades canónicas; preservar las políticas RLS actuales.
2. Aplicar los constraints multi-tenant y de consistencia descritos arriba.
3. Proteger la inmutabilidad a nivel de base, además de filtrar los campos de los schemas de entrada. Los controles de UI no son suficientes.
4. Para escrituras autenticadas, derivar el usuario de `auth.uid()` cuando la conexión conserve el JWT. Para service role, requerir el actor interno que entregue el backend confiable.
5. No clasificar cualquier inserción service role como Talia: los flujos de sistema/externos deben pasar una decisión explícita o quedar temporalmente rechazados hasta clasificarse.
6. Revisar permisos sobre tablas/RPC y asegurar que un usuario no pueda insertar un creador de otro tenant ni editar la autoría de otra fila.

## Consultas, APIs e interfaz

- En listados de personas, empresas y oportunidades, agregar campos de respuesta para `creado_por_tipo`, `creado_por_usuario_id` y nombre resuelto con join seguro a `usuarios`.
- En el listado de personas, actualizar la RPC `panel_contactos_list` y sus schemas/mappers del backend y panel. Mantener `persona_id` como identidad principal; `contacto_id` queda solo como alias de compatibilidad donde el contrato aún lo requiera.
- En la vista, mostrar una columna **Creado por**: nombre del usuario o **Talia**. Para datos antiguos no atribuibles, mostrar **Desconocido**.
- Mantener separadas las columnas **Origen**, **Propietario** y **Creado por**.
- No agregar filtros/índices hasta confirmar las consultas reales y el tamaño del listado; si se filtra por creador, usar las columnas nuevas, no JSONB.

## Tratamiento de filas existentes

- Migrar los registros existentes a `desconocido` salvo que una fuente de auditoría confiable permita demostrar el actor.
- La tabla `eventos_auditoria` estaba vacía en la consulta de diagnóstico. No usar propietario, origen, canal, round-robin ni correlación temporal como sustituto de evidencia.
- Se puede preparar un informe de recuperabilidad por entidad cruzando fuentes explícitas —por ejemplo, request IDs, registros de alta o logs de herramienta retenidos— antes de hacer cualquier backfill. Toda inferencia debe documentarse y aprobarse por separado.
- No copiar la atribución entre `personas` y filas legacy `contactos` solo porque tengan el mismo nombre o canal; usar identidad estable y tenant.

## Fases de ejecución

### Fase 0 — Contrato (completada)

- Valores acordados: `usuario_humano`, `humano_externo`, `talia`, `desconocido`.
- Formularios y agenda públicos: `humano_externo`.
- Imports, procesos automáticos y reparaciones aún deben quedar clasificados por flujo antes de completar la propagación.
- Decidir cómo se repara autoría y quién tiene permiso para hacerlo.

### Fase 1 — Inventario final de escritura (en curso)

- Completar el mapa de todos los call sites de los métodos centrales y escrituras directas a estas tres tablas.
- Clasificar cada uno como usuario humano, Talia o flujo externo/sistema.
- Confirmar que `contactos` no sea usado por accidente como escritura canónica; verificar compatibilidad legacy que aún requiera sombra.
- La auditoría live encontró RPC de WhatsApp y webchat que insertaban personas sin actor; ese hueco ya se corrigió. También identificó una RPC de conversión a cliente que puede insertar cuentas sin declararlo. Consultar [auditoria_actual_independencia_autoria.md](./auditoria_actual_independencia_autoria.md) para evidencia y conteos.

### Fase 2 — Persistencia segura (parcial; migración aplicada)

- Crear migración, checks, FK compuesta e índices justificados.
- Incorporar el actor obligatorio a las funciones centrales del backend y a cada flujo.
- Añadir protección de inmutabilidad y rechazo de altas sin actor válido.

Avance remoto: `20261216153653_crm_creation_attribution.sql` agrega campos y restricciones a las tres entidades, el trigger de inmutabilidad y la RPC tenant-scoped para resolver la identidad canónica/creador del listado de personas. Los inserts con JWT humano quedan atribuidos por `auth.uid()`. La migración está aplicada y registrada en Supabase. Los caminos identificados de auto-promoción de prospección y creación automática de oportunidades de conversación pasan `talia`; agenda pública pasa `humano_externo`. Las migraciones `20261216182445_crm_message_persona_creator_talia`, `20261216182625_crm_message_rpcs_service_role_only` y `20261216182708_crm_webchat_legacy_overload_service_role_only` corrigen la atribución de altas nuevas por WhatsApp/webchat y restringen las funciones a service_role. El backfill remoto `20261216162809` ya está reconciliado con su archivo local. La cobertura global todavía requiere clasificar otros procesos de alta de cuentas/personas. La verificación consultó SQL y privilegios; no se creó un dato de prueba en producción.

### Fase 3 — Lectura y panel (columnas en las tres entidades desplegadas)

- Extender respuestas/listados de personas, cuentas y oportunidades.
- Agregar columna `Creado por` manteniendo las columnas actuales de origen y propietario.
- Resolver nombres de usuario dentro de la organización, respetando RLS y permisos.

### Fase 4 — Verificación funcional y despliegue

- Probar altas humanas y de Talia en cada canal y cada entidad.
- Probar edición y reasignación para verificar que no cambian creador.
- Probar reintentos/dedupe, alta guiada persona+cuenta, aislamiento multi-tenant, RLS y permisos.
- Verificar el contrato de API, los listados de panel, el despliegue y la lectura real en Supabase.

## Criterios de terminado

- Toda alta nueva de persona, cuenta u oportunidad queda atribuida con una categoría válida.
- Si la creó un usuario GEOACTIV, queda el ID del usuario dentro de la misma organización.
- Si la creó Talia, la fila indica Talia sin fingir un usuario propietario.
- No se puede falsificar ni cambiar la autoría desde el cliente después del alta.
- Origen, propietario y creador permanecen como conceptos separados en datos y UI.
- Las filas históricas no demostrables se muestran como desconocidas.
- El listado canónico usa `personas`; `contactos` continúa solo como compatibilidad/legado.

## Riesgos y límites conocidos

- Hay rutas internas y externas que usan service role; sin clasificación explícita no se puede atribuirlas correctamente.
- La FK del creador usa `ON DELETE RESTRICT`: un usuario con registros atribuidos no se puede borrar físicamente. Para conservar la historia, debe desactivarse; si el producto requiere borrado, habrá que definir antes una política explícita de retención/anominización.
- La relación entre las tablas actuales `personas` y legacy `contactos` no es completa según la base consultada.
- La tabla de auditoría general está vacía; no hay reconstrucción histórica global demostrable.
- Hacer obligatorio el actor requiere actualizar todos los call sites en el mismo despliegue lógico para evitar que los flujos existentes fallen.
- Esta propuesta no autoriza ni ejecuta migraciones, backfills o cambios de runtime.
