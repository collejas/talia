from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.api.routes.crm import CampaignAttributionPending, _get_cached_campanas_atribucion


@pytest.mark.asyncio
async def test_attribution_becomes_available_without_reenqueuing_pending_job():
    date_to = datetime.now(UTC)
    params = {
        "organizacion_id": uuid4(),
        "campana_id": uuid4(),
        "user_token": None,
        "date_from": date_to - timedelta(days=1),
        "date_to": date_to,
    }
    row = {"envios_totales": 576, "actualizado_en": date_to.isoformat()}
    repo = AsyncMock()
    repo.get_prospeccion_campana_atribucion_cache_rango.side_effect = [[], [], [row]]
    repo.get_prospeccion_campana_atribucion_job.side_effect = [None, {"estado": "procesando"}]

    for _ in range(2):
        with pytest.raises(CampaignAttributionPending):
            await _get_cached_campanas_atribucion(repo=repo, **params)

    assert await _get_cached_campanas_atribucion(repo=repo, **params) == [row]
    repo.enqueue_prospeccion_campana_atribucion_job.assert_awaited_once()


@pytest.mark.asyncio
async def test_general_report_waits_for_campaigns_after_parent_finishes():
    date_to = datetime.now(UTC)
    repo = AsyncMock()
    repo.get_prospeccion_campana_atribucion_cache_rango.return_value = []
    repo.get_prospeccion_campana_atribucion_job.side_effect = [
        None,
        {"estado": "completado", "completado_en": date_to.isoformat()},
        {"estado": "pendiente"},
    ]

    with pytest.raises(CampaignAttributionPending):
        await _get_cached_campanas_atribucion(
            repo=repo,
            user_token=None,
            organizacion_id=uuid4(),
            campana_id=None,
            date_from=date_to - timedelta(days=1),
            date_to=date_to,
        )

    assert repo.get_prospeccion_campana_atribucion_job.await_args.kwargs["pending_campaigns"]
    repo.enqueue_prospeccion_campana_atribucion_job.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("rows", [[], [{"envios_totales": 576}]])
async def test_completed_attribution_can_have_zero_rows_or_have_just_published(rows):
    date_to = datetime.now(UTC)
    repo = AsyncMock()
    repo.get_prospeccion_campana_atribucion_cache_rango.side_effect = [[], rows]
    repo.get_prospeccion_campana_atribucion_job.return_value = {
        "estado": "completado",
        "completado_en": date_to.isoformat(),
    }

    assert await _get_cached_campanas_atribucion(
        repo=repo,
        user_token=None,
        organizacion_id=uuid4(),
        campana_id=uuid4(),
        date_from=date_to - timedelta(days=1),
        date_to=date_to,
    ) == rows
    repo.enqueue_prospeccion_campana_atribucion_job.assert_not_awaited()
