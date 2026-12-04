from unittest.mock import AsyncMock, call
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response

from app.api.routes import crm


@pytest.mark.asyncio
async def test_contactar_rejects_ids_outside_the_selected_state_before_creating_a_batch(monkeypatch):
    prospecto_id = uuid4()
    repo = AsyncMock()
    repo.list_prospectos_by_ids.return_value = [
        {"id": str(prospecto_id), "estado_cve": "28", "estado_nombre": "Tamaulipas"}
    ]
    monkeypatch.setattr(crm, "_fetch_contact_templates", AsyncMock(return_value={}))
    monkeypatch.setattr(crm, "_resolve_contact_channels", lambda *args, **kwargs: ({"correo": {}}, {}))
    monkeypatch.setattr(crm, "_align_programacion_with_active_campaign_schedule", AsyncMock(return_value={}))
    payload = crm.ProspectoContactarPayload(
        prospecto_ids=[prospecto_id],
        filtros={"geo_estado": "02"},
        campana_id=uuid4(),
        canales=[{"canal": "correo", "template_id": uuid4()}],
    )

    with pytest.raises(HTTPException) as error:
        await crm.contactar_prospectos_legacy(
            repo=repo,
            _="ejecutar_busquedas",
            user_token="test-token",
            usuario_id=uuid4(),
            organizacion_id=uuid4(),
            idempotency_key=None,
            http_response=Response(),
            payload=payload,
        )

    assert error.value.status_code == 409
    assert error.value.detail == "prospectos_fuera_de_seleccion_geografica"
    assert repo.method_calls == [
        call.list_prospectos_by_ids(usuario_token="test-token", prospecto_ids=[prospecto_id])
    ]
