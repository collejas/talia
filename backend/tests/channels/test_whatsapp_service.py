"""Pruebas unitarias para la lógica del servicio de WhatsApp."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from typing import Any
from uuid import UUID

import pytest

from app.assistants.runtime import AssistantSpec
from app.channels.whatsapp import schemas, service
from app.services import tenant_runtime


def _build_sample_message() -> schemas.WhatsAppIncomingMessage:
    return schemas.WhatsAppIncomingMessage(
        message_sid="SM-inbound",
        from_number="whatsapp:+521111111111",
        to_number="whatsapp:+521000000000",
        body="Hola",
        wa_id="521111111111",
        profile_name="Test User",
        num_media=0,
        media=[],
        raw_payload={},
    )


async def _async_none(*_: object, **__: object) -> None:
    return None


async def _async_false(*_: object, **__: object) -> bool:
    return False


def _close_background_coroutine(coro: Any) -> None:
    coro.close()


def _async_return(value: Any):
    async def _inner(*_: object, **__: object) -> Any:
        return value

    return _inner


@pytest.mark.asyncio
async def test_post_send_tasks_close_lead_wins_over_stale_open_state(monkeypatch) -> None:
    conversation_id = str(UUID(int=1))
    persona_id = str(UUID(int=2))
    org_id = str(UUID(int=3))
    scheduled = []

    async def fake_fetch_conversation(_conversation_id: str):
        return {"organizacion_id": org_id, "estado": "abierta"}

    async def fake_schedule_close(**kwargs: Any):
        scheduled.append(("close", kwargs))
        return {"scheduled_reason": kwargs["reason"]}

    async def fake_schedule_followup(**kwargs: Any):
        scheduled.append(("followup", kwargs))
        return {"scheduled_reason": kwargs["reason"]}

    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(
        "app.services.whatsapp_followups.schedule_conversation_close",
        fake_schedule_close,
    )
    monkeypatch.setattr(
        "app.services.whatsapp_followups.schedule_customer_followup",
        fake_schedule_followup,
    )

    await service._run_post_send_tasks(
        conversation_id=conversation_id,
        persona_id=persona_id,
        conversation_meta={},
        message=_build_sample_message(),
        whatsapp_settings=SimpleNamespace(),
        organizacion_id=UUID(org_id),
        resolved_persona_org=org_id,
        inbound_message_id="inbound-1",
        welcome_document_sent_by_tool=False,
        ensure_opportunity=False,
        close_lead_executed=True,
    )

    assert [kind for kind, _ in scheduled] == ["close"]
    assert scheduled[0][1]["reason"] == "close_lead_timeout"


def test_whatsapp_runtime_uses_global_meta_credentials(monkeypatch) -> None:
    monkeypatch.setattr(tenant_runtime.settings, "meta_system_user_access_token", "global-token")
    monkeypatch.setattr(tenant_runtime.settings, "whatsapp_meta_verify_token", "verify#token")
    monkeypatch.setattr(tenant_runtime.settings, "meta_app_secret", "global-app-secret")
    monkeypatch.setattr(tenant_runtime.settings, "meta_graph_api_version", "v25.0")

    runtime = tenant_runtime.WhatsappRuntimeSettings.from_settings()

    assert runtime.meta_page_access_token == "global-token"
    assert runtime.meta_verify_token == "verify#token"
    assert runtime.meta_app_secret == "global-app-secret"
    assert runtime.meta_graph_api_version == "v25.0"


@pytest.mark.asyncio
async def test_whatsapp_runtime_reads_tenant_simple_greeting(monkeypatch) -> None:
    async def fake_get_org_config(**_: object) -> dict[str, Any]:
        return {"whatsapp": {"simple_greeting": "  Hola personalizado  "}}

    monkeypatch.setattr(tenant_runtime, "get_org_config", fake_get_org_config)

    runtime = await tenant_runtime.get_whatsapp_runtime_settings(
        organizacion_id=UUID("7608c713-a9fb-460e-8b00-5878591b90d7"),
        force_refresh=True,
    )

    assert runtime.simple_greeting == "Hola personalizado"


def test_booking_confirmation_hint_detects_te_esperamos() -> None:
    text = "Perfecto, Juan. Queda todo listo, te esperamos el lunes a las 9 am."
    assert service._looks_like_booking_confirmation(text) is True


def test_booking_confirmation_hint_ignores_non_booking_text() -> None:
    text = "Te comparto informacion general del fraccionamiento y modelos."
    assert service._looks_like_booking_confirmation(text) is False


def test_compact_whatsapp_reply_preserves_line_breaks_for_lists() -> None:
    text = "Pregunta:\n\n• Fraccionamientos\n• Naves industriales\n• Otros"

    assert service._compact_whatsapp_reply(text) == text


def test_inbound_burst_debounce_skips_greeting() -> None:
    assert service._resolve_inbound_burst_debounce_seconds("hola") == 0.0
    assert service._resolve_inbound_burst_debounce_seconds("hola buen dia") == 0.0


@pytest.mark.asyncio
async def test_simple_greeting_uses_tenant_override(monkeypatch) -> None:
    monkeypatch.setattr(service, "_resolve_whatsapp_brand_name", _async_return("Marca predeterminada"))

    result = await service._build_simple_greeting_reply(
        UUID("7608c713-a9fb-460e-8b00-5878591b90d7"),
        "Hola, soy Cinthia. ¿Con quién tengo el gusto?",
    )

    assert result == "Hola, soy Cinthia. ¿Con quién tengo el gusto?"


@pytest.mark.asyncio
async def test_simple_greeting_falls_back_to_brand_default(monkeypatch) -> None:
    monkeypatch.setattr(service, "_resolve_whatsapp_brand_name", _async_return("Marca predeterminada"))

    result = await service._build_simple_greeting_reply(UUID("7608c713-a9fb-460e-8b00-5878591b90d7"))

    assert result == (
        "Hola, soy Tal-IA de Marca predeterminada. ¿Con quién tengo el gusto? "
        "Por favor, compárteme tu nombre y apellido."
    )


def test_inbound_burst_debounce_uses_fast_window_for_short_complete_message() -> None:
    assert service._resolve_inbound_burst_debounce_seconds("quiero info") == 0.35


def test_inbound_burst_debounce_keeps_long_window_for_trailing_fragment() -> None:
    assert service._resolve_inbound_burst_debounce_seconds("me interesa pero") == 1.2


def test_inbound_burst_debounce_skips_complete_sentence_with_punctuation() -> None:
    assert service._resolve_inbound_burst_debounce_seconds("me interesa un terreno.") == 0.0


def test_match_pending_slot_choice_matches_tomorrow_typo_and_compact_time() -> None:
    tomorrow = (service.datetime.now(service.timezone.utc).date() + service.timedelta(days=1)).isoformat()
    pending_slots = [
        {
            "slot_id": "slot-9am",
            "start_at": "2026-07-16T09:00:00+00:00",
            "timezone": "UTC",
            "local_date": tomorrow,
            "local_time": "9:00 am",
        },
        {
            "slot_id": "slot-11am",
            "start_at": "2026-07-16T11:00:00+00:00",
            "timezone": "UTC",
            "local_date": tomorrow,
            "local_time": "11:00 am",
        },
    ]

    matched = service._match_pending_slot_choice("manan a las 9 am", pending_slots)

    assert matched is not None
    assert matched["slot_id"] == "slot-9am"


def test_build_openai_input_avoids_redundant_crm_lines_when_summary_exists() -> None:
    message = schemas.WhatsAppIncomingMessage(
        message_sid="SM-name",
        from_number="whatsapp:+521111111111",
        to_number="whatsapp:+521000000000",
        body="Luis Perez",
        wa_id="521111111111",
        profile_name="Visitante",
        num_media=0,
        media=[],
        raw_payload={},
    )
    repeated_summary = (
        "El cliente está interesado en adquirir terrenos, lo que indica una necesidad principal "
        "de inversión en bienes raíces."
    )
    payload = service._build_openai_input(
        message,
        context_data={
            "contact": {
                "nombre_completo": "Luis Perez",
                "telefono_principal_e164": "+5214441302811",
                "estado": "activo",
                "necesidad_proposito": repeated_summary,
                "notes": "Resumen inferido por inactividad: " + repeated_summary,
                "persona_datos": {
                    "ubicacion": {
                        "nom_ent": "San Luis Potosí",
                        "nom_mun": "San Luis Potosí",
                        "lada": "444",
                    }
                },
            },
            "opportunity": {
                "titulo": repeated_summary,
                "estado": "abierta",
                "etapa": {"nombre": "Captado", "codigo": "captado", "categoria": "abierta"},
                "descripcion": repeated_summary,
                "metadata": {"project_name": repeated_summary},
            },
            "conversation": {"inbox_context": {"welcome_document_sent": True}},
        },
        summary_text=repeated_summary,
        summary_created_en="2026-07-15T17:20:45.690444+00:00",
    )

    text = payload[-1]["content"][0]["text"]
    assert "- Notas puntuales:" not in text
    assert "- Necesidad principal:" not in text
    assert "- Título:" not in text
    assert "- Descripción:" not in text
    assert "- Proyecto:" not in text
    assert "Resumen previo (2026-07-15T17:20:45.690444+00:00):" in text


def test_build_openai_input_preserves_local_history_when_response_chain_is_missing() -> None:
    message = schemas.WhatsAppIncomingMessage(
        message_sid="SM-current",
        from_number="whatsapp:+521111111111",
        to_number="whatsapp:+521000000000",
        body="Con Pedro Martinez, me interesa un terreno.",
        wa_id="521111111111",
        profile_name="Visitante",
        num_media=0,
        media=[],
        raw_payload={},
    )

    payload = service._build_openai_input(
        message,
        history_messages=[
            {"id": "m1", "direccion": "entrante", "texto": "Hola"},
            {"id": "m2", "direccion": "saliente", "texto": "Hola, soy Tal-IA."},
        ],
    )

    assert [item["role"] for item in payload] == ["user", "assistant", "user"]
    assert payload[0]["content"][0]["text"] == "Hola"
    assert payload[0]["content"][0]["type"] == "input_text"
    assert payload[1]["content"][0]["text"] == "Hola, soy Tal-IA."
    assert payload[1]["content"][0]["type"] == "output_text"
    assert payload[2]["content"][0]["text"].startswith("Con Pedro Martinez")


@pytest.mark.asyncio
async def test_handle_incoming_message_records_sales_ack(monkeypatch) -> None:
    """Los acuses del botón de vendedor no deben disparar al asistente."""
    message = schemas.WhatsAppIncomingMessage(
        message_sid="SM-ack",
        from_number="whatsapp:+5215550000000",
        to_number="whatsapp:+521000000000",
        body="Aceptar",
        wa_id="5215550000000",
        profile_name="Seller",
        num_media=0,
        media=[],
        raw_payload={"ButtonPayload": "Aceptar", "ButtonText": "Aceptar"},
    )

    class RepoStub:
        def __init__(self) -> None:
            self.updated: dict[str, Any] | None = None

        async def find_sales_rep_by_phone(self, *, phone_e164: str | None) -> dict[str, Any] | None:
            assert phone_e164 == "+5215550000000"
            return {
                "usuario_id": UUID("00000000-0000-0000-0000-0000000000aa"),
                "organizacion_ids": [UUID("00000000-0000-0000-0000-0000000000bb")],
            }

        async def find_pending_sales_assignment(
            self,
            *,
            vendedor_id: UUID,
            organizacion_ids: list[UUID] | None = None,
        ) -> dict[str, Any] | None:
            assert str(vendedor_id) == "00000000-0000-0000-0000-0000000000aa"
            assert organizacion_ids is not None
            return {
                "id": "00000000-0000-0000-0000-0000000000cc",
                "metadata": {},
            }

        async def update_sales_assignment_ack(
            self,
            *,
            assignment_id: UUID,
            ack_user_id: UUID,
            ack_time,
            ack_via: str,
            metadata: dict[str, Any] | None = None,
        ) -> None:
            self.updated = {
                "assignment_id": assignment_id,
                "ack_user_id": ack_user_id,
                "ack_time": ack_time,
                "ack_via": ack_via,
                "metadata": metadata,
            }

    repo = RepoStub()
    monkeypatch.setattr(service, "CRMRepository", lambda: repo)

    async def fail_register(**_: object):
        raise AssertionError("register_whatsapp_message no debe invocarse en acuse")

    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service.storage, "register_whatsapp_message", fail_register)

    await service.handle_incoming_message(message)

    assert repo.updated is not None
    assert repo.updated["ack_via"] == "whatsapp_quick_reply"
    assert repo.updated["metadata"]["acknowledgement"]["button_payload"] == "Aceptar"


@pytest.mark.asyncio
async def test_handle_incoming_message_respects_manual_mode(monkeypatch) -> None:
    """Cuando la conversación está en modo manual no debe invocar al asistente."""
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", _async_none)
    monkeypatch.setattr(service, "_schedule_background_coroutine", _close_background_coroutine)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)

    register_calls: list[dict[str, object]] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": None,
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": True,
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    called = {"assistant": False}

    async def fake_generate(**kwargs):
        called["assistant"] = True
        return service.AssistantReply(text="ok", openai_conversation_id=None, response_id=None)

    ensure_calls: list[dict[str, Any]] = []

    async def fake_ensure_conversation_opportunity(*_: object, **kwargs: object):
        ensure_calls.append(kwargs)
        return {
            "oportunidad_id": "opp-1",
            "restart_created": False,
            "restart_sequence": 1,
        }

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(
        service.storage,
        "ensure_conversation_opportunity",
        fake_ensure_conversation_opportunity,
    )
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)

    await service.handle_incoming_message(message)

    assert called["assistant"] is False
    assert register_calls and register_calls[0]["webhook_payload"] == message.raw_payload
    assert register_calls[0]["organizacion_id"] == "org-test"
    assert ensure_calls
    assert ensure_calls[0]["include_restart_metadata"] is True


@pytest.mark.asyncio
async def test_handle_incoming_message_sends_reply(monkeypatch) -> None:
    """Flujo completo exitoso registra mensajes entrante y saliente."""
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", _async_none)
    monkeypatch.setattr(service, "_schedule_background_coroutine", _close_background_coroutine)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)

    register_calls: list[dict] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": kwargs.get("metadata", {}).get("openai_conversation_id"),
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    async def fake_generate(**kwargs):
        return service.AssistantReply(
            text="Respuesta automática",
            openai_conversation_id="conv-openai",
            response_id="resp-1",
        )

    async def fake_send(**kwargs):
        return service.TwilioSendResult(sid="SM-out", status="sent")

    ensure_calls: list[dict[str, Any]] = []

    async def fake_ensure_conversation_opportunity(*_: object, **kwargs: object):
        ensure_calls.append(kwargs)
        return {
            "oportunidad_id": "opp-1",
            "restart_created": False,
            "restart_sequence": 1,
        }

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(
        service.storage,
        "ensure_conversation_opportunity",
        fake_ensure_conversation_opportunity,
    )
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)

    await service.handle_incoming_message(message)

    assert len(register_calls) == 2
    assert register_calls[1]["direction"] == "saliente"
    assert register_calls[1]["body"] == "Respuesta automática"
    assert register_calls[0]["webhook_payload"] == message.raw_payload
    assert "webhook_payload" not in register_calls[1]
    assert register_calls[0]["organizacion_id"] == "org-test"
    assert register_calls[1]["organizacion_id"] == "org-test"
    assert ensure_calls
    assert ensure_calls[0]["include_restart_metadata"] is True


@pytest.mark.asyncio
async def test_handle_incoming_message_skips_post_send_tasks_for_negation(monkeypatch) -> None:
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", _async_none)
    monkeypatch.setattr(service, "_schedule_background_coroutine", _close_background_coroutine)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)

    register_calls: list[dict[str, Any]] = []
    post_send_calls: list[dict[str, Any]] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": kwargs.get("metadata", {}).get("openai_conversation_id"),
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
            "inbox_context": {},
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    async def fake_generate(**kwargs):
        return service.AssistantReply(
            text="Perfecto, gracias por tu tiempo. Si en algún momento quieres explorar cómo automatizar tu atención, con gusto te ayudo. ¡Excelente día!",
            openai_conversation_id="conv-openai",
            response_id="resp-1",
            tools_called=["mark_lost_negacion"],
        )

    async def fake_send(**kwargs):
        return service.TwilioSendResult(sid="SM-out", status="sent")

    async def fake_post_send_tasks(**kwargs):
        post_send_calls.append(kwargs)

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)
    monkeypatch.setattr(service, "_run_post_send_tasks", fake_post_send_tasks)

    await service.handle_incoming_message(message)

    assert len(register_calls) == 2
    assert register_calls[1]["direction"] == "saliente"
    assert register_calls[1]["body"].startswith("Perfecto, gracias por tu tiempo")
    assert post_send_calls == []


@pytest.mark.asyncio
async def test_handle_incoming_message_sends_presentation_document_on_first_turn(monkeypatch) -> None:
    """En el primer turno con el prompt de presentación, el backend envía el PDF y marca contexto."""
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service, "_send_whatsapp_read_indicator", _async_false)
    monkeypatch.setattr(service, "_send_whatsapp_typing_indicator", _async_false)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)
    background_tasks: list[asyncio.Task[Any]] = []

    def run_background_now(coro: Any) -> None:
        background_tasks.append(asyncio.create_task(coro))

    monkeypatch.setattr(service, "_schedule_background_coroutine", run_background_now)
    monkeypatch.setattr(
        service.tenant_runtime,
        "get_whatsapp_runtime_settings",
        _async_return(
            SimpleNamespace(
                provider="twilio",
                prompt_version="1",
                welcome_document_prompt_version="1",
                prospeccion_prompt_version=None,
                inactivity_minutes=None,
                reengage_minutes=None,
                escalate_minutes=None,
                assistant_id=None,
                prompt_id=None,
                project_id=None,
                voice_api_key=None,
            )
        ),
    )

    register_calls: list[dict] = []
    send_calls: list[dict] = []
    merge_calls: list[dict] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        if kwargs.get("direction") == "entrante":
            return {
                "conversation_id": "conv-1",
                "contact_id": "contact-1",
                "openai_conversation_id": None,
            }
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": "conv-openai",
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
            "inbox_context": {},
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id, "organizacion_id": "org-test"}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    async def fake_generate(**kwargs):
        return service.AssistantReply(
            text="¡Hola! Gracias por contactar con Gran Peñón.",
            openai_conversation_id="conv-openai",
            response_id="resp-1",
        )

    async def fake_send(**kwargs):
        send_calls.append(kwargs)
        return service.TwilioSendResult(sid="SM-out", status="sent")

    async def fake_ensure_conversation_opportunity(*_: object, **kwargs: object):
        return {
            "oportunidad_id": "opp-1",
            "restart_created": False,
            "restart_sequence": 1,
        }

    async def fake_resolve_docs(**kwargs):
        return [
            {
                "id": "doc-1",
                "title": "presentacion",
                "channel_scope": "whatsapp",
                "category": "presentacion",
                "mime": "application/pdf",
                "url": "https://example.com/presentacion.pdf",
                "delivery_url": "https://example.com/presentacion.pdf",
            }
        ]

    async def fake_merge_context(conversation_id: str, patch: dict):
        merge_calls.append({"conversation_id": conversation_id, "patch": patch})
        return {"id": conversation_id, "inbox_context": patch}

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(service.storage, "ensure_conversation_opportunity", fake_ensure_conversation_opportunity)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", fake_merge_context)
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)
    monkeypatch.setattr(service.assistant_document_delivery, "resolve_documents_for_context", fake_resolve_docs)

    await service.handle_incoming_message(message)
    if background_tasks:
        await asyncio.gather(*background_tasks)

    assert len(send_calls) == 2
    assert send_calls[0]["body"] == "¡Hola! Gracias por contactar con Gran Peñón."
    assert send_calls[0]["attachments"] is None
    assert send_calls[1]["body"] is None
    assert send_calls[1]["attachments"] and send_calls[1]["attachments"][0]["mime"] == "application/pdf"
    assert merge_calls
    welcome_patches = [call["patch"] for call in merge_calls if "welcome_document_sent" in call["patch"]]
    assert welcome_patches
    assert welcome_patches[0]["welcome_document_sent"] is True
    assert welcome_patches[0]["welcome_document_channel"] == "whatsapp"
    assert len(register_calls) == 2


@pytest.mark.asyncio
async def test_handle_incoming_message_falls_back_to_first_whatsapp_document_when_presentation_missing(
    monkeypatch,
) -> None:
    """Si no existe presentación, el backend toma el primer documento activo disponible."""
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service, "_send_whatsapp_read_indicator", _async_false)
    monkeypatch.setattr(service, "_send_whatsapp_typing_indicator", _async_false)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)
    background_tasks: list[asyncio.Task[Any]] = []

    def run_background_now(coro: Any) -> None:
        background_tasks.append(asyncio.create_task(coro))

    monkeypatch.setattr(service, "_schedule_background_coroutine", run_background_now)
    monkeypatch.setattr(
        service.tenant_runtime,
        "get_whatsapp_runtime_settings",
        _async_return(
            SimpleNamespace(
                provider="twilio",
                prompt_version="2",
                welcome_document_prompt_version="2",
                prospeccion_prompt_version=None,
                inactivity_minutes=None,
                reengage_minutes=None,
                escalate_minutes=None,
                assistant_id=None,
                prompt_id=None,
                project_id=None,
                voice_api_key=None,
            )
        ),
    )

    send_calls: list[dict] = []
    resolve_calls: list[dict] = []

    async def fake_register(**kwargs):
        if kwargs.get("direction") == "entrante":
            return {
                "conversation_id": "conv-1",
                "contact_id": "contact-1",
                "openai_conversation_id": None,
            }
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": "conv-openai",
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
            "inbox_context": {},
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id, "organizacion_id": "org-test"}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    async def fake_generate(**kwargs):
        return service.AssistantReply(
            text="Hola.",
            openai_conversation_id="conv-openai",
            response_id="resp-1",
        )

    async def fake_send(**kwargs):
        send_calls.append(kwargs)
        return service.TwilioSendResult(sid="SM-out", status="sent")

    async def fake_ensure_conversation_opportunity(*_: object, **kwargs: object):
        return {
            "oportunidad_id": "opp-1",
            "restart_created": False,
            "restart_sequence": 1,
        }

    async def fake_resolve_docs(**kwargs):
        resolve_calls.append(kwargs)
        if kwargs.get("category") == "presentacion":
            return []
        return [
            {
                "id": "doc-2",
                "title": "porta-mezquite",
                "channel_scope": "whatsapp",
                "category": "general",
                "mime": "application/pdf",
                "url": "https://example.com/porta-mezquite.pdf",
                "delivery_url": "https://example.com/porta-mezquite.pdf",
            }
        ]

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(service.storage, "ensure_conversation_opportunity", fake_ensure_conversation_opportunity)
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)
    monkeypatch.setattr(service.assistant_document_delivery, "resolve_documents_for_context", fake_resolve_docs)

    await service.handle_incoming_message(message)
    if background_tasks:
        await asyncio.gather(*background_tasks)

    assert len(send_calls) == 2
    assert resolve_calls[0]["category"] == "presentacion"
    assert resolve_calls[1]["category"] is None
    assert send_calls[1]["attachments"] and send_calls[1]["attachments"][0]["url"] == "https://example.com/porta-mezquite.pdf"


@pytest.mark.asyncio
async def test_handle_incoming_message_notifies_on_restart(monkeypatch) -> None:
    """Cuando se crea una oportunidad por reinicio se notifica al vendedor."""
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", _async_none)
    monkeypatch.setattr(service, "_schedule_background_coroutine", _close_background_coroutine)
    monkeypatch.setattr(service, "_is_simple_greeting_message", lambda *args, **kwargs: False)

    async def fake_register(**_: object):
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": None,
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
        }

    async def fake_fetch_persona(contact_id: str):
        return {"id": contact_id, "organizacion_id": "org-test"}

    async def fake_fetch_persona_identities(contact_id: str):
        return []

    async def fake_generate(**kwargs):
        return service.AssistantReply(
            text="Respuesta",
            openai_conversation_id="conv-openai",
            response_id="resp-1",
        )

    async def fake_send(**kwargs):
        return service.TwilioSendResult(sid="SM-out", status="sent")

    async def fake_ensure_conversation_opportunity(*_: object, **kwargs: object):
        return {
            "oportunidad_id": "opp-99",
            "restart_created": True,
            "restart_sequence": 3,
        }

    notify_calls: dict[str, Any] = {}

    async def fake_notify_sales_rep(**kwargs: object):
        notify_calls["trigger"] = kwargs.get("trigger")
        notify_calls["extra"] = kwargs.get("extra")

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service.storage, "fetch_persona", fake_fetch_persona)
    monkeypatch.setattr(service.storage, "fetch_persona_identities", fake_fetch_persona_identities)
    monkeypatch.setattr(service.storage, "ensure_conversation_opportunity", fake_ensure_conversation_opportunity)
    monkeypatch.setattr(service, "_generate_assistant_reply", fake_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)
    monkeypatch.setattr(service.whatsapp_tools, "_notify_sales_rep", fake_notify_sales_rep)

    await service.handle_incoming_message(message)

    assert notify_calls["trigger"] == "restart_conversation"
    assert notify_calls["extra"]["restart_sequence"] == 3


@pytest.mark.asyncio
async def test_handle_incoming_message_fast_paths_simple_greeting(monkeypatch) -> None:
    message = _build_sample_message()

    monkeypatch.setattr(service.settings, "whatsapp_default_organizacion_id", "org-test")
    monkeypatch.setattr(service.settings, "whatsapp_phone_org_map", {})
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-test"))
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", _async_none)
    monkeypatch.setattr(service, "_resolve_whatsapp_brand_name", _async_return("Gran Peñón"))
    monkeypatch.setattr(service, "_send_whatsapp_read_indicator", _async_false)
    monkeypatch.setattr(service, "_send_whatsapp_typing_indicator", _async_false)

    background_tasks: list[asyncio.Task[Any]] = []

    def run_background_now(coro: Any) -> None:
        background_tasks.append(asyncio.create_task(coro))

    monkeypatch.setattr(service, "_schedule_background_coroutine", run_background_now)

    register_calls: list[dict[str, Any]] = []
    post_send_calls: list[dict[str, Any]] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        return {
            "conversation_id": "conv-1",
            "contact_id": "contact-1",
            "openai_conversation_id": kwargs.get("metadata", {}).get("openai_conversation_id"),
        }

    async def fake_fetch_conversation(conversation_id: str):
        return {
            "id": conversation_id,
            "contact_id": "contact-1",
            "manual_override": False,
            "openai_conversation_id": None,
            "last_response_id": None,
            "inbox_context": {},
        }

    async def fake_send(**kwargs):
        return service.TwilioSendResult(sid="SM-out", status="sent")

    async def fail_generate(**kwargs):
        raise AssertionError("El saludo simple no debe invocar OpenAI")

    async def fake_post_send_tasks(**kwargs):
        post_send_calls.append(kwargs)

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "fetch_conversation", fake_fetch_conversation)
    monkeypatch.setattr(service, "_generate_assistant_reply", fail_generate)
    monkeypatch.setattr(service, "_send_whatsapp_reply", fake_send)
    monkeypatch.setattr(service, "_run_post_send_tasks", fake_post_send_tasks)

    await service.handle_incoming_message(message)
    if background_tasks:
        await asyncio.gather(*background_tasks)

    assert len(register_calls) == 2
    assert register_calls[1]["direction"] == "saliente"
    assert register_calls[1]["body"] == (
        "Hola, soy Tal-IA de Gran Peñón. ¿Con quién tengo el gusto? "
        "Por favor, compárteme tu nombre y apellido."
    )
    assert post_send_calls
    assert post_send_calls[0]["ensure_opportunity"] is True


@pytest.mark.asyncio
async def test_structured_fast_path_company_name_returns_slots(monkeypatch) -> None:
    recent_messages = [
        {"id": "m1", "direccion": "saliente", "texto": "Gracias, Antonia. ¿Me confirmas el nombre de tu empresa?"},
    ]
    merged_context: list[dict[str, Any]] = []

    async def fake_fetch_recent_messages(*_: object, **__: object):
        return recent_messages

    async def fake_update_persona(*_: object, **__: object):
        return None

    async def fake_merge_conversation_inbox_context(conversation_id: str, patch: dict[str, Any]) -> None:
        assert conversation_id == "conv-1"
        merged_context.append(patch)

    async def fake_list_demo_slots(arguments: dict[str, Any], context: Any) -> dict[str, Any]:
        assert arguments == {}
        assert context.conversation_id == "conv-1"
        return {
            "slots": [
                {
                    "slot_id": "slot-1",
                    "start_at": "2026-07-16T15:00:00+00:00",
                    "timezone": "UTC",
                },
                {
                    "slot_id": "slot-2",
                    "start_at": "2026-07-16T17:00:00+00:00",
                    "timezone": "UTC",
                },
            ]
        }

    scheduled_coroutines: list[Any] = []

    monkeypatch.setattr(service.storage, "fetch_recent_messages", fake_fetch_recent_messages)
    monkeypatch.setattr(service.storage, "update_persona", fake_update_persona)
    monkeypatch.setattr(
        service.storage,
        "merge_conversation_inbox_context",
        fake_merge_conversation_inbox_context,
    )
    monkeypatch.setattr(service.whatsapp_tools, "_handle_list_demo_slots", fake_list_demo_slots)
    monkeypatch.setattr(
        service.whatsapp_tools,
        "_refresh_opportunity_context_from_persona",
        _async_none,
    )
    monkeypatch.setattr(service, "_schedule_background_coroutine", lambda coro: scheduled_coroutines.append(coro))

    reply = await service._maybe_build_structured_fast_reply(
        conversation_id="conv-1",
        persona_id="persona-1",
        persona_record={"id": "persona-1", "nombre_completo": "Antonia Urdueña"},
        conversation_meta={"last_response_id": "resp-1", "inbox_context": {}},
        message=schemas.WhatsAppIncomingMessage(
            message_sid="SM-company",
            from_number="whatsapp:+521111111111",
            to_number="whatsapp:+521000000000",
            body="Amix manufacturing",
            wa_id="521111111111",
            profile_name="Antonia",
            num_media=0,
            media=[],
            raw_payload={},
        ),
        organizacion_id=None,
    )

    for coro in scheduled_coroutines:
        coro.close()

    assert reply is not None
    assert reply.tools_called == ["set_company_name", "list_demo_slots"]
    assert "Tengo cita de diagnostico" in (reply.text or "")
    assert merged_context
    assert merged_context[0]["pending_booking_slots"][0]["slot_id"] == "slot-1"


@pytest.mark.asyncio
async def test_structured_fast_path_is_bypassed_when_agenda_disabled(monkeypatch) -> None:
    reply = await service._maybe_build_structured_fast_reply(
        conversation_id="conv-disabled",
        persona_id="persona-disabled",
        persona_record={"id": "persona-disabled", "nombre_completo": "Antonia Urdueña"},
        conversation_meta={"last_response_id": "resp-disabled", "inbox_context": {}},
        message=schemas.WhatsAppIncomingMessage(
            message_sid="SM-company-disabled",
            from_number="whatsapp:+521111111111",
            to_number="whatsapp:+521000000000",
            body="IMLUX",
            wa_id="521111111111",
            profile_name="Antonia",
            num_media=0,
            media=[],
            raw_payload={},
        ),
        organizacion_id=None,
        agenda_enabled=False,
    )

    assert reply is None


@pytest.mark.asyncio
async def test_structured_fast_path_information_email_schedules_background_send(monkeypatch) -> None:
    recent_messages = [
        {"id": "m1", "direccion": "saliente", "texto": "Perfecto, Antonia. ¿Hay algo más en lo que te pueda ayudar?"},
    ]
    scheduled_coroutines: list[Any] = []

    async def fake_fetch_recent_messages(*_: object, **__: object):
        return recent_messages

    monkeypatch.setattr(service.storage, "fetch_recent_messages", fake_fetch_recent_messages)
    monkeypatch.setattr(service, "_schedule_background_coroutine", lambda coro: scheduled_coroutines.append(coro))

    reply = await service._maybe_build_structured_fast_reply(
        conversation_id="conv-2",
        persona_id="persona-2",
        persona_record={
            "id": "persona-2",
            "nombre_completo": "Antonia Urdueña",
            "correo_principal": "collejas1@gmail.com",
        },
        conversation_meta={
            "last_response_id": "resp-2",
            "inbox_context": {"welcome_document_sent": True},
        },
        message=schemas.WhatsAppIncomingMessage(
            message_sid="SM-email",
            from_number="whatsapp:+521111111111",
            to_number="whatsapp:+521000000000",
            body="Me puedes enviar la información que me enviaste al inicio, pero a mi correo?",
            wa_id="521111111111",
            profile_name="Antonia",
            num_media=0,
            media=[],
            raw_payload={},
        ),
        organizacion_id=None,
    )

    for coro in scheduled_coroutines:
        coro.close()

    assert reply is not None
    assert reply.tools_called == ["send_information_email"]
    assert "Te la envío al correo" in (reply.text or "")
    assert len(scheduled_coroutines) == 1


@pytest.mark.asyncio
async def test_structured_fast_path_pending_slot_selection_schedules_demo(monkeypatch) -> None:
    tomorrow = (service.datetime.now(service.timezone.utc).date() + service.timedelta(days=1)).isoformat()
    recent_messages = [
        {"id": "m1", "direccion": "saliente", "texto": "Perfecto. Tengo cita de diagnostico mañana a las 9:00 am o mañana a las 11:00 am. ¿Cual te acomoda mas?"},
    ]
    merged_context: list[dict[str, Any]] = []

    async def fake_fetch_recent_messages(*_: object, **__: object):
        return recent_messages

    async def fake_merge_conversation_inbox_context(conversation_id: str, patch: dict[str, Any]) -> None:
        assert conversation_id == "conv-3"
        merged_context.append(patch)

    async def fake_schedule_demo(arguments: dict[str, Any], context: Any) -> dict[str, Any]:
        assert context.conversation_id == "conv-3"
        assert arguments["slot_id"] == "slot-9am"
        return {"start_at": arguments["start_at"], "timezone": "UTC"}

    monkeypatch.setattr(service.storage, "fetch_recent_messages", fake_fetch_recent_messages)
    monkeypatch.setattr(
        service.storage,
        "merge_conversation_inbox_context",
        fake_merge_conversation_inbox_context,
    )
    monkeypatch.setattr(service.whatsapp_tools, "_handle_schedule_demo", fake_schedule_demo)

    reply = await service._maybe_build_structured_fast_reply(
        conversation_id="conv-3",
        persona_id="persona-3",
        persona_record={
            "id": "persona-3",
            "nombre_completo": "Antonia Urdueña",
            "correo_principal": "collejas1@gmail.com",
        },
        conversation_meta={
            "last_response_id": "resp-3",
            "inbox_context": {
                "pending_booking_slots": [
                    {
                        "slot_id": "slot-9am",
                        "start_at": "2026-07-16T09:00:00+00:00",
                        "timezone": "UTC",
                        "local_date": tomorrow,
                        "local_time": "9:00 am",
                    },
                    {
                        "slot_id": "slot-11am",
                        "start_at": "2026-07-16T11:00:00+00:00",
                        "timezone": "UTC",
                        "local_date": tomorrow,
                        "local_time": "11:00 am",
                    },
                ],
            },
        },
        message=schemas.WhatsAppIncomingMessage(
            message_sid="SM-slot",
            from_number="whatsapp:+521111111111",
            to_number="whatsapp:+521000000000",
            body="manan a las 9 am",
            wa_id="521111111111",
            profile_name="Antonia",
            num_media=0,
            media=[],
            raw_payload={},
        ),
        organizacion_id=None,
    )

    assert reply is not None
    assert reply.tools_called == ["schedule_demo"]
    assert "Tu cita quedó agendada" in (reply.text or "")
    assert merged_context[-1]["pending_booking_slots"] is None


@pytest.mark.asyncio
async def test_handle_incoming_message_prefers_phone_number_id_over_display_number(monkeypatch) -> None:
    """El inbound Meta debe resolver el tenant por `phone_number_id` primero."""
    message = schemas.MetaWhatsAppIncomingMessage(
        message_sid="SM-meta",
        from_number="whatsapp:+521111111111",
        to_number="+5214443891655",
        phone_number_id="1139218909270276",
        body="Hola",
        wa_id="521111111111",
        profile_name="Cliente",
        num_media=0,
        media=[],
        raw_payload={},
    )

    monkeypatch.setattr(service, "_maybe_handle_sales_acknowledgement", _async_false)
    monkeypatch.setattr(service.storage, "fetch_message_by_twilio_sid", _async_none)
    monkeypatch.setattr(service, "resolve_whatsapp_organizacion", _async_return("org-display"))
    monkeypatch.setattr(
        service,
        "resolve_whatsapp_organizacion_by_phone_number_id",
        _async_return("org-phone-id"),
    )
    monkeypatch.setattr(
        service.tenant_runtime,
        "get_whatsapp_runtime_settings",
        _async_return(
            SimpleNamespace(
                provider="meta",
                inactivity_minutes=5,
                meta_phone_number_id="1139218909270276",
                meta_page_access_token="token",
                meta_graph_api_version="v21.0",
                meta_app_secret="secret",
            )
        ),
    )

    register_calls: list[dict[str, Any]] = []
    inbox_context_calls: list[tuple[str, dict[str, Any]]] = []

    async def fake_register(**kwargs):
        register_calls.append(kwargs)
        return {
            "conversation_id": "conv-meta",
            "contact_id": "contact-meta",
            "openai_conversation_id": None,
        }

    async def fake_coalesce(*_: object, **__: object):
        return False, message.body or "", {}

    async def fake_merge_inbox_context(conversation_id: str, patch: dict[str, Any]) -> None:
        inbox_context_calls.append((conversation_id, patch))

    monkeypatch.setattr(service.storage, "register_whatsapp_message", fake_register)
    monkeypatch.setattr(service.storage, "update_conversation", _async_none)
    monkeypatch.setattr(service.storage, "merge_conversation_inbox_context", fake_merge_inbox_context)
    monkeypatch.setattr(service, "_coalesce_inbound_burst", fake_coalesce)

    await service.handle_incoming_message(message, "meta_webhook")

    assert len(register_calls) == 1
    assert register_calls[0]["organizacion_id"] == "org-phone-id"
    assert register_calls[0]["webhook_payload"] == message.raw_payload
    assert inbox_context_calls == [
        (
            "conv-meta",
            {
                "meta_phone_number_id": "1139218909270276",
                "meta_display_phone_number": "+5214443891655",
            },
        )
    ]


@pytest.mark.asyncio
async def test_handle_incoming_message_repairs_duplicate_inbound_attribution(monkeypatch) -> None:
    message = _build_sample_message()

    repair_calls: list[dict[str, Any]] = []

    async def fake_repair(**kwargs):
        repair_calls.append(kwargs)
        return True

    async def fail_register(**_: object):
        raise AssertionError("register_whatsapp_message no debe ejecutarse para duplicados")

    monkeypatch.setattr(
        service.storage,
        "fetch_message_by_twilio_sid",
        _async_return(
            {
                "id": "msg-existing",
                "conversacion_id": "conv-dup",
                "organizacion_id": "00000000-0000-0000-0000-000000000001",
                "direccion": "entrante",
            }
        ),
    )
    monkeypatch.setattr(service, "_maybe_handle_sales_acknowledgement", _async_false)
    monkeypatch.setattr(service, "_maybe_repair_duplicate_inbound_publicidad_atribucion", fake_repair)
    monkeypatch.setattr(service.storage, "register_whatsapp_message", fail_register)
    monkeypatch.setattr(service, "CRMRepository", lambda: object())

    await service.handle_incoming_message(message)

    assert repair_calls
    assert repair_calls[0]["existing_message"]["conversacion_id"] == "conv-dup"
    assert repair_calls[0]["message"].message_sid == "SM-inbound"


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_uses_template_payload(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1139218909270276",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {}

    class FakeResponse:
        status_code = 200
        text = ""

        def json(self) -> dict[str, Any]:
            return {"messages": [{"id": "wamid.template.1"}]}

    class FakeClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> FakeResponse:
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body="Hola",
        template_name="grupo_gran_penon_bienvenida",
        template_language="es_MX",
        content_variables={"1": "Juan", "2": "Promoción"},
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
    )

    assert result.provider == "meta"
    assert result.sid == "wamid.template.1"
    assert captured["url"].endswith("/messages")
    assert captured["json"]["type"] == "template"
    assert captured["json"]["template"]["name"] == "grupo_gran_penon_bienvenida"
    assert captured["json"]["template"]["language"]["code"] == "es_MX"
    assert captured["json"]["template"]["components"][0]["type"] == "body"
    assert captured["json"]["template"]["components"][0]["parameters"][0]["text"] == "Juan"
    assert captured["json"]["template"]["components"][0]["parameters"][1]["text"] == "Promoción"


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_falls_back_to_text(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1139218909270276",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {}

    class FakeResponse:
        status_code = 200
        text = ""

        def json(self) -> dict[str, Any]:
            return {"messages": [{"id": "wamid.text.1"}]}

    class FakeClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> FakeResponse:
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body="Mensaje libre",
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
    )

    assert result.provider == "meta"
    assert result.sid == "wamid.text.1"
    assert captured["json"]["type"] == "text"
    assert captured["json"]["text"]["body"] == "Mensaje libre"


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_includes_graph_error_details(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1139218909270276",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    class FakeResponse:
        status_code = 400
        text = '{"error":{"message":"(#132000) Number of parameters does not match the expected number of params","type":"OAuthException","code":132000,"error_data":{"details":"template expects 6 parameters but 5 were provided"}}}'

        def json(self) -> dict[str, Any]:
            return {
                "error": {
                    "message": "(#132000) Number of parameters does not match the expected number of params",
                    "type": "OAuthException",
                    "code": 132000,
                    "error_data": {
                        "details": "template expects 6 parameters but 5 were provided",
                    },
                }
            }

    class FakeClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> FakeResponse:
            return FakeResponse()

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body="Hola",
        template_name="aviso_vendedor",
        template_language="es_MX",
        content_variables={"1": "Jorge", "2": "Pedro", "3": "Detalle", "4": "+5214441302811", "5": "N/D", "6": "La trucha Restaurante"},
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
    )

    assert result.provider == "meta"
    assert result.status == "failed"
    assert result.error is not None
    assert "http_400" in result.error
    assert "code=132000" in result.error
    assert "template expects 6 parameters" in result.error
    assert result.error_details == {
        "code": 132000,
        "type": "OAuthException",
        "message": "(#132000) Number of parameters does not match the expected number of params",
        "details": "template expects 6 parameters but 5 were provided",
    }


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_prefers_inbound_phone_number_id(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1230608700141056",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {}

    class FakeResponse:
        status_code = 200
        text = ""

        def json(self) -> dict[str, Any]:
            return {"messages": [{"id": "wamid.text.2"}]}

    class FakeClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> FakeResponse:
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body="Mensaje libre",
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
        meta_phone_number_id="1139218909270276",
    )

    assert result.provider == "meta"
    assert result.sid == "wamid.text.2"
    assert result.from_number == "1139218909270276"
    assert "/1139218909270276/messages" in captured["url"]


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_sends_attachment_payload(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1230608700141056",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {"urls": []}

    class FakeResponse:
        status_code = 200
        text = ""
        content = b"%PDF-test"

        def json(self) -> dict[str, Any]:
            return {"messages": [{"id": "wamid.media.1"}]}

    class FakeClient:
        def __init__(self, timeout: float, **_: Any) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def get(self, url: str) -> FakeResponse:
            return FakeResponse()

        async def post(
            self,
            url: str,
            json: dict[str, Any] | None = None,
            headers: dict[str, str] | None = None,
            **_: Any,
        ) -> FakeResponse:
            captured["urls"].append(url)
            captured["json"] = json
            captured["headers"] = headers
            response = FakeResponse()
            response.json = lambda: (
                {"id": "media.1"} if url.endswith("/media") else {"messages": [{"id": "wamid.media.1"}]}
            )
            return response

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body="Revisa este archivo",
        attachments=[
            {
                "url": "https://cdn.example.com/adjunto.pdf",
                "mime": "application/pdf",
                "name": "adjunto.pdf",
            }
        ],
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
        meta_phone_number_id="1139218909270276",
    )

    assert result.provider == "meta"
    assert result.sid == "wamid.media.1"
    assert captured["json"]["type"] == "document"
    assert captured["json"]["document"]["id"] == "media.1"
    assert captured["json"]["document"]["filename"] == "adjunto.pdf"
    assert captured["urls"] == [
        "https://graph.facebook.com/v21.0/1139218909270276/media",
        "https://graph.facebook.com/v21.0/1139218909270276/messages",
    ]


@pytest.mark.asyncio
async def test_send_meta_whatsapp_reply_sends_attachment_without_body(monkeypatch) -> None:
    runtime = SimpleNamespace(
        provider="meta",
        meta_phone_number_id="1139218909270276",
        meta_page_access_token="meta-token",
        meta_graph_api_version="v21.0",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_whatsapp_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {}

    class FakeResponse:
        status_code = 200
        text = ""

        def json(self) -> dict[str, Any]:
            return {"messages": [{"id": "wamid.media.2"}]}

    class FakeClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "FakeClient":
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def post(self, url: str, json: dict[str, Any], headers: dict[str, str]) -> FakeResponse:
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return FakeResponse()

    monkeypatch.setattr(service.httpx, "AsyncClient", FakeClient)

    result = await service._send_meta_whatsapp_reply(
        to_number="+5214443891655",
        body=None,
        attachments=[
            {
                "url": "https://cdn.example.com/adjunto.pdf",
                "mime": "application/pdf",
                "name": "adjunto.pdf",
            }
        ],
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
    )

    assert result.provider == "meta"
    assert result.sid == "wamid.media.2"
    assert captured["json"]["type"] == "document"
    assert captured["json"]["document"]["link"] == "https://cdn.example.com/adjunto.pdf"
    assert captured["json"]["document"]["filename"] == "adjunto.pdf"


@pytest.mark.asyncio
async def test_send_twilio_whatsapp_reply_uses_media_url(monkeypatch) -> None:
    runtime = SimpleNamespace(
        phone_number="whatsapp:+521000000000",
        account_sid="AC123",
        auth_token="auth-token",
    )
    monkeypatch.setattr(service.tenant_runtime, "get_twilio_runtime_settings", _async_return(runtime))

    captured: dict[str, Any] = {}

    class FakeMessages:
        def create(self, **kwargs: Any) -> SimpleNamespace:
            captured["kwargs"] = kwargs
            return SimpleNamespace(sid="SM-media", status="sent")

    class FakeClient:
        messages = FakeMessages()

    monkeypatch.setattr(service.twilio_service, "get_twilio_client_for_credentials", lambda *_: FakeClient())

    result = await service._send_twilio_whatsapp_reply(
        to_number="+5214443891655",
        body="Revisa este archivo",
        attachments=[
            {
                "url": "https://cdn.example.com/adjunto.jpg",
                "mime": "image/jpeg",
                "name": "adjunto.jpg",
            }
        ],
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
    )

    assert result.provider == "twilio"
    assert result.sid == "SM-media"
    assert captured["kwargs"]["media_url"] == ["https://cdn.example.com/adjunto.jpg"]


@pytest.mark.asyncio
async def test_generate_assistant_reply_retries_without_previous_response_id(monkeypatch) -> None:
    """Si OpenAI pierde el `previous_response_id`, el turno reintenta sin historial roto."""

    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id=None,
        prompt_id="pmpt_test",
        prompt_version="1",
        project_id="proj-test",
    )

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: object())
    monkeypatch.setattr(service, "_build_openai_input", lambda *args, **kwargs: [])
    monkeypatch.setattr(service, "build_prompt_payload", lambda *args, **kwargs: {"prompt": "test"})
    monkeypatch.setattr(service.storage, "fetch_persona_context", _async_none)
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)
    monkeypatch.setattr(service, "_extract_text_from_response", lambda _response: "Respuesta final")

    calls: list[str | None] = []

    class PreviousResponseMissingError(Exception):
        status_code = 400

        def __str__(self) -> str:
            return "previous_response_not_found"

    async def fake_run_tool_loop(*, previous_response_id=None, **_: object):
        calls.append(previous_response_id)
        if len(calls) == 1:
            assert previous_response_id == "resp-stale"
            raise PreviousResponseMissingError()
        assert previous_response_id is None
        return SimpleNamespace(
            response={"output": []},
            conversation_id="conv-new",
            response_id="resp-new",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id="resp-stale",
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=None,
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    assert calls == ["resp-stale", None]
    assert reply.text == "Respuesta final"
    assert reply.response_id == "resp-new"


@pytest.mark.asyncio
async def test_generate_assistant_reply_recovers_incomplete_response(monkeypatch) -> None:
    """Una respuesta incompleta debe recuperarse sin caer al fallback."""

    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id=None,
        prompt_id="pmpt_test",
        prompt_version="1",
        project_id="proj-test",
    )

    class FakeResponse:
        def model_dump(self) -> dict[str, Any]:
            return {
                "id": "resp-recovered",
                "status": "completed",
                "output": [
                    {
                        "type": "message",
                        "content": [{"type": "output_text", "text": "Respuesta recuperada"}],
                    }
                ],
            }

    class FakeResponses:
        async def create(self, **kwargs: Any) -> FakeResponse:
            assert kwargs["tool_choice"] == "none"
            assert kwargs["max_output_tokens"] == 800
            assert "prompt" in kwargs
            return FakeResponse()

    fake_client = SimpleNamespace(responses=FakeResponses())
    usage_calls: list[dict[str, Any]] = []

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: fake_client)
    monkeypatch.setattr(service, "_build_openai_input", lambda *args, **kwargs: [])
    monkeypatch.setattr(service, "build_prompt_payload", lambda *args, **kwargs: {"prompt": "test"})
    monkeypatch.setattr(service.storage, "fetch_persona_context", _async_none)
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)
    async def fake_record_response_usage(**kwargs: Any) -> None:
        usage_calls.append(kwargs)

    monkeypatch.setattr(service.openai_usage_ledger, "record_response_usage", fake_record_response_usage)

    async def fake_run_tool_loop(**_: object):
        return SimpleNamespace(
            response={
                "id": "resp-incomplete",
                "status": "incomplete",
                "output": [{"type": "reasoning"}],
            },
            conversation_id=None,
            response_id="resp-incomplete",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    assert reply.text == "Respuesta recuperada"
    assert reply.response_id == "resp-recovered"
    assert len(usage_calls) == 1


@pytest.mark.asyncio
async def test_generate_assistant_reply_uses_clean_retry_when_recovery_is_empty(monkeypatch) -> None:
    """Si la continuación también viene vacía, reintenta con el contexto original."""

    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id=None,
        prompt_id="pmpt_test",
        prompt_version="1",
        project_id="proj-test",
    )

    class FakeResponse:
        def __init__(self, payload: dict[str, Any]) -> None:
            self.payload = payload

        def model_dump(self) -> dict[str, Any]:
            return self.payload

    class FakeResponses:
        def __init__(self) -> None:
            self.calls: list[dict[str, Any]] = []

        async def create(self, **kwargs: Any) -> FakeResponse:
            self.calls.append(kwargs)
            if len(self.calls) == 1:
                assert kwargs["previous_response_id"] == "resp-incomplete"
                return FakeResponse(
                    {
                        "id": "resp-retry-empty",
                        "status": "completed",
                        "output": [{"type": "reasoning"}],
                    }
                )
            assert "previous_response_id" not in kwargs
            assert "conversation" not in kwargs
            assert kwargs["tool_choice"] == "none"
            assert kwargs["max_output_tokens"] == 800
            assert any(item["role"] == "user" for item in kwargs["input"])
            return FakeResponse(
                {
                    "id": "resp-clean-recovered",
                    "status": "completed",
                    "output": [
                        {
                            "type": "message",
                            "content": [{"type": "output_text", "text": "Respuesta limpia"}],
                        }
                    ],
                }
            )

    fake_responses = FakeResponses()
    fake_client = SimpleNamespace(responses=fake_responses)
    usage_calls: list[dict[str, Any]] = []

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: fake_client)
    monkeypatch.setattr(
        service,
        "_build_openai_input",
        lambda *args, **kwargs: [
            {"role": "user", "content": [{"type": "input_text", "text": message.body}]}
        ],
    )
    monkeypatch.setattr(service, "build_prompt_payload", lambda *args, **kwargs: {"prompt": "test"})
    monkeypatch.setattr(service.storage, "fetch_persona_context", _async_none)
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)

    async def fake_record_response_usage(**kwargs: Any) -> None:
        usage_calls.append(kwargs)

    monkeypatch.setattr(service.openai_usage_ledger, "record_response_usage", fake_record_response_usage)

    async def fake_run_tool_loop(**_: object):
        return SimpleNamespace(
            response={
                "id": "resp-incomplete",
                "status": "incomplete",
                "output": [{"type": "reasoning"}],
            },
            conversation_id=None,
            response_id="resp-incomplete",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=UUID("39e32c05-bfc2-4794-8aab-225873f2bf19"),
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    assert reply.text == "Respuesta limpia"
    assert reply.response_id == "resp-clean-recovered"
    assert len(fake_responses.calls) == 2
    assert len(usage_calls) == 2
    assert usage_calls[1]["request_metadata"]["recovery_mode"] == "clean_context"


@pytest.mark.asyncio
async def test_generate_assistant_reply_short_circuits_prospeccion_negation(monkeypatch) -> None:
    message = schemas.WhatsAppIncomingMessage(
        message_sid="SM-negation",
        from_number="whatsapp:+521111111111",
        to_number="whatsapp:+521000000000",
        body="BAJA",
        wa_id="521111111111",
        profile_name="Test User",
        num_media=0,
        media=[],
        raw_payload={},
    )
    assistant_cfg = service.AssistantConfig(
        assistant_id=None,
        prompt_id="pmpt_test",
        prompt_version="1",
        project_id="proj-test",
    )

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: object())
    monkeypatch.setattr(
        service.storage,
        "fetch_persona_context",
        _async_return({"persona": {"nombre_completo": "Betty"}}),
    )
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)

    called: dict[str, Any] = {}

    async def fake_mark_lost(arguments, context):
        called["arguments"] = arguments
        called["context"] = context
        return {"status": "ok"}

    def fail_run_tool_loop(*_: object, **__: object):
        raise AssertionError("OpenAI no debe ejecutarse en una negación explícita")

    monkeypatch.setattr(service.whatsapp_tools, "_handle_mark_lost_negacion", fake_mark_lost)
    monkeypatch.setattr(service, "run_tool_loop", fail_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="persona-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=UUID("00000000-0000-0000-0000-000000000001"),
        prospeccion_mode=True,
        origin_type="prospeccion",
        inbound_message_id="inbound-1",
    )

    assert reply.text == (
        "Perfecto, gracias por tu tiempo. Si en algún momento quieres explorar cómo automatizar tu atención, con gusto te ayudo. ¡Excelente día!"
    )
    assert reply.tools_called == ["mark_lost_negacion"]
    assert called["arguments"]["conversacion_id"] == "conv-1"
    assert "baja" in str(called["arguments"]["reason"]).lower()


@pytest.mark.asyncio
async def test_generate_assistant_reply_prompt_omits_location_href_variable(monkeypatch) -> None:
    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id=None,
        prompt_id="pmpt_test",
        prompt_version="32",
        project_id="proj-test",
    )

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: object())
    monkeypatch.setattr(service, "_build_openai_input", lambda *args, **kwargs: [])
    monkeypatch.setattr(service.storage, "fetch_persona_context", _async_none)
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)
    monkeypatch.setattr(service, "_extract_text_from_response", lambda _response: "Respuesta final")

    captured_variables: dict[str, Any] = {}

    def fake_build_prompt_payload(_assistant, variables):
        captured_variables.update(variables)
        return {"prompt": "test", "variables": variables}

    async def fake_run_tool_loop(*, initial_request=None, **_: object):
        return SimpleNamespace(
            response={"output": []},
            conversation_id="conv-new",
            response_id="resp-new",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "build_prompt_payload", fake_build_prompt_payload)
    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(
            voice_api_key="api-key",
            project_id="proj-test",
            location_href="https://geoactiv.com/landing",
        ),
        organizacion_id=None,
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    assert reply.text == "Respuesta final"
    assert captured_variables == {"conversacion_id": "conv-1"}


@pytest.mark.asyncio
async def test_generate_assistant_reply_filters_catalog_tools_when_disabled(monkeypatch) -> None:
    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id="asst-test",
        project_id="proj-test",
    )
    assistant_spec = AssistantSpec(
        model="gpt-4o",
        instructions="instrucciones",
        tools=[
            {"type": "function", "function": {"name": "set_full_name"}},
            {"type": "function", "function": {"name": "list_catalog_modelos"}},
            {"type": "function", "function": {"name": "fetch_catalog_item_details"}},
        ],
    )

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: object())
    monkeypatch.setattr(service, "resolve_assistant_spec", _async_return(assistant_spec))
    monkeypatch.setattr(service.storage, "fetch_persona_context", _async_none)
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)
    monkeypatch.setattr(service.tenant_runtime, "is_catalog_inmobiliario_enabled", _async_false)
    monkeypatch.setattr(service.tenant_runtime, "is_catalog_no_inmobiliario_enabled", _async_false)
    monkeypatch.setattr(service, "_extract_text_from_response", lambda _response: "Respuesta final")
    monkeypatch.setattr(service, "_build_openai_input", lambda *args, **kwargs: [])

    captured: dict[str, object] = {}

    async def fake_run_tool_loop(**kwargs):
        captured["initial_request"] = kwargs["initial_request"]
        return SimpleNamespace(
            response={"output": []},
            conversation_id="conv-new",
            response_id="resp-new",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=UUID("00000000-0000-0000-0000-0000000000bb"),
        catalog_inmobiliario_enabled=False,
        catalog_no_inmobiliario_enabled=False,
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    tools = captured["initial_request"]["tools"]  # type: ignore[index]
    tool_names = [tool["function"]["name"] for tool in tools]
    assert "set_full_name" in tool_names
    assert "list_catalog_modelos" not in tool_names
    assert "fetch_catalog_item_details" not in tool_names
    assert reply.text == "Respuesta final"


@pytest.mark.asyncio
async def test_generate_assistant_reply_skips_set_full_name_when_context_already_has_name(monkeypatch) -> None:
    message = _build_sample_message()
    assistant_cfg = service.AssistantConfig(
        assistant_id="asst-test",
        project_id="proj-test",
    )
    assistant_spec = AssistantSpec(
        model="gpt-4o",
        instructions="instrucciones",
        tools=[
            {"type": "function", "function": {"name": "set_full_name"}},
            {"type": "function", "function": {"name": "list_catalog_modelos"}},
        ],
    )

    monkeypatch.setattr(service, "_build_assistant_from_runtime", lambda *args, **kwargs: assistant_cfg)
    monkeypatch.setattr(service.openai_service, "get_assistant_client", lambda **kwargs: object())
    monkeypatch.setattr(service, "resolve_assistant_spec", _async_return(assistant_spec))
    monkeypatch.setattr(
        service.storage,
        "fetch_persona_context",
        _async_return(
            {
                "persona": {"nombre_completo": "Jorge Torre"},
                "contact": {"nombre_completo": "Jorge Torre"},
            }
        ),
    )
    monkeypatch.setattr(service.conversation_summary, "ensure_conversation_summary", _async_none)
    monkeypatch.setattr(service.tenant_runtime, "is_profiling_enabled", _async_false)
    monkeypatch.setattr(service, "_extract_text_from_response", lambda _response: "Respuesta final")
    monkeypatch.setattr(service, "_build_openai_input", lambda *args, **kwargs: [])

    captured: dict[str, object] = {}

    async def fake_run_tool_loop(**kwargs):
        captured["initial_request"] = kwargs["initial_request"]
        return SimpleNamespace(
            response={"output": []},
            conversation_id="conv-new",
            response_id="resp-new",
            tools_called=[],
            side_effects={},
        )

    monkeypatch.setattr(service, "run_tool_loop", fake_run_tool_loop)

    reply = await service._generate_assistant_reply(
        message=message,
        conversation_id="conv-1",
        persona_id="contact-1",
        openai_conversation_id=None,
        previous_response_id=None,
        catalog_context=None,
        booking_context=None,
        whatsapp_settings=SimpleNamespace(voice_api_key="api-key", project_id="proj-test"),
        organizacion_id=UUID("00000000-0000-0000-0000-0000000000bb"),
        catalog_inmobiliario_enabled=True,
        catalog_no_inmobiliario_enabled=True,
        prospeccion_mode=False,
        origin_type="general_whatsapp",
        inbound_message_id="inbound-1",
    )

    tools = captured["initial_request"]["tools"]  # type: ignore[index]
    tool_names = [tool["function"]["name"] for tool in tools]
    assert "set_full_name" not in tool_names
    assert "list_catalog_modelos" in tool_names
    assert reply.text == "Respuesta final"


@pytest.mark.asyncio
async def test_resolve_prospeccion_prospecto_id_is_org_scoped(monkeypatch) -> None:
    """La búsqueda de prospectos por teléfono no debe cruzar tenants."""

    message = schemas.WhatsAppIncomingMessage(
        message_sid="SM-org-scope",
        from_number="whatsapp:+5214441302811",
        to_number="whatsapp:+5214443891655",
        body="hola",
        wa_id="5214441302811",
        profile_name="Collejas",
        num_media=0,
        media=[],
        raw_payload={},
    )
    org_gran = UUID("39e32c05-bfc2-4794-8aab-225873f2bf19")

    class RepoStub:
        async def worker_find_prospecto_by_contacto(
            self,
            *,
            contacto_id,
            organizacion_id=None,
        ) -> dict[str, Any] | None:
            assert organizacion_id == org_gran
            return None

        async def worker_get_latest_prospectos_by_phones(
            self,
            *,
            phone_values,
            organizacion_id=None,
        ) -> dict[str, dict[str, Any]]:
            assert organizacion_id == org_gran
            assert "4441302811" in phone_values
            return {}

    result = await service._resolve_prospeccion_prospecto_id(
        repo=RepoStub(),
        persona_id="c8677050-f253-4448-944f-05f4d2fda7ac",
        organizacion_id=org_gran,
        message=message,
    )

    assert result is None


@pytest.mark.asyncio
async def test_handle_status_callback_records_event(monkeypatch) -> None:
    """Los eventos conocidos se envían a storage.record_delivery_event."""
    callback = schemas.WhatsAppStatusCallback(
        message_sid="SM123",
        status="delivered",
        raw_payload={"foo": "bar"},
    )

    recorded: dict[str, str] = {}
    synced: dict[str, str] = {}

    async def fake_record(**kwargs):
        recorded.update(kwargs)

    async def fake_sync(cb: schemas.WhatsAppStatusCallback):
        synced["sid"] = cb.message_sid

    monkeypatch.setattr(service.storage, "record_delivery_event", fake_record)
    monkeypatch.setattr(service, "_sync_envio_status_from_whatsapp", fake_sync)

    await service.handle_status_callback(callback)

    assert recorded["message_sid"] == "SM123"
    assert recorded["event"] == "entregado"
    assert synced["sid"] == "SM123"


@pytest.mark.asyncio
async def test_handle_status_callback_ignores_unknown_status(monkeypatch) -> None:
    """Estados no contemplados se ignoran sin llamar a storage."""
    callback = schemas.WhatsAppStatusCallback(
        message_sid="SM123",
        status="processing",
        raw_payload={},
    )

    async def fake_record(**kwargs):  # pragma: no cover - defensa
        raise AssertionError("No debe registrarse el evento")

    async def fake_sync(_: object) -> None:  # pragma: no cover - defensa
        raise AssertionError("No debe sincronizarse el envío")

    monkeypatch.setattr(service.storage, "record_delivery_event", fake_record)
    monkeypatch.setattr(service, "_sync_envio_status_from_whatsapp", fake_sync)

    await service.handle_status_callback(callback)


@pytest.mark.asyncio
async def test_sync_envio_status_from_whatsapp_updates_repo(monkeypatch) -> None:
    """El helper actualiza el envío y registra un log."""

    callback = schemas.WhatsAppStatusCallback(
        message_sid="SM123",
        status="failed",
        error_code="63016",
        timestamp="2024-01-01T00:00:00Z",
        raw_payload={},
    )

    envio_id = "11111111-1111-1111-1111-111111111111"
    batch_id = "22222222-2222-2222-2222-222222222222"

    class DummyRepo:
        def __init__(self) -> None:
            self.complete_calls: list[tuple[UUID, dict]] = []
            self.log_entries: list[dict] = []
            self.synced_batch: UUID | None = None

        async def worker_get_envio_by_mensaje(self, mensaje_id: str):
            assert mensaje_id == callback.message_sid
            return {
                "id": envio_id,
                "prospecto_id": "33333333-3333-3333-3333-333333333333",
                "batch_id": batch_id,
                "detalle": {"previous": "value"},
            }

        async def worker_complete_envio(self, envio_id: UUID, payload: dict[str, Any]):
            self.complete_calls.append((envio_id, payload))

        async def worker_insert_contact_logs(self, entries: list[dict[str, Any]]):
            self.log_entries.extend(entries)

        async def worker_sync_batch_status(self, *, batch_id: UUID):
            self.synced_batch = batch_id

    dummy_repo = DummyRepo()
    monkeypatch.setattr(service, "CRMRepository", lambda: dummy_repo)

    await service._sync_envio_status_from_whatsapp(callback)

    assert dummy_repo.complete_calls, "Se esperaba que se actualizara el envío"
    envio_uuid, payload = dummy_repo.complete_calls[0]
    assert envio_uuid == UUID(envio_id)
    assert payload["estado"] == "fallido"
    assert payload["detalle"]["status"] == "failed"
    assert payload["detalle"]["previous"] == "value"
    assert dummy_repo.log_entries and dummy_repo.log_entries[0]["estado"] == "fallido"
    assert dummy_repo.synced_batch == UUID(batch_id)


def test_digitalenfa_profile_is_scoped_to_tenant_and_published_version() -> None:
    org = UUID("d886f51e-de02-439b-a402-14db81217a0a")
    prompt_id = "pmpt_6aa201dc4a5c8195896df37b8c75ef86090b0e627701334a"
    profile = service._load_whatsapp_profile(org, prompt_id, "8")
    assert profile and "Digitalenfa" in profile["instructions"]
    assert "{{conversacion_id}}" in profile["instructions"]
    assert any(tool["type"] == "file_search" for tool in profile["tools"])
    assert service._load_whatsapp_profile(UUID(int=1), prompt_id, "8") is None
    assert service._load_whatsapp_profile(org, prompt_id, "7") is None
