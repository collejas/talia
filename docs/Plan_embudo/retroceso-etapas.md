# Retroceso de oportunidades en Embudo

## Alcance

Permitir que usuarios con nivel supervisor o superior muevan una oportunidad a una etapa anterior. El permiso aplica solo al retroceso; el avance conserva sus validaciones actuales.

## Autorización

- Permiso: `pipeline.stage.move_backward`.
- Roles predeterminados autorizados: `supervisor`, `gerente_comercial`, `admin_operativo`, `admin` y `owner`.
- El panel oculta el arrastre hacia atrás a quien no tiene permiso.
- El backend compara el orden de las etapas y vuelve a validar el permiso antes de actualizar.

## Flujo

- Los supervisores y superiores pueden arrastrar a cualquier etapa anterior, incluso etapas iniciales.
- Los demás usuarios conservan el movimiento hacia adelante y sus validaciones.
- Cada cambio queda en el historial normal de etapas con fuente humana.
- El permiso se agrega al catálogo y se otorga a roles existentes de forma acotada, sin reemplazar sus demás permisos.
