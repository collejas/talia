"""Migra a la base de datos los perfiles OpenAI locales de cada tenant.

Por defecto solo muestra qué perfiles históricos encuentra. Para escribirlos,
ejecutar con --apply después de aplicar la migración SQL.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path
from uuid import UUID

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.repositories.platform_admin import PlatformRepository
from app.services.tenant_assistant_prompts import (
    _legacy_profile,
    ensure_default_tenant_assistant_prompts,
)


SCOPES = (
    ("whatsapp", "attention"),
    ("whatsapp", "prospeccion"),
    ("webchat", "attention"),
)


async def run(*, apply_changes: bool, organization_id: UUID | None) -> int:
    repo = PlatformRepository()
    organizations = await repo.list_organizaciones()
    if organization_id:
        organizations = [
            row for row in organizations if str(row.get("id")) == str(organization_id)
        ]
        if not organizations:
            print(f"Tenant no encontrado: {organization_id}")
            return 1

    migrated = 0
    for organization in organizations:
        try:
            tenant_id = UUID(str(organization["id"]))
        except (KeyError, TypeError, ValueError):
            continue
        config = organization.get("config")
        if not isinstance(config, dict):
            config = await repo.get_organizacion_config(organizacion_id=tenant_id) or {}
        source_scopes = [
            f"{channel}/{flow}"
            for channel, flow in SCOPES
            if _legacy_profile(
                organizacion_id=tenant_id,
                channel=channel,
                flow=flow,
                config=config,
            )
        ]
        print(
            f"{tenant_id}: legacy={','.join(source_scopes) or 'ninguno'}; "
            f"defaults={len(SCOPES) - len(source_scopes)}"
        )
        if apply_changes:
            await ensure_default_tenant_assistant_prompts(
                repo=repo,
                organizacion_id=tenant_id,
            )
            migrated += 1

    if apply_changes:
        print(f"Perfiles verificados/provisionados para {migrated} tenant(s).")
    else:
        print("Modo de solo lectura. Agrega --apply para guardar los perfiles.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="guardar perfiles en Supabase")
    parser.add_argument("--organization-id", type=UUID, help="limitar a un tenant")
    args = parser.parse_args()
    return asyncio.run(
        run(apply_changes=args.apply, organization_id=args.organization_id)
    )


if __name__ == "__main__":
    raise SystemExit(main())
