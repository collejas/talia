BEGIN;

INSERT INTO public.tenant_default_roles (codigo, nombre, descripcion, orden)
VALUES ('supervisor', 'supervisor', 'Supervisor comercial', 35)
ON CONFLICT (codigo) DO UPDATE SET
    nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    orden = EXCLUDED.orden,
    activo = true,
    actualizado_en = now();

INSERT INTO public.tenant_default_permissions (codigo, descripcion, orden)
VALUES (
    'pipeline.stage.move_backward',
    'Mover oportunidades a etapas anteriores del embudo',
    480
)
ON CONFLICT (codigo) DO UPDATE SET
    descripcion = EXCLUDED.descripcion,
    activo = true,
    actualizado_en = now();

INSERT INTO public.tenant_default_role_permissions (rol_codigo, permiso_codigo)
SELECT role_code, 'pipeline.stage.move_backward'
FROM unnest(ARRAY['supervisor', 'gerente_comercial', 'admin_operativo', 'owner']::text[]) AS role_codes(role_code)
ON CONFLICT DO NOTHING;

INSERT INTO public.permisos (organizacion_id, codigo, descripcion)
SELECT id, 'pipeline.stage.move_backward', 'Mover oportunidades a etapas anteriores del embudo'
FROM public.organizaciones
ON CONFLICT (organizacion_id, codigo) DO NOTHING;

INSERT INTO public.roles_permisos (organizacion_id, rol_id, permiso_id)
SELECT role.organizacion_id, role.id, permission.id
FROM public.roles AS role
JOIN public.permisos AS permission
  ON permission.organizacion_id = role.organizacion_id
 AND permission.codigo = 'pipeline.stage.move_backward'
WHERE lower(trim(role.nombre)) IN (
    'supervisor',
    '0002',
    'gerente_comercial',
    'admin_operativo',
    'admin',
    'administracion',
    'owner'
)
ON CONFLICT (organizacion_id, rol_id, permiso_id) DO NOTHING;

COMMIT;
