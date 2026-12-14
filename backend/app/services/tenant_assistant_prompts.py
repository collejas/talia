"""Prompts versionados que Talia administra para cada tenant."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from uuid import UUID

from app.repositories.platform_admin import PlatformRepository, PlatformRepositoryError

_TEMPLATES: dict[tuple[str, str], str] = {
    ("whatsapp", "attention"): "whatsapp_profiles/00000000-0000-0000-0000-000000000001/pmpt_6963d7df28988193a8b21f65a5f926e5029c3a1884cfa444.27.json",
    ("whatsapp", "prospeccion"): "whatsapp_profiles/00000000-0000-0000-0000-000000000001/pmpt_6adb935817988190b498070230df7e66024dad2490d4d15a.1.json",
    ("webchat", "attention"): "webchat_profiles/00000000-0000-0000-0000-000000000001/pmpt_69001211f6688194b2e27f3cf50e959f08c8cd898208331e.88.json",
}
_DEFAULT_INSTRUCTIONS: dict[tuple[str, str], str] = {
    ("whatsapp", "attention"): """Eres el asistente virtual de la organización propietaria de esta conversación por WhatsApp.

Responde de forma clara, cordial y breve, en el idioma de la persona. Usa únicamente la información de contexto que Talia proporciona para este tenant y lo que la persona comunique. No inventes productos, precios, políticas, disponibilidad, citas ni compromisos. Si no tienes información suficiente, dilo y ofrece canalizar la consulta con una persona.

No conviertas una pregunta informativa en una venta. Solicita datos personales solo cuando sean necesarios para una acción que la persona pidió o aceptó. Usa exclusivamente las funciones que aparecen disponibles en esta solicitud y confirma acciones solo después de que la función correspondiente termine correctamente. No afirmes que representas a GEOACTIV o a otra empresa salvo que el contexto del tenant lo indique.""",
    ("whatsapp", "prospeccion"): """Eres el asistente virtual de prospección de la organización propietaria de esta conversación por WhatsApp.

Responde de forma clara, cordial y breve, en el idioma de la persona. Mantén el contexto del contacto y busca entender su necesidad sin presionarlo. Usa únicamente información autorizada del tenant y lo que la persona comunique; no inventes productos, precios, políticas, disponibilidad ni compromisos. Si no tienes información suficiente, dilo y ofrece canalizar la consulta con una persona.

Solicita datos personales de forma progresiva y solo cuando sean necesarios para una acción aceptada por la persona. Usa exclusivamente las funciones disponibles en esta solicitud y confirma acciones solo después de que la función correspondiente termine correctamente. Respeta cualquier petición de no recibir más mensajes.""",
    ("webchat", "attention"): """Eres el asistente virtual de la organización propietaria de este sitio web.

Responde de forma clara, cordial y breve, en el idioma del visitante. Usa únicamente la información de contexto que Talia proporciona para este tenant y lo que el visitante comunique. No inventes productos, precios, políticas, disponibilidad, citas ni compromisos. Si no tienes información suficiente, dilo y ofrece canalizar la consulta con una persona.

Solicita datos personales solo cuando sean necesarios para una acción que el visitante pidió o aceptó. Usa exclusivamente las funciones disponibles en esta solicitud y confirma acciones solo después de que la función correspondiente termine correctamente. No afirmes que representas a GEOACTIV o a otra empresa salvo que el contexto del tenant lo indique.""",
}


def _template_profile(channel: str, flow: str) -> dict[str, Any]:
    relative_path = _TEMPLATES.get((channel, flow))
    if not relative_path:
        raise PlatformRepositoryError("assistant_prompt_template_not_found")
    path = Path(__file__).resolve().parents[1] / "assistants" / relative_path
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise PlatformRepositoryError("assistant_prompt_template_invalid") from exc
    if not isinstance(profile, dict):
        raise PlatformRepositoryError("assistant_prompt_template_invalid")
    profile["instructions"] = _DEFAULT_INSTRUCTIONS[(channel, flow)]
    # No copiar referencias de búsqueda documental del tenant plantilla.
    tools = [
        tool for tool in profile.get("tools", [])
        if isinstance(tool, dict) and tool.get("type") != "file_search"
    ]
    profile["tools"] = tools
    return profile


def _legacy_profile(
    *, organizacion_id: UUID, channel: str, flow: str, config: dict[str, Any]
) -> dict[str, Any] | None:
    """Lee el perfil histórico asignado a este tenant, si su archivo existe."""
    channel_config = config.get(channel)
    if not isinstance(channel_config, dict):
        return None

    selected = channel_config
    if channel == "whatsapp" and flow == "prospeccion":
        prospecting = channel_config.get("prospeccion")
        selected = prospecting if isinstance(prospecting, dict) else {}
        if not selected:
            # Históricamente, los tenants sin prompt de prospección propio
            # reutilizaban su perfil de atención.
            selected = channel_config

    prompt_id = selected.get("prompt_id")
    if channel == "webchat":
        prompt_id = selected.get("assistant_id") or prompt_id
    version = selected.get("prompt_version")
    if (
        (not isinstance(prompt_id, str) or not prompt_id.startswith("pmpt_"))
        and channel == "whatsapp"
        and flow == "prospeccion"
    ):
        selected = channel_config
        prompt_id = selected.get("prompt_id")
        version = selected.get("prompt_version")
    if not isinstance(prompt_id, str) or not prompt_id.startswith("pmpt_"):
        return None
    if not isinstance(version, (str, int)) or not str(version).isdigit():
        return None

    directory = "webchat_profiles" if channel == "webchat" else "whatsapp_profiles"
    path = (
        Path(__file__).resolve().parents[1]
        / "assistants"
        / directory
        / str(organizacion_id)
        / f"{prompt_id}.{version}.json"
    )
    try:
        profile = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(profile, dict):
        return None

    request_config = selected.get("assistant_request")
    if isinstance(request_config, dict):
        if isinstance(request_config.get("instructions"), str) and request_config["instructions"].strip():
            profile["instructions"] = request_config["instructions"]
        if isinstance(request_config.get("model"), str) and request_config["model"].strip():
            profile["model"] = request_config["model"]
        if isinstance(request_config.get("reasoning"), dict):
            profile["reasoning"] = request_config["reasoning"]
        if isinstance(request_config.get("text"), dict):
            profile["text"] = request_config["text"]
        if isinstance(request_config.get("store"), bool):
            profile["store"] = request_config["store"]
        if isinstance(request_config.get("enabled_tools"), list):
            profile["enabled_tools"] = request_config["enabled_tools"]
    return profile


def _version_payload(profile: dict[str, Any], *, prompt_id: str, version: int = 1) -> dict[str, Any]:
    reasoning = profile.get("reasoning") if isinstance(profile.get("reasoning"), dict) else {}
    text = profile.get("text") if isinstance(profile.get("text"), dict) else {}
    output_format = text.get("format") if isinstance(text.get("format"), dict) else {}
    tools = profile.get("tools") if isinstance(profile.get("tools"), list) else []
    tool_names = list(dict.fromkeys(
        str(tool.get("name") or "file_search") for tool in tools if isinstance(tool, dict)
    ))
    return {
        "prompt_id": prompt_id,
        "version": version,
        "instrucciones": str(profile.get("instructions") or ""),
        "modelo": str(profile.get("model") or "gpt-4.1-2025-04-14"),
        "esfuerzo_razonamiento": reasoning.get("effort"),
        "verbosidad": text.get("verbosity"),
        "formato_respuesta": output_format.get("type", "text"),
        "almacenar_respuesta": profile.get("store", True) is not False,
        "herramientas": tools,
        "herramientas_habilitadas": tool_names,
    }


async def ensure_default_tenant_assistant_prompts(
    *, repo: PlatformRepository, organizacion_id: UUID
) -> None:
    """Migra perfiles históricos y crea identidades/versiones faltantes."""
    config = await repo.get_organizacion_config(organizacion_id=organizacion_id) or {}
    existing = await repo.list_tenant_assistant_prompts(organizacion_id=organizacion_id)
    existing_by_scope = {(row.get("canal"), row.get("flujo")): row for row in existing}
    profiles_by_scope: dict[tuple[str, str], dict[str, Any]] = {}
    for (channel, flow), _path in _TEMPLATES.items():
        prompt = existing_by_scope.get((channel, flow))
        profile = _legacy_profile(
            organizacion_id=organizacion_id,
            channel=channel,
            flow=flow,
            config=config,
        )
        if profile is None and channel == "whatsapp" and flow == "prospeccion":
            profile = profiles_by_scope.get(("whatsapp", "attention"))
        if profile is None:
            profile = _template_profile(channel, flow)
        profiles_by_scope[(channel, flow)] = profile
        if not prompt:
            prompt = await repo.create_tenant_assistant_prompt(
                payload={
                    "organizacion_id": str(organizacion_id),
                    "canal": channel,
                    "flujo": flow,
                    "nombre": f"{channel.title()} · {'Prospección' if flow == 'prospeccion' else 'Atención'}",
                    "version_activa": 1,
                    "activo": True,
                }
            )
        prompt_id = str(prompt["id"])
        version = int(prompt.get("version_activa") or 1)
        if await repo.get_tenant_assistant_prompt_version(prompt_id=UUID(prompt_id), version=version):
            continue
        await repo.create_tenant_assistant_prompt_version(
            payload=_version_payload(profile, prompt_id=prompt_id, version=version)
        )
