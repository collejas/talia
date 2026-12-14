import type { Metadata } from "next"
import Link from "next/link"

import { AppViewLayout } from "@/components/layouts/app-view-layout"
import { SettingsErrorCallout } from "@/components/settings/settings-helpers"
import { ContactEmailRequirementCard } from "@/components/settings/contact-email-requirement-card"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { callCrmApi } from "@/lib/api/crm"
import { fetchCloseLeadPolicy } from "@/app/settings/close-lead/actions"
import { CloseLeadPolicyPanel } from "@/components/settings/close-lead-policy-panel"
import { WhatsAppCloseWindowForm } from "@/components/settings/whatsapp-close-window-form"
import { TenantWebTrackingPanel, type WebTrackingDecision } from "./components/tenant-web-tracking-panel"
import type { AssistantRequestSettings } from "./components/assistant-request-settings-fields"

import {
  TenantEmailServicePanel,
  type TenantEmailServiceData,
} from "./components/tenant-email-service-panel"
import {
  TenantTemplateAiPromptConfigPanel,
  type TemplateAiPromptConfig,
} from "./components/tenant-template-ai-prompt-config-panel"
import { TenantAiBrandContextPanel } from "./components/tenant-ai-brand-context-panel"
import { MetaAssistedConnectionPanel } from "./components/meta-assisted-connection-panel"
import { WhatsAppAssistantSchedulePanel } from "./components/whatsapp-assistant-schedule-panel"
import {
  TenantTemplateAiLayoutsPanel,
  type TemplateAiLayout,
} from "./components/tenant-template-ai-layouts-panel"

import {
  TenantSettingsActions,
  TenantSettingsActionsProvider,
  TenantOrganizationInfoForm,
  TenantWebchatSettings,
  TenantCalendarSettings,
  TenantMailSettings,
  TenantTwilioSettings,
  TenantWhatsAppSettings,
  TenantWhatsAppMetaSettings,
  TenantWhatsAppProspeccionSettings,
  TenantWhatsAppRoutes,
  TenantWhatsAppValidation,
  TenantMessengerSettings,
  TenantModuleFlagsForm,
  TenantBusquedaSettings,
  type GooglePlacesDecision,
  TenantOpenaiSettings,
  TenantSecretsManager,
  type RouteItem,
  type SecretItem,
  type TenantOrganizationInfo,
} from "../tenants/[tenantId]/tenant-forms"
import * as tenantActionsLib from "./actions"

const tenantActions: TenantSettingsActions = {
  updateTenantConfigAction: tenantActionsLib.updateTenantConfigAction,
  updateTenantInfoAction: tenantActionsLib.updateTenantInfoAction,
  updateTenantCommercialStateAction: tenantActionsLib.updateTenantCommercialStateAction,
  setTenantSecretAction: tenantActionsLib.setTenantSecretAction,
  deleteTenantSecretAction: tenantActionsLib.deleteTenantSecretAction,
  updateWebchatSettingsAction: tenantActionsLib.updateWebchatSettingsAction,
  updateCalendarSettingsAction: tenantActionsLib.updateCalendarSettingsAction,
  updateMailSettingsAction: tenantActionsLib.updateMailSettingsAction,
  updateBusquedaSettingsAction: tenantActionsLib.updateBusquedaSettingsAction,
  updateTwilioSettingsAction: tenantActionsLib.updateTwilioSettingsAction,
  updateWhatsAppSettingsAction: tenantActionsLib.updateWhatsAppSettingsAction,
  updateMessengerSettingsAction: tenantActionsLib.updateMessengerSettingsAction,
  updateOpenaiGeneralAction: tenantActionsLib.updateOpenaiGeneralAction,
  updateOpenaiVoiceAction: tenantActionsLib.updateOpenaiVoiceAction,
  validateTenantAction: tenantActionsLib.validateTenantAction,
  createTenantRouteAction: tenantActionsLib.createTenantRouteAction,
  deleteTenantRouteAction: tenantActionsLib.deleteTenantRouteAction,
}

export const metadata: Metadata = {
  title: "Configuración · Settings",
}

export const dynamic = "force-dynamic"
export const fetchCache = "force-no-store"
const MASTER_TENANT_ID = "00000000-0000-0000-0000-000000000001"

type TenantSettingsResponse = {
  organizacion_id: string
  nombre: string
  nombre_comercial?: string | null
  eslogan_empresa?: string | null
  razon_social?: string | null
  rfc?: string | null
  pais?: string | null
  pais_codigo_iso2?: string | null
  estado?: string | null
  estado_clave_entidad?: string | null
  ciudad?: string | null
  municipio_clave_entidad?: string | null
  municipio_clave_municipio?: string | null
  dominio_principal?: string | null
  telefono?: string | null
  correo_contacto_principal?: string | null
  correo_facturacion?: string | null
  contacto_nombre?: string | null
  contacto_telefono?: string | null
  timezone?: string | null
  idioma?: string | null
  moneda?: string | null
  logo_url?: string | null
  ia_descripcion_empresa?: string | null
  ia_productos_servicios?: string | null
  ia_publico_objetivo?: string | null
  ia_propuesta_valor?: string | null
  ia_diferenciadores?: string | null
  ia_restricciones_comerciales?: string | null
  ia_color_primario?: string | null
  ia_color_secundario?: string | null
  ia_color_acento?: string | null
  ia_color_fondo?: string | null
  ia_estilo_visual?: string | null
  ia_radio_bordes?: string | null
  direccion_fiscal?: string | null
  direccion_fiscal_calle?: string | null
  direccion_fiscal_numero_exterior?: string | null
  direccion_fiscal_numero_interior?: string | null
  direccion_fiscal_colonia?: string | null
  direccion_fiscal_localidad?: string | null
  direccion_fiscal_referencia?: string | null
  codigo_postal?: string | null
  regimen_fiscal?: string | null
  sitio_web?: string | null
  estado_onboarding?: string | null
  activo?: boolean | null
  correo_contacto_obligatorio?: boolean
  config?: Record<string, unknown> | null
  routes: Array<{ canal: string; clave: string; id: string; activo?: boolean | null }>
}

type TenantSecretsResponse = { ok: boolean; items: Array<SecretItem & { id?: string }> }
type TenantRoutesResponse = { ok: boolean; items: Array<RouteItem & { id: string }> }
type TemplateAiPromptConfigResponse = { items: TemplateAiPromptConfig[] }
type TemplateAiLayoutsResponse = { items: TemplateAiLayout[] }
type WhatsAppAssistantScheduleResponse = {
  id?: string | null
  organizacion_id: string
  activo: boolean
  zona_horaria: string
  aplica_a_normal: boolean
  aplica_a_prospeccion: boolean
  [key: string]: unknown
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function getNestedRecord(root: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const value = root[key]
  return asRecord(value)
}

function getNestedString(root: Record<string, unknown>, key: string): string | undefined {
  const value = root[key]
  return typeof value === "string" ? value : undefined
}

function getNestedNumber(root: Record<string, unknown>, key: string): number | undefined {
  const value = root[key]
  return typeof value === "number" ? value : undefined
}

function getNestedBoolean(root: Record<string, unknown>, key: string): boolean | undefined {
  const value = root[key]
  return typeof value === "boolean" ? value : undefined
}

function getNestedStringArray(root: Record<string, unknown>, key: string): string[] | undefined {
  const value = root[key]
  if (!Array.isArray(value)) return undefined
  const items = value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
  return items.length ? items : undefined
}

export default async function SettingsVariablesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const requestedTab = (await searchParams).tab
  const requestedDefaultTab =
    requestedTab === "brand" ||
    requestedTab === "webchat" ||
    requestedTab === "web-tracking" ||
    requestedTab === "calendar" ||
    requestedTab === "mail" ||
    requestedTab === "twilio" ||
    requestedTab === "whatsapp" ||
    requestedTab === "whatsapp-prosp" ||
    requestedTab === "messenger" ||
    requestedTab === "busqueda" ||
    requestedTab === "openai" ||
    requestedTab === "close-lead" ||
    requestedTab === "secrets"
      ? requestedTab
      : "brand"
  const defaultTab = requestedDefaultTab === "whatsapp-prosp" ? "whatsapp" : requestedDefaultTab
  const settingsResp = await callCrmApi<TenantSettingsResponse>("/tenant/me/settings", {
    organizacionId: null,
    withUserToken: true,
  })
  const secretsResp = await callCrmApi<TenantSecretsResponse>("/tenant/me/secrets", {
    organizacionId: null,
    withUserToken: true,
  })
  const routesResp = await callCrmApi<TenantRoutesResponse>("/tenant/me/routes", {
    organizacionId: null,
    withUserToken: true,
  })
  const scheduleResp = await callCrmApi<WhatsAppAssistantScheduleResponse>(
    "/tenant/me/whatsapp-assistant-schedule",
    {
      organizacionId: null,
      withUserToken: true,
    },
  )
  const metaConnectionResp = await callCrmApi<Record<string, unknown> | null>("/tenant/me/whatsapp/meta/connection", {
    organizacionId: null,
    withUserToken: true,
  })
  const emailServiceResp = await callCrmApi<TenantEmailServiceData>("/tenant/me/email-service", {
    organizacionId: null,
    withUserToken: true,
  })
  const onboardingResp = await callCrmApi<{ correo?: { completado?: boolean }; web_tracking_decision?: WebTrackingDecision; google_places_decision?: GooglePlacesDecision }>("/tenant/me/onboarding", {
    organizacionId: null,
    withUserToken: true,
  })
  const data = settingsResp.ok ? settingsResp.data : null
  const promptConfigResp = data?.organizacion_id === MASTER_TENANT_ID
    ? await callCrmApi<TemplateAiPromptConfigResponse>("/tenant/me/prospeccion-template-ai-prompts", {
        organizacionId: null,
        withUserToken: true,
      })
    : null
  const layoutConfigResp = data
    ? await callCrmApi<TemplateAiLayoutsResponse>("/tenant/me/prospeccion-template-ai-layouts", {
        organizacionId: null,
        withUserToken: true,
      })
    : null
  const closeLeadPolicies = await Promise.all([
    fetchCloseLeadPolicy("whatsapp"),
    fetchCloseLeadPolicy("webchat"),
  ]).catch(() => null)

  const errors: string[] = []
  if (!settingsResp.ok) errors.push(settingsResp.error)
  if (!secretsResp.ok) errors.push(secretsResp.error)
  if (!routesResp.ok) errors.push(routesResp.error)
  if (!scheduleResp.ok) errors.push(scheduleResp.error)
  if (!emailServiceResp.ok) errors.push(emailServiceResp.error)
  if (promptConfigResp && !promptConfigResp.ok) errors.push(promptConfigResp.error)
  if (layoutConfigResp && !layoutConfigResp.ok) errors.push(layoutConfigResp.error)

  const secrets = secretsResp.ok ? secretsResp.data.items : []
  const routes = routesResp.ok ? routesResp.data.items : []
  const tenantInfo: TenantOrganizationInfo | null = data
    ? {
        nombre: data.nombre,
        nombre_comercial: data.nombre_comercial,
        eslogan_empresa: data.eslogan_empresa,
        razon_social: data.razon_social,
        rfc: data.rfc,
        pais: data.pais,
        pais_codigo_iso2: data.pais_codigo_iso2,
        estado: data.estado,
        estado_clave_entidad: data.estado_clave_entidad,
        ciudad: data.ciudad,
        municipio_clave_entidad: data.municipio_clave_entidad,
        municipio_clave_municipio: data.municipio_clave_municipio,
        dominio_principal: data.dominio_principal,
        telefono: data.telefono,
        correo_contacto_principal: data.correo_contacto_principal,
        correo_facturacion: data.correo_facturacion,
        contacto_nombre: data.contacto_nombre,
        contacto_telefono: data.contacto_telefono,
        timezone: data.timezone,
        idioma: data.idioma,
        moneda: data.moneda,
        logo_url: data.logo_url,
        direccion_fiscal: data.direccion_fiscal,
        direccion_fiscal_calle: data.direccion_fiscal_calle,
        direccion_fiscal_numero_exterior: data.direccion_fiscal_numero_exterior,
        direccion_fiscal_numero_interior: data.direccion_fiscal_numero_interior,
        direccion_fiscal_colonia: data.direccion_fiscal_colonia,
        direccion_fiscal_localidad: data.direccion_fiscal_localidad,
        direccion_fiscal_referencia: data.direccion_fiscal_referencia,
        codigo_postal: data.codigo_postal,
        regimen_fiscal: data.regimen_fiscal,
        sitio_web: data.sitio_web,
        estado_onboarding: data.estado_onboarding,
        activo: data.activo,
      }
    : null
  const config = data ? asRecord(data.config ?? {}) ?? {} : {}
  const webchatConfig = getNestedRecord(config, "webchat") ?? {}
  type AssistantProfile = {
    prompt_id?: string | null; prompt_version?: number | null
    instructions: string; model?: string | null; models: string[]; reasoning_effort?: string | null
    verbosity?: string | null; response_format: string; store: boolean; tools: string[]
    enabled_tools: string[]; file_search_vector_stores?: string[]
  }
  const profileDefaults: AssistantProfile = { instructions: "", model: null, models: [], tools: [], enabled_tools: [], store: true, response_format: "text" }
  const [webchatAssistant, whatsappAssistant, whatsappProspeccionAssistant] = await Promise.all([
    callCrmApi<AssistantProfile>("/tenant/me/assistant-profile?channel=webchat", { organizacionId: null, withUserToken: true }),
    callCrmApi<AssistantProfile>("/tenant/me/assistant-profile?channel=whatsapp&flow=attention", { organizacionId: null, withUserToken: true }),
    callCrmApi<AssistantProfile>("/tenant/me/assistant-profile?channel=whatsapp&flow=prospeccion", { organizacionId: null, withUserToken: true }),
  ])
  const webchatAssistantProfile = webchatAssistant.ok ? webchatAssistant.data : profileDefaults
  const whatsappAssistantProfile = whatsappAssistant.ok ? whatsappAssistant.data : profileDefaults
  const whatsappProspeccionAssistantProfile = whatsappProspeccionAssistant.ok ? whatsappProspeccionAssistant.data : profileDefaults
  const toAssistantRequestSettings = (profile: AssistantProfile): AssistantRequestSettings => ({
    promptId: profile.prompt_id,
    promptVersion: profile.prompt_version,
    instructions: profile.instructions,
    model: profile.model ?? "",
    models: profile.models,
    reasoningEffort: profile.reasoning_effort,
    verbosity: profile.verbosity,
    responseFormat: profile.response_format,
    store: profile.store,
    tools: profile.tools,
    enabledTools: profile.enabled_tools,
    fileSearchVectorStores: profile.file_search_vector_stores,
  })
  const webchatCalendar = getNestedRecord(webchatConfig, "calendar") ?? {}
  const webchatRoute = routes.find((r) => r.canal === "webchat")?.clave ?? ""
  const features = getNestedRecord(config, "features")
  const webchatFeature = features ? getNestedRecord(features, "webchat") : null
  const webchatEnabled = webchatFeature ? Boolean(getNestedBoolean(webchatFeature, "enabled")) : false
  const calendarConfig = getNestedRecord(config, "calendar") ?? {}
  const featuresConfig = getNestedRecord(config, "features") ?? {}
  const agendaConfig = getNestedRecord(featuresConfig, "agenda") ?? {}
  const zoomConfig = getNestedRecord(config, "zoom") ?? {}
  const calendarInitialValues = {
    agenda_enabled: getNestedBoolean(agendaConfig, "enabled") ?? true,
    calendar_timezone: getNestedString(webchatCalendar, "timezone") ?? "",
    calendar_default_days: getNestedNumber(webchatCalendar, "default_days"),
    calendar_hold_minutes: getNestedNumber(webchatCalendar, "hold_minutes"),
    calendar_provider: getNestedString(calendarConfig, "provider") ?? "",
    calendar_server_url: getNestedString(calendarConfig, "server_url") ?? "",
    calendar_server_url_alternate: getNestedString(calendarConfig, "server_url_alternate") ?? "",
    calendar_server_port: getNestedNumber(calendarConfig, "server_port"),
    calendar_full_calendar_url: getNestedString(calendarConfig, "full_calendar_url") ?? "",
    calendar_full_contact_list_url: getNestedString(calendarConfig, "full_contact_list_url") ?? "",
    zoom_enabled: getNestedBoolean(zoomConfig, "enabled") ?? false,
    zoom_host_email: getNestedString(zoomConfig, "host_email") ?? "",
    zoom_default_duration_minutes: getNestedNumber(zoomConfig, "default_duration_minutes"),
    zoom_auto_create_meeting: getNestedBoolean(zoomConfig, "auto_create_meeting") ?? true,
  }
  const mailConfig = getNestedRecord(config, "mail") ?? {}
  const mailInitialValues = {
    mail_incoming_server: getNestedString(mailConfig, "incoming_server"),
    mail_incoming_port_imap: getNestedNumber(mailConfig, "incoming_port_imap"),
    mail_outgoing_server: getNestedString(mailConfig, "outgoing_server"),
    mail_outgoing_port_smtp: getNestedNumber(mailConfig, "outgoing_port_smtp"),
    mail_use_ssl: getNestedBoolean(mailConfig, "use_ssl"),
    mail_use_tls: getNestedBoolean(mailConfig, "use_tls"),
  }
  const twilioConfig = getNestedRecord(config, "twilio") ?? {}
  const voiceConfig = getNestedRecord(config, "voice") ?? {}
  const twilioInitialValues = {
    twilio_phone_number: getNestedString(twilioConfig, "phone_number"),
    twilio_phone_number_sid: getNestedString(twilioConfig, "phone_number_sid"),
    twilio_validate_signatures: getNestedBoolean(twilioConfig, "validate_signatures") ?? true,
    voice_webhook_path: getNestedString(voiceConfig, "webhook_path") ?? "",
    voice_full_duplex: getNestedBoolean(voiceConfig, "full_duplex") ?? true,
    voice_debug_verbose: getNestedBoolean(voiceConfig, "debug_verbose") ?? false,
    voice_debug_energy_every_n: getNestedNumber(voiceConfig, "energy_every_n"),
  }
  const whatsappConfig = getNestedRecord(config, "whatsapp") ?? {}
  const whatsappTemplates = getNestedRecord(whatsappConfig, "templates") ?? {}
  const whatsappTemplatesMeta = getNestedRecord(whatsappConfig, "templates_meta") ?? {}
  const whatsappProspeccionConfig = getNestedRecord(whatsappConfig, "prospeccion") ?? {}
  const whatsappInitialValues = {
    whatsapp_provider: getNestedString(whatsappConfig, "provider") as "twilio" | "meta" | undefined,
    whatsapp_send_seller_data_to_customer: getNestedBoolean(
      whatsappConfig,
      "send_seller_data_to_customer",
    ) ?? false,
    whatsapp_prompt_id: getNestedString(whatsappConfig, "prompt_id"),
    whatsapp_prompt_version: getNestedString(whatsappConfig, "prompt_version"),
    whatsapp_assistant_request: toAssistantRequestSettings(whatsappAssistantProfile),
    whatsapp_welcome_document_enabled: getNestedBoolean(whatsappConfig, "welcome_document_enabled")
      ?? Boolean(getNestedString(whatsappConfig, "welcome_document_prompt_version")),
    whatsapp_simple_greeting: getNestedString(whatsappConfig, "simple_greeting"),
    whatsapp_location_href: getNestedString(whatsappConfig, "location_href"),
    whatsapp_assistant_id: getNestedString(whatsappConfig, "assistant_id"),
    whatsapp_inactivity_minutes: getNestedNumber(whatsappConfig, "inactivity_minutes"),
    whatsapp_reengage_minutes: getNestedNumber(whatsappConfig, "reengage_minutes"),
    whatsapp_reengage_max_attempts: getNestedNumber(whatsappConfig, "reengage_max_attempts"),
    whatsapp_escalate_minutes: getNestedNumber(whatsappConfig, "escalate_minutes"),
    whatsapp_close_after_lead_minutes: getNestedNumber(whatsappConfig, "close_after_lead_minutes") ?? 720,
    whatsapp_meta_phone_number_id: getNestedString(getNestedRecord(whatsappConfig, "meta") ?? {}, "phone_number_id"),
    whatsapp_meta_graph_api_version: getNestedString(getNestedRecord(whatsappConfig, "meta") ?? {}, "graph_api_version"),
    whatsapp_template_sales: getNestedString(whatsappTemplates, "sales"),
    whatsapp_template_appointment: getNestedString(whatsappTemplates, "appointment"),
    whatsapp_template_cancel: getNestedString(whatsappTemplates, "cancel"),
    whatsapp_template_sales_meta_name: getNestedString(getNestedRecord(whatsappTemplatesMeta, "sales") ?? {}, "name"),
    whatsapp_template_sales_meta_language: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "sales") ?? {},
      "language",
    ),
    whatsapp_template_appointment_meta_name: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "appointment") ?? {},
      "name",
    ),
    whatsapp_template_appointment_meta_language: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "appointment") ?? {},
      "language",
    ),
    whatsapp_template_cancel_meta_name: getNestedString(getNestedRecord(whatsappTemplatesMeta, "cancel") ?? {}, "name"),
    whatsapp_template_cancel_meta_language: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "cancel") ?? {},
      "language",
    ),
    whatsapp_template_activity_reminder_meta_name: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "activity_reminder") ?? {},
      "name",
    ),
    whatsapp_template_activity_reminder_meta_language: getNestedString(
      getNestedRecord(whatsappTemplatesMeta, "activity_reminder") ?? {},
      "language",
    ),
    whatsapp_activity_reminder_minutes_before: getNestedNumber(
      getNestedRecord(whatsappTemplatesMeta, "activity_reminder") ?? {},
      "minutes_before",
    ) ?? 90,
    whatsapp_template_prospeccion_sids: (getNestedStringArray(whatsappTemplates, "prospeccion") ?? []).join("\n"),
    whatsapp_prospeccion_prompt_id: getNestedString(whatsappProspeccionConfig, "prompt_id"),
    whatsapp_prospeccion_prompt_version: getNestedString(whatsappProspeccionConfig, "prompt_version"),
    whatsapp_prospeccion_assistant_request: toAssistantRequestSettings(whatsappProspeccionAssistantProfile),
    whatsapp_prospeccion_send_seller_data_to_customer:
      getNestedBoolean(whatsappProspeccionConfig, "send_seller_data_to_customer")
      ?? getNestedBoolean(whatsappConfig, "send_seller_data_to_customer")
      ?? false,
    whatsapp_prospeccion_followup_enabled: getNestedBoolean(whatsappProspeccionConfig, "followup_enabled"),
    whatsapp_prospeccion_inactivity_minutes: getNestedNumber(whatsappProspeccionConfig, "inactivity_minutes"),
    whatsapp_prospeccion_reengage_minutes: getNestedNumber(whatsappProspeccionConfig, "reengage_minutes"),
    whatsapp_prospeccion_reengage_max_attempts: getNestedNumber(whatsappProspeccionConfig, "reengage_max_attempts"),
    whatsapp_prospeccion_escalate_minutes: getNestedNumber(whatsappProspeccionConfig, "escalate_minutes"),
  }
  const messengerConfig = getNestedRecord(config, "messenger") ?? {}
  const messengerInitialValues = {
    messenger_prompt_id: getNestedString(messengerConfig, "prompt_id"),
    messenger_prompt_version: getNestedString(messengerConfig, "prompt_version"),
    messenger_assistant_id: getNestedString(messengerConfig, "assistant_id"),
    messenger_inactivity_hours: getNestedNumber(messengerConfig, "inactivity_hours"),
  }
  const openaiConfig = getNestedRecord(config, "openai") ?? {}
  const openaiGeneralConfig = getNestedRecord(openaiConfig, "general") ?? {}
  const openaiVoiceConfig = getNestedRecord(openaiConfig, "voice") ?? {}
  const openaiInitialValues = {
    general_project_id: getNestedString(openaiGeneralConfig, "project_id"),
    voice_prompt_id: getNestedString(openaiVoiceConfig, "prompt_id"),
    voice_prompt_version: getNestedString(openaiVoiceConfig, "prompt_version"),
    voice_model: getNestedString(openaiVoiceConfig, "model"),
    voice_max_tokens: getNestedNumber(openaiVoiceConfig, "max_tokens"),
    voice_stt_model: getNestedString(openaiVoiceConfig, "stt_model"),
  }
  const denueConfig = getNestedRecord(config, "denue") ?? {}
  const searchInitialValues = {
    denue_base_url: getNestedString(denueConfig, "base_url"),
  }
  const secretKeys = new Set(secrets.map((item) => item.clave.trim().toLowerCase()))
  const hasGeneralApiKey = secretKeys.has("openai.general.api_key")
  const hasVoiceApiKey = secretKeys.has("openai.voice.api_key")
  const hasDenueToken = secretKeys.has("denue.token")
  const hasGoogleApiKey = secretKeys.has("google.places_api_key")
  const tenantId = data?.organizacion_id ?? ""

  return (
    <AppViewLayout title="Settings · Organización" withThemeToggle={false} contentClassName="px-0">
      <div className="flex flex-col gap-6 px-4 py-6 lg:px-6">
        <header className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Configuración</p>
            <h1 className="text-3xl font-semibold tracking-tight">Configuración de la organización</h1>
            <p className="text-muted-foreground max-w-3xl text-sm">
            Revisa y actualiza las funciones de tu organización desde un solo lugar.
            </p>
          <Link href="/onboarding" className="inline-flex text-sm font-medium text-primary hover:underline">
            Ver avance de configuración
          </Link>
        </header>

        <SettingsErrorCallout title="No se pudo recuperar la información" messages={errors} />

        {data?.organizacion_id === MASTER_TENANT_ID && promptConfigResp?.ok ? (
          <TenantTemplateAiPromptConfigPanel initialItems={promptConfigResp.data.items} />
        ) : null}

        <TenantSettingsActionsProvider value={tenantActions}>
          <Card>
            <CardHeader className="space-y-1">
              <CardTitle>Datos generales</CardTitle>
              <CardDescription>
                Actualiza la identidad, contacto, ubicación y datos fiscales de tu organización.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TenantOrganizationInfoForm tenantId={tenantId} info={tenantInfo} showActiveToggle={false} />
            </CardContent>
          </Card>

          {data ? <ContactEmailRequirementCard initialRequired={data.correo_contacto_obligatorio} /> : null}

          <Card>
            <CardHeader className="space-y-1">
              <CardTitle>Módulos</CardTitle>
              <CardDescription>Activa o desactiva las áreas funcionales visibles para esta organización.</CardDescription>
            </CardHeader>
            <CardContent>
              <TenantModuleFlagsForm
                tenantId={tenantId}
                config={config}
                showCommercialModules={tenantId === MASTER_TENANT_ID}
                showAssistantModules
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-1">
              <CardTitle>{tenantInfo?.nombre ?? "Organización"}</CardTitle>
              <CardDescription>
                ID: {tenantId}
                {tenantInfo?.nombre ? ` · ${tenantInfo.nombre}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue={defaultTab}>
                <TabsList className="flex h-auto flex-wrap gap-1">
                  <TabsTrigger value="brand">Imagen empresarial</TabsTrigger>
                  <TabsTrigger value="webchat">Webchat</TabsTrigger>
                  <TabsTrigger value="web-tracking">Página Web</TabsTrigger>
                  <TabsTrigger value="calendar">Agenda</TabsTrigger>
                  <TabsTrigger value="mail">Correo</TabsTrigger>
                  <TabsTrigger value="twilio">Telefonía</TabsTrigger>
                  <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
                  <TabsTrigger value="messenger">Messenger</TabsTrigger>
                  <TabsTrigger value="busqueda">Búsqueda</TabsTrigger>
                  <TabsTrigger value="openai">Inteligencia</TabsTrigger>
                  <TabsTrigger value="close-lead">Cierre</TabsTrigger>
                  <TabsTrigger value="secrets">Secretos</TabsTrigger>
                </TabsList>
                <TabsContent value="brand" className="space-y-6 pt-4">
                  {data ? (
                    <TenantAiBrandContextPanel
                      initialLogoUrl={data.logo_url}
                      initialValues={{
                        ia_descripcion_empresa: data.ia_descripcion_empresa ?? "",
                        ia_productos_servicios: data.ia_productos_servicios ?? "",
                        ia_publico_objetivo: data.ia_publico_objetivo ?? "",
                        ia_propuesta_valor: data.ia_propuesta_valor ?? "",
                        ia_diferenciadores: data.ia_diferenciadores ?? "",
                        ia_restricciones_comerciales: data.ia_restricciones_comerciales ?? "",
                        ia_color_primario: data.ia_color_primario ?? "",
                        ia_color_secundario: data.ia_color_secundario ?? "",
                        ia_color_acento: data.ia_color_acento ?? "",
                        ia_color_fondo: data.ia_color_fondo ?? "",
                        ia_estilo_visual: data.ia_estilo_visual ?? "",
                        ia_radio_bordes: data.ia_radio_bordes ?? "",
                      }}
                    />
                  ) : null}
                  {layoutConfigResp?.ok ? <TenantTemplateAiLayoutsPanel initialItems={layoutConfigResp.data.items} /> : null}
                </TabsContent>
                <TabsContent value="webchat" className="space-y-6 pt-4">
                  <TenantWebchatSettings
                    tenantId={tenantId}
                    initialValues={{
                      enabled: webchatEnabled,
                      assistant_id: getNestedString(webchatConfig, "assistant_id") ?? "",
                      prompt_version: getNestedString(webchatConfig, "prompt_version") ?? "",
                      assistant_request: toAssistantRequestSettings(webchatAssistantProfile),
                      inactivity_minutes:
                        getNestedNumber(webchatConfig, "inactivity_minutes") ??
                        (() => {
                          const hours = getNestedNumber(webchatConfig, "inactivity_hours")
                          return typeof hours === "number" ? hours * 60 : undefined
                        })(),
                      persist_session: getNestedBoolean(webchatConfig, "persist_session"),
                      reengage_minutes: getNestedNumber(webchatConfig, "reengage_minutes"),
                      reengage_max_attempts: getNestedNumber(webchatConfig, "reengage_max_attempts"),
                      escalate_minutes: getNestedNumber(webchatConfig, "escalate_minutes"),
                      webchat_alias: webchatRoute,
                    }}
                  />
                </TabsContent>
                <TabsContent value="web-tracking" className="space-y-6 pt-4">
                  <TenantWebTrackingPanel
                    initialDecision={onboardingResp.ok ? onboardingResp.data.web_tracking_decision : "pendiente"}
                  />
                </TabsContent>
                <TabsContent value="calendar" className="space-y-6 pt-4">
                  <TenantCalendarSettings
                    tenantId={tenantId}
                    initialValues={calendarInitialValues}
                  />
                </TabsContent>
                <TabsContent value="mail" className="space-y-6 pt-4">
                  <div className="space-y-6">
                    <TenantEmailServicePanel
                      data={emailServiceResp.ok ? emailServiceResp.data : null}
                      configurationComplete={onboardingResp.ok && onboardingResp.data.correo?.completado === true}
                      createDomainAction={tenantActionsLib.createTenantEmailDomainAction}
                      verifyDomainAction={tenantActionsLib.verifyTenantEmailDomainAction}
                      removeDomainAction={tenantActionsLib.removeTenantEmailDomainAction}
                      updateSenderAction={tenantActionsLib.updateTenantEmailSenderAction}
                    />
                  </div>
                  <TenantMailSettings
                    tenantId={tenantId}
                    initialValues={mailInitialValues}
                  />
                </TabsContent>
                <TabsContent value="twilio" className="space-y-6 pt-4">
                  <TenantTwilioSettings tenantId={tenantId} initialValues={twilioInitialValues} />
                </TabsContent>
                <TabsContent value="whatsapp" className="space-y-6 pt-4">
                  <MetaAssistedConnectionPanel
                    initialConnection={metaConnectionResp.ok ? metaConnectionResp.data : null}
                    businessId={process.env.META_TALIA_BUSINESS_ID ?? "1358726956043196"}
                  />
                  <TenantWhatsAppMetaSettings
                    tenantId={tenantId}
                    initialValues={whatsappInitialValues}
                  />
                  <TenantWhatsAppRoutes tenantId={tenantId} routes={routes} />
                  <TenantWhatsAppSettings
                    tenantId={tenantId}
                    initialValues={whatsappInitialValues}
                  />
                  <TenantWhatsAppProspeccionSettings tenantId={tenantId} initialValues={whatsappInitialValues} />
                  <TenantWhatsAppValidation tenantId={tenantId} />
                  <WhatsAppAssistantSchedulePanel initialValues={scheduleResp.ok ? scheduleResp.data : null} />
                </TabsContent>
                <TabsContent value="messenger" className="space-y-6 pt-4">
                  <TenantMessengerSettings
                    tenantId={tenantId}
                    initialValues={messengerInitialValues}
                    routes={routes}
                  />
                </TabsContent>
                <TabsContent value="busqueda" className="space-y-6 pt-4">
                  <TenantBusquedaSettings
                    tenantId={tenantId}
                    initialValues={searchInitialValues}
                    hasToken={hasDenueToken}
                    hasGoogleApiKey={hasGoogleApiKey}
                    googlePlacesDecision={onboardingResp.ok ? onboardingResp.data.google_places_decision : "pendiente"}
                  />
                </TabsContent>
                <TabsContent value="openai" className="space-y-6 pt-4">
                  <TenantOpenaiSettings
                    tenantId={tenantId}
                    initialValues={openaiInitialValues}
                    hasGeneralApiKey={hasGeneralApiKey}
                    hasVoiceApiKey={hasVoiceApiKey}
                  />
                </TabsContent>
                <TabsContent value="close-lead" className="space-y-6 pt-4">
                  <WhatsAppCloseWindowForm initialMinutes={whatsappInitialValues.whatsapp_close_after_lead_minutes} />
                  {closeLeadPolicies ? (
                    <CloseLeadPolicyPanel
                      initialWhatsapp={closeLeadPolicies[0]}
                      initialWebchat={closeLeadPolicies[1]}
                    />
                  ) : (
                    <SettingsErrorCallout
                      title="No se pudo cargar el cierre"
                        messages={["No se recibieron las políticas de cierre de la organización actual."]}
                    />
                  )}
                </TabsContent>
                <TabsContent value="secrets" className="space-y-6 pt-4">
                  <TenantSecretsManager tenantId={tenantId} secrets={secrets} />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

        </TenantSettingsActionsProvider>
      </div>
    </AppViewLayout>
  )
}
