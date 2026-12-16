# Autoría de personas, empresas y oportunidades

Estado: **columnas y restricciones desplegadas; auditoría de independencia completada; cobertura de todas las altas nuevas aún pendiente**.

Este expediente documenta cómo identificar quién creó un registro CRM —un usuario humano o Talia— por separado de su origen y de su propietario.

## Documentos

- [Estado actual y hallazgos](./estado_actual.md): evidencia del esquema conectado, backend, diferencias entre `personas` y `contactos`, y límites de la autoría histórica.
- [Regla de independencia de la autoría](./regla_independencia_autoria.md): decisión de producto acordada antes del siguiente refactor; cada oportunidad tiene autoría propia y no la hereda de la persona o empresa.
- [Auditoría actual de independencia](./auditoria_actual_independencia_autoria.md): estado verificado de la base conectada, datos agregados, escrituras backend/RPC y pendientes para completar la regla.
- [Plan de refactor](./plan_refactor.md): propuesta de datos, seguridad, cobertura de flujos, compatibilidad y etapas de implementación.

## Relación con el refactor de personas

El modelo canónico de personas y empresas ya está documentado en [`resumen_ejecutivo_cierre.md`](../Plan_personas_empresa_contactos/resumen_ejecutivo_cierre.md), con progreso y compatibilidad detallados en:

- [`resumen_ejecutivo_cierre.md`](../Plan_personas_empresa_contactos/resumen_ejecutivo_cierre.md)
- [`progreso.md`](../Plan_personas_empresa_contactos/progreso.md)
- [`inventario_final_compatibilidad_persona_id.md`](../Plan_personas_empresa_contactos/inventario_final_compatibilidad_persona_id.md)

La implementación propuesta debe tomar `personas`, `cuentas` y `oportunidades` como entidades CRM. `contactos` se trata como legado/compatibilidad; no debe convertirse otra vez en fuente de verdad.

## Estado

- Diagnóstico de esquema: consultado en la base Supabase conectada el 2026-12-16 UTC.
- Diagnóstico de código: backend, migraciones y contratos relacionados revisados en el repositorio.
- Modelo acordado: `usuario_humano`, `humano_externo`, `talia`, `desconocido`; agenda y formularios públicos se atribuyen a `humano_externo`.
- Avance publicado: migración y columnas `Creado por` en personas, empresas y oportunidades.
- Avance local pendiente de publicar: atribuir como Talia la empresa nueva que pueda crearse al completar una persona existente desde los flujos del asistente.
- Verificación posterior al deploy: `talia-api.service` y `talia-panel.service` activos; `/health` del API y el panel respondieron HTTP 200. Esto valida servicio disponible, no la creación real de registros por cada canal.
- Migración aplicada y registrada como `20261216153653`: [`20261216153653_crm_creation_attribution.sql`](../../supabase/migrations/20261216153653_crm_creation_attribution.sql).
- Pendiente: desplegar el cierre del flujo indirecto, completar la clasificación final de flujos service role y verificar la lectura funcional con registros nuevos.
