# Auditoría actual: autoría independiente por entidad CRM

Fecha de consulta: **2026-12-16 UTC**
Alcance: esquema remoto Supabase conectado, datos agregados de todos los tenants, funciones SQL activas y flujos de escritura del backend.
Tipo de trabajo: auditoría inicial seguida por correcciones en SQL y backend. No se modificaron filas CRM existentes en este refactor.

## Resumen

La base ya permite guardar una autoría independiente en `personas`, `cuentas` y `oportunidades`. Los datos existentes muestran oportunidades cuyo creador difiere del creador de la persona y/o empresa relacionada, y personas con varias oportunidades de autores distintos. Esto coincide con la regla de producto.

La regla está protegida ahora en dos capas. Los métodos centrales del backend rechazan una alta sin actor cuando operan con service role, y `proteger_autoria_crm()` rechaza cualquier inserción que llegue como `desconocido`. Las rutas con JWT siguen derivando al humano desde `auth.uid()`; los procesos internos deben declarar `talia` o `humano_externo`. El backend actualizado aún requiere redeploy y comprobación funcional.

## Base de datos conectada

### Columnas y restricciones verificadas

Las tres tablas canónicas tienen:

| Tabla | Columnas de autoría | Valores permitidos |
|---|---|---|
| `personas` | `creado_por_tipo`, `creado_por_usuario_id` | `usuario_humano`, `humano_externo`, `talia`, `desconocido` |
| `cuentas` | `creado_por_tipo`, `creado_por_usuario_id` | `usuario_humano`, `humano_externo`, `talia`, `desconocido` |
| `oportunidades` | `creado_por_tipo`, `creado_por_usuario_id` | `usuario_humano`, `humano_externo`, `talia`, `desconocido` |

La base aplica estas reglas:

- `creado_por_tipo` no acepta etiquetas fuera del conjunto acordado.
- `usuario_humano` requiere `creado_por_usuario_id`; los otros tipos requieren que sea `NULL`.
- El usuario creador se relaciona con `usuarios` mediante `(organizacion_id, creado_por_usuario_id)`, evitando una referencia cruzada entre tenants.
- Hay índices parciales por `(organizacion_id, creado_por_usuario_id)` en las tres tablas.
- Las tres tablas tienen RLS habilitado; además, está forzado en `cuentas` y `oportunidades`. Las políticas autenticadas verificadas limitan las filas por organización y conservan las reglas de acceso/alcance existentes.

El trigger `proteger_autoria_crm()` está instalado en las tres entidades. En `INSERT`, si existe `auth.uid()`, fuerza `usuario_humano` y ese UUID aunque el cliente mande otros valores. En `UPDATE`, rechaza cambios a los dos campos de autoría. Sin JWT, exige que la fila incluya un actor válido; permite contexto interno acotado para `talia`/`humano_externo` y rechaza el default `desconocido`. El trigger no copia la autoría de una persona a una oportunidad ni infiere Talia por `origen` o `canal`.

### Relaciones actuales de una oportunidad

En el esquema remoto, `oportunidades` contiene `contacto_principal_id`, `persona_id` (compatibilidad) y `cuenta_id`:

- `contacto_principal_id` apunta a una persona del mismo tenant; `cuenta_id` apunta a una empresa (`cuentas`) del mismo tenant.
- `persona_id` es una referencia heredada adicional; no reemplaza `contacto_principal_id` como relación canónica.
- En las **1,418 oportunidades** consultadas, las 1,418 tienen persona principal; 402 también tienen empresa asociada; ninguna tiene más de una persona principal o más de una empresa directamente asociada.
- Las 60 filas que tienen `persona_id` también tienen el mismo UUID en `contacto_principal_id`; no se encontraron IDs distintos entre esos dos campos.

Así, actualmente una oportunidad puede relacionarse con una persona principal y, opcionalmente, una empresa. No existe una relación directa que asocie varias personas principales o varias empresas a una misma oportunidad. Esto no requiere usar el creador de la persona/empresa como creador de la oportunidad.

### Fotografía agregada de los datos

Conteos remotos obtenidos por consulta de solo lectura. `Tenants` es el número de organizaciones con al menos una fila de esa categoría; las cifras cambian con nuevas altas.

| Entidad | `usuario_humano` | `talia` | `humano_externo` | `desconocido` | Total |
|---|---:|---:|---:|---:|---:|
| `personas` | 134 (6 tenants) | 1,462 (10) | 0 | 1,351 (7) | 2,947 |
| `cuentas` | 986 (8) | 312 (2) | 2 (1) | 1,011 (9) | 2,311 |
| `oportunidades` | 297 (7) | 1,096 (9) | 0 | 25 (3) | 1,418 |

La consulta de relaciones también encontró:

- **148 de 1,418** oportunidades tienen una autoría distinta de la persona principal asociada.
- **186 de 402** oportunidades con empresa asociada tienen una autoría distinta de esa empresa.
- **138 personas** tienen más de una oportunidad; en **13 casos** sus oportunidades registran más de un creador.

Estas diferencias son evidencia directa de que los registros ya se pueden atribuir por separado. No son por sí solas una garantía de que todos los flujos nuevos estén cubiertos. Muchos registros `desconocido` son históricos; no deben reclasificarse solo copiando origen, canal o propietario.

### Historial de migraciones

Supabase reporta aplicadas `20261216153653 crm_creation_attribution` y `20261216162809 backfill_crm_creator_from_origin_all_tenants`. El archivo local de la segunda migración se recuperó del historial remoto; el MD5 de su contenido normalizado coincide (`901e03c41e20a3a13fd6a72677d3c1c9`). Las migraciones nuevas también se guardaron con las versiones exactas registradas en Supabase: `20261216182445`, `20261216182625`, `20261216182708` y `20261216183549`.

## Backend y funciones SQL de escritura

### Caminos que funcionan con contexto humano

`get_repository()` entrega a `CRMRepository` el JWT disponible. `CRMRepository._request()` usa ese JWT cuando existe; sin él, usa service role. Por eso, una inserción que llega por una ruta autenticada con un JWT humano es clasificada por el trigger con el usuario real. Los campos de autoría no deben aceptarse desde los schemas de creación controlados por el navegador.

Las rutas normales de creación de persona, cuenta y oportunidad usan esta dependencia. La importación valida el usuario autenticado. La conversión manual de prospección también pasa por una ruta autenticada. En esos flujos se debe conservar el JWT hasta la inserción o pasar el usuario ya verificado a una operación interna confiable.

### Caminos de Talia identificados

- La creación automática de una oportunidad por conversación escribe `creado_por_tipo = 'talia'` explícitamente en `CRMRepository._create_opportunity_from_contact()`.
- El auto-promotor de prospección entrega `creado_por_tipo='talia'` tanto a la persona como a la oportunidad cuando crea ambas.
- La actualización de datos de una persona hecha por el flujo de Talia pasa el tipo Talia si el proceso crea una cuenta nueva como efecto de esa actualización.
- La agenda pública pasa `humano_externo` para las altas de persona y oportunidad de ese flujo.

En todos los casos, si se reutiliza un registro existente, su creador debe permanecer sin cambios. La nueva oportunidad, si se inserta, debe registrar al actor que ejecutó esa nueva alta.

### Hueco verificado: creación de personas desde WhatsApp y webchat

Las funciones SQL desplegadas `registrar_mensaje_whatsapp(...)` y `registrar_mensaje_webchat(...)` buscan o crean la persona al registrar el mensaje. Antes del ajuste, la rama de inserción no incluía `creado_por_tipo` ni `creado_por_usuario_id`.

El backend las invoca desde [`storage.py`](../../backend/app/services/storage.py) con `CRMRepository()` sin JWT humano. Las RPC usan funciones `SECURITY DEFINER`; aun así, `auth.uid()` no representa a Talia cuando la llamada usa service role. Antes de la corrección, el trigger no podía identificar a Talia y la fila nueva quedaba sujeta al default `desconocido`.

El ajuste remoto `20261216182445_crm_message_persona_creator_talia` agrega ambos campos en los inserts nuevos con `talia` y `NULL`. La migración `20261216182625_crm_message_rpcs_service_role_only` limita las firmas activas de WhatsApp y webchat a `service_role`; al detectar que el overload legado de webchat también heredaba EXECUTE público, `20261216182708_crm_webchat_legacy_overload_service_role_only` lo restringe de igual manera. La verificación live confirmó que anon y authenticated no ejecutan ninguna de las tres firmas; service_role sí. No se creó un mensaje de prueba en producción, así que esto verifica definición y permisos, no el ciclo funcional extremo a extremo.

La oportunidad de conversación es un camino distinto: el backend la crea mediante `ensure_conversation_opportunity()` y establece explícitamente `talia`. La persona nueva de WhatsApp/webchat y su oportunidad se atribuyen cada una en su propia inserción; reutilizar una persona existente no modifica su creador.

### Otras escrituras que necesitan clasificación explícita

- `CRMRepository.create_persona()`, `create_account()` y `create_opportunity()` validan ahora el actor cuando no existe JWT. Si falta, rechazan la operación antes de escribir. La base ofrece una segunda barrera para cualquier ruta que no use esos métodos.
- La RPC `ensure_cliente_from_oportunidad(p_oportunidad_id)` puede reconstruir una persona legacy y generar una cuenta. La migración nueva atribuye la cuenta a quien ejecute el flujo (JWT humano si existe; Talia para ejecución interna) y limita el contexto temporal usado para reconstruir la persona. Supabase no tiene instalado el trigger de oportunidad que la invocaría automáticamente; la RPC permanece disponible solo para `service_role`.
- El helper local `_ensure_oportunidad_cuenta()` no tiene callsites actualmente; su alta interna declara Talia como actor de respaldo. Si se conecta a una ruta con JWT, la base prevalece con el usuario humano autenticado.
- Las rutas de promoción manual de Inbox y prospección pueden crear oportunidad y/o persona. La autoría depende del JWT efectivo en el repositorio o de la clasificación explícita; no debe depender accidentalmente de cuál transporte REST se usó.
- No se identificó una RPC de correo que inserte directamente una persona. Toda creación centralizada vía backend pasa por el repositorio que exige actor en service role; falta verificar el recorrido funcional de promoción de correo después del redeploy.
- `contactos` sigue siendo legado/compatibilidad. La fuente canónica de autoría es `personas`; no debe añadirse una autoría divergente a una sombra legacy.

## Estado de implementación y pendientes

1. El trigger y los métodos centrales exigen actor en toda alta nueva. `auth.uid()` identifica al humano; los flujos service role deben declarar `talia` o `humano_externo` junto a la operación. No se toma ese dato de formularios o webhooks.
2. Las RPC activas de WhatsApp/webchat atribuyen Talia al insertar una persona y conservan autoría al reutilizarla. Las firmas de esas RPC solo son ejecutables por `service_role`.
3. La RPC de conversión a cliente ya atribuye su cuenta generada por separado y limita a Talia al contexto interno de recuperación legacy. El trigger automático de oportunidad ganada no está instalado; no se añadió ni activó en este refactor.
4. El código backend actualizado está local y requiere redeploy. La validación funcional posterior debe cubrir altas manuales, oportunidad humana para persona creada por Talia, oportunidad Talia para persona humana, conversiones externas, deduplicación, reuso, inmutabilidad y aislamiento multi-tenant.
5. Las filas históricas `desconocido` no se modificaron. El origen no se usa como sustituto de una identidad verificable.

## Conclusión de estado

- **Modelo de base de datos**: listo para autoría independiente; columnas, checks, FK e índices presentes.
- **Separación de registros**: demostrada por datos live; oportunidad y entidades relacionadas tienen creadores distintos en casos existentes.
- **Atribución humana autenticada**: cubierta por `auth.uid()` cuando la inserción conserva el JWT.
- **Atribución Talia de oportunidades de conversación**: explícita en el backend.
- **Atribución Talia de nuevas personas creadas por RPC de WhatsApp/webchat**: corregida y verificada en la definición SQL desplegada; falta una comprobación funcional con una comunicación nueva real o controlada.
- **Cobertura de nuevas altas**: protegida por el trigger y el guard de repositorio; una operación interna sin actor falla en lugar de quedar desconocida. La exactitud funcional por canal queda pendiente hasta redeploy/lectura real.
- **Verificación funcional post-backfill**: pendiente; la auditoría no insertó datos de prueba ni verificó un flujo productivo nuevo.

## Referencias locales revisadas

- Migración local de autoría: [`20261216153653_crm_creation_attribution.sql`](../../supabase/migrations/20261216153653_crm_creation_attribution.sql).
- Backfill reconciliado: [`20261216162809_backfill_crm_creator_from_origin_all_tenants.sql`](../../supabase/migrations/20261216162809_backfill_crm_creator_from_origin_all_tenants.sql); no volver a ejecutarlo en la base ya actualizada.
- Repositorio y selección de credencial: [`CRMRepository`](../../backend/app/repositories/crm.py), métodos `create_persona`, `create_account`, `create_opportunity`, `ensure_conversation_opportunity` y `_create_opportunity_from_contact`.
- Rutas CRM: [`backend/app/api/routes/crm.py`](../../backend/app/api/routes/crm.py), altas de persona/cuenta/oportunidad, conversión de prospección, promoción de Inbox y agenda pública.
- Registro de mensajes: [`backend/app/services/storage.py`](../../backend/app/services/storage.py), wrappers `register_webchat_message`, `register_whatsapp_message` y `ensure_conversation_opportunity`.
- RPC remotas consultadas: `registrar_mensaje_webchat`, `registrar_mensaje_whatsapp`, `proteger_autoria_crm` y `ensure_cliente_from_oportunidad`; triggers actuales de `oportunidades` consultados directamente en `pg_trigger`. Migración de enforcement: [`20261216183549_crm_require_creator_actor.sql`](../../supabase/migrations/20261216183549_crm_require_creator_actor.sql).
