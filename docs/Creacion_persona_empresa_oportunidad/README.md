# Autoría de personas, empresas y oportunidades

Estado: **migración aplicada y backend/panel desplegados; ampliación de empresas y oportunidades en curso local**.

Este expediente documenta cómo identificar quién creó un registro CRM —un usuario humano o Talia— por separado de su origen y de su propietario.

## Documentos

- [Estado actual y hallazgos](./estado_actual.md): evidencia del esquema conectado, backend, diferencias entre `personas` y `contactos`, y límites de la autoría histórica.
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
- Avance publicado: migración y primera lectura/columna `Creado por` en personas. Avance local pendiente de publicar: columna equivalente en empresas y oportunidades.
- Verificación posterior al deploy: `talia-api.service` y `talia-panel.service` activos; `/health` del API y el panel respondieron HTTP 200. Esto valida servicio disponible, no la creación real de registros por cada canal.
- Migración aplicada y registrada como `20261216153653`: [`20261216153653_crm_creation_attribution.sql`](../../supabase/migrations/20261216153653_crm_creation_attribution.sql).
- Pendiente: terminar y desplegar la columna de creador en empresas y oportunidades, completar la clasificación de flujos service role y verificar la lectura funcional con registros nuevos.
