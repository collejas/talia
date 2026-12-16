# Auditoría actual: autoría independiente por entidad CRM

Fecha de consulta: **2026-12-16 UTC**
Alcance: esquema remoto Supabase conectado, datos agregados de todos los tenants, funciones SQL activas y flujos de escritura del backend.
Tipo de trabajo: solo lectura y documentación; no se modificaron esquema, datos ni código.

## Resumen

La base ya permite guardar una autoría independiente en `personas`, `cuentas` y `oportunidades`. Los datos existentes muestran oportunidades cuyo creador difiere del creador de la persona y/o empresa relacionada, y personas con varias oportunidades de autores distintos. Esto coincide con la regla de producto.

La cobertura de escritura aún no es completa. Las RPC desplegadas que reciben mensajes de WhatsApp y webchat insertan una persona sin declarar creador. El backend las llama con un repositorio que usa service role; la función de trigger no puede deducir que ese alta la realizó Talia y el valor por defecto de la columna es `desconocido`. También hay otros caminos de creación automática de cuentas que deben clasificarse explícitamente.

Por ello, el esquema ya representa la idea, pero no se debe considerar garantizada para toda alta nueva hasta cerrar el inventario y exigir un actor confiable en cada escritura.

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

El trigger `proteger_autoria_crm()` está instalado en las tres entidades. En `INSERT`, si existe `auth.uid()`, fuerza `usuario_humano` y ese UUID aunque el cliente mande otros valores. En `UPDATE`, rechaza cambios a los dos campos de autoría. Si no existe `auth.uid()`, conserva lo que haya recibido el `INSERT`; si no recibió clasificación, se aplica el default `desconocido`. El trigger no copia la autoría de una persona a una oportunidad ni infiere a Talia a partir de `origen` o `canal`.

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

Supabase reporta aplicadas `20261216153653 crm_creation_attribution` y `20261216162809 backfill_crm_creator_from_origin_all_tenants`. En el checkout local está el archivo de la primera migración, pero no se encontró un archivo local con la versión/nombre de la migración de backfill reportada por Supabase. Antes de preparar futuros cambios de esquema, hay que reconciliar el historial remoto con los archivos versionados y preservar la atribución que ya se aplicó.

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

Las funciones SQL desplegadas `registrar_mensaje_whatsapp(...)` y `registrar_mensaje_webchat(...)` buscan o crean la persona al registrar el mensaje. En la rama que inserta una persona no incluyen `creado_por_tipo` ni `creado_por_usuario_id`.

El backend las invoca desde [`storage.py`](../../backend/app/services/storage.py) con `CRMRepository()` sin JWT humano. Las RPC usan funciones `SECURITY DEFINER`; aun así, `auth.uid()` no representa a Talia cuando la llamada usa service role. El trigger entonces no puede identificar a Talia y, al no recibir actor, la fila nueva queda sujeta al default `desconocido`.

La migración de backfill clasificó registros existentes por origen, pero eso no cambia el código de esas RPC ni prueba el resultado de futuras inserciones. Los registros WhatsApp/Talia que se observaron fueron creados antes del backfill histórico, por lo que no se tomaron como prueba de una alta nueva posterior a ambas migraciones. No se creó un registro de prueba en producción.

La oportunidad de conversación es un camino distinto: el backend la crea mediante `ensure_conversation_opportunity()` y establece explícitamente `talia`. Así, puede haber una oportunidad correcta con una persona nueva que haya quedado `desconocido`; hay que arreglar ambas escrituras de forma independiente.

### Otras escrituras que necesitan clasificación explícita

- `CRMRepository.create_persona()`, `create_account()` y `create_opportunity()` tienen parámetros de atribución opcionales. Una llamada service role que no los envía deja que opere el default de base de datos. El contrato no obliga a cada flujo a declarar actor.
- La RPC desplegada `ensure_cliente_from_oportunidad(p_oportunidad_id)` puede insertar en `cuentas` sin declarar autoría y su ejecución está concedida a `service_role`. Sin embargo, la consulta de triggers actuales no encontró instalado `oportunidades_auto_crear_cliente_ganada`, y la búsqueda del backend local no encontró un caller de esa RPC. Se documenta como función remota latente/histórica a reconciliar; no como flujo activo demostrado.
- El helper local `_ensure_oportunidad_cuenta()` genera una cuenta sin pasar actor explícito, pero la búsqueda del repositorio encontró su definición y no un callsite. Si se reactiva, debe recibir el actor confiable o registrar Talia cuando el proceso realmente opere sin intervención humana.
- Las rutas de promoción manual de Inbox y prospección pueden crear oportunidad y/o persona. La autoría depende del JWT efectivo en el repositorio o de la clasificación explícita; no debe depender accidentalmente de cuál transporte REST se usó.
- No se identificó en este pase una RPC de correo que inserte directamente una persona. La promoción desde Inbox por correo sí puede asegurar una oportunidad. El webhook/ingesta de correo debe agregarse al inventario funcional antes de dar cobertura por canal como cerrada.
- `contactos` sigue siendo legado/compatibilidad. La fuente canónica de autoría es `personas`; no debe añadirse una autoría divergente a una sombra legacy.

## Qué falta para materializar la regla

1. **Definir un actor explícito en el backend**: humano autenticado con su UUID, `talia` o `humano_externo`. El dato debe venir de una identidad validada o del propio proceso confiable, no de un campo libre del cliente/webhook.
2. **Hacer obligatoria la atribución en las funciones centrales de alta** de persona, cuenta y oportunidad. Las escrituras internas con service role deben proporcionar actor; si no lo hacen, la operación debe fallar o quedar bloqueada durante la transición, no clasificarse silenciosamente.
3. **Actualizar las RPC de mensajería**: las inserciones de personas nuevas en WhatsApp y webchat deben quedar como Talia según la decisión del producto. La rama de persona existente debe seguir sin tocar su creador. Limitar quién puede ejecutar las funciones y no aceptar una etiqueta de creador arbitraria en parámetros de webhook.
4. **Reconciliar caminos de cuenta derivados de una oportunidad**: documentar por qué la RPC remota `ensure_cliente_from_oportunidad` permanece disponible sin su antiguo trigger automático y confirmar si debe mantenerse o retirarse; clasificar su inserción y el helper local `_ensure_oportunidad_cuenta()` antes de volver a usarlos.
5. **Cerrar el inventario de rutas/canales**, incluyendo recepción de correo, promoción manual desde Inbox, importación, conversión de prospectos, altas guiadas persona+cuenta y reintentos/idempotencia. En una operación que crea persona y cuenta nuevas, ambas reciben al actor del evento; si reutiliza una de ellas, su autoría no cambia.
6. **Mantener la protección de inmutabilidad y tenant**. Revisar cualquier RPC `SECURITY DEFINER` para validar organización, limitar `EXECUTE` y distinguir un valor interno confiable de entrada de cliente. No relajar RLS ni la FK compuesta.
7. **Verificar con pruebas de integración después de implementar**: persona humana + oportunidad Talia, persona Talia + oportunidad humana, empresa existente + oportunidades de autores distintos, externo, reuso de oportunidad, update/reasignación inmutables, tenant cruzado y nuevas altas de WhatsApp/webchat/correo. Confirmar los valores directamente en base y en las tres listas de panel.
8. **Mantener histórico desconocido sin inferencias**. Cualquier reparación de filas antiguas requiere evidencia específica y un mecanismo administrativo controlado que pueda operar con la regla de inmutabilidad; el origen por sí solo no es esa evidencia.

## Conclusión de estado

- **Modelo de base de datos**: listo para autoría independiente; columnas, checks, FK e índices presentes.
- **Separación de registros**: demostrada por datos live; oportunidad y entidades relacionadas tienen creadores distintos en casos existentes.
- **Atribución humana autenticada**: cubierta por `auth.uid()` cuando la inserción conserva el JWT.
- **Atribución Talia de oportunidades de conversación**: explícita en el backend.
- **Atribución Talia de nuevas personas creadas por RPC de WhatsApp/webchat**: no garantizada en el SQL desplegado; es el primer ajuste pendiente.
- **Cobertura global de escrituras automáticas de cuentas/personas/oportunidades**: incompleta hasta convertir el actor en requisito y clasificar cada call site.
- **Verificación funcional post-backfill**: pendiente; la auditoría no insertó datos de prueba ni verificó un flujo productivo nuevo.

## Referencias locales revisadas

- Migración local de autoría: [`20261216153653_crm_creation_attribution.sql`](../../supabase/migrations/20261216153653_crm_creation_attribution.sql).
- Repositorio y selección de credencial: [`CRMRepository`](../../backend/app/repositories/crm.py), métodos `create_persona`, `create_account`, `create_opportunity`, `ensure_conversation_opportunity` y `_create_opportunity_from_contact`.
- Rutas CRM: [`backend/app/api/routes/crm.py`](../../backend/app/api/routes/crm.py), altas de persona/cuenta/oportunidad, conversión de prospección, promoción de Inbox y agenda pública.
- Registro de mensajes: [`backend/app/services/storage.py`](../../backend/app/services/storage.py), wrappers `register_webchat_message`, `register_whatsapp_message` y `ensure_conversation_opportunity`.
- RPC remotas consultadas: `registrar_mensaje_webchat`, `registrar_mensaje_whatsapp`, `proteger_autoria_crm` y `ensure_cliente_from_oportunidad`; triggers actuales de `oportunidades` consultados directamente en `pg_trigger`.
