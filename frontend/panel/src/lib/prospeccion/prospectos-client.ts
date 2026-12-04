import { refreshSession, shouldAttemptSessionRefresh } from "@/lib/auth/session-refresh"

const RETRYABLE_STATUS = new Set([502, 503, 504, 522, 524])

import type { BuscadorJob } from "./buscador-client"

export type ProspectoItem = {
  id: string
  busqueda_id?: string | null
  resultado_id?: string | null
  display_name: string | null
  name?: string | null
  razon_social?: string | null
  nombre_comercial?: string | null
  titulo?: string | null
  nombre?: string | null
  primer_apellido?: string | null
  segundo_apellido?: string | null
  actividad: string | null
  estrato?: string | null
  phone: string | null
  phone_e164?: string | null
  phone_national?: string | null
  carrier_name?: string | null
  telefono_principal_e164?: string | null
  telefono_movil_1_e164?: string | null
  email: string | null
  correo_principal?: string | null
  correo_secundario?: string | null
  correo_suprimido_activo?: boolean
  postmark_formato_incompatible?: boolean
  email_lookup_status?: string | null
  email_lookup_error?: string | null
  email_lookup_checked_en?: string | null
  email_lookup_details?: Record<string, unknown> | null
  email_quality_tier?: string | null
  email_risk_score?: number | null
  email_recommendation?: string | null
  email_domain_relation?: string | null
  website_lookup_status?: string | null
  website_lookup_error?: string | null
  website_lookup_checked_en?: string | null
  website_http_status?: number | null
  website_final_url?: string | null
  website_dns_ok?: boolean | null
  website_reachable?: boolean | null
  website_functional?: boolean | null
  website_tls_ok?: boolean | null
  website: string | null
  address: string | null
  address_full?: string | null
  tipo_vialidad?: string | null
  nombre_vialidad?: string | null
  numero_exterior?: string | null
  numero_interior?: string | null
  colonia?: string | null
  codigo_postal?: string | null
  estado_nombre?: string | null
  estado_cve?: string | null
  municipio_nombre?: string | null
  municipio_cve?: string | null
  localidad_cve?: string | null
  localidad?: string | null
  asentamiento?: string | null
  entre_calles?: string | null
  referencia?: string | null
  state_name?: string | null
  municipality_name?: string | null
  country_name?: string | null
  pais_nombre?: string | null
  fuente: "google_places" | "denue" | "usuario"
  fuente_busqueda?: string | null
  segmento?: string | null
  lookup_status?: string | null
  lookup_error?: string | null
  whatsapp_permitido?: boolean | null
  llamada_permitida?: boolean | null
  carrier_type?: string | null
  rating?: number | null
  distancia_m?: number | null
  creado_en?: string | null
  scraper_ejecutado?: boolean | null
  scraper_ultimo_en?: string | null
  scraper_ultimo_estado?: string | null
  contact_indicators?: ProspectoContactIndicators | null
  busqueda_ref?: string | null
  metadata?: Record<string, unknown> | null
  query_sort?: string | null
  stage?: string | null
  external_id?: string | null
  lat?: number | null
  lng?: number | null
  cvegeo?: string | null
  telefono_principal_tipo_linea?: string | null
  telefono_principal_extension?: string | null
  telefono_movil_1_tipo_linea?: string | null
  google_primary_type?: string | null
  google_primary_type_display_name?: string | null
  google_types?: string[] | null
  envios_correo_total?: number | null
  envios_whatsapp_total?: number | null
  envios_voz_total?: number | null
  ultimo_envio_correo_en?: string | null
  ultimo_envio_whatsapp_en?: string | null
  ultimo_envio_voz_en?: string | null
  envios_total?: number | null
  buscador_job_id?: string | null
  buscador_result_id?: string | null
  buscador_url?: string | null
  columnarized_at?: string | null
  actualizado_en?: string | null
}

export type ProspectosTableColumnPreference =
  | "prospecto"
  | "correo"
  | "sitio_web"
  | "sitio_verificado"
  | "telefono"
  | "tipo_linea"
  | "telefono_verificado"
  | "fuente"
  | "actividad"
  | "segmento"
  | "tamano_rating"
  | "campana"
  | "con_envio"
  | "ultimo_envio"
  | "creado"

export type ProspectosTablePreferences = {
  order?: ProspectosTableColumnPreference[]
  visibility?: Partial<Record<ProspectosTableColumnPreference, boolean>>
}

export type ProspectosSavedView = {
  id: string
  name: string
  state: Record<string, unknown>
}

export type ProspectoFiltroInput = {
  search?: string | null
  fuente?: "google_places" | "denue" | "usuario" | ""
  lookup_status?: string | null
  email_lookup_status?: string | null
  email_domain_relation?: "same_as_website" | "different_from_website" | "no_website" | "no_email" | ""
  segmento?: string | null
  segmentos?: string[] | null
  actividades?: string[] | null
  metadata_queries?: string[] | null
  tipo_negocio?: string[] | null
  carrier_type?: "mobile" | "landline" | "voip" | ""
  order?: "creado" | "nombre" | "diverso" | null
  stage?: "discover" | "enrich" | "prepare" | "launch" | "evaluate" | ""
  whatsapp_permitido?: boolean | null
  llamada_permitida?: boolean | null
  phone_present?: boolean | null
  email_present?: boolean | null
  website_present?: boolean | null
  geo_estado?: string | null
  geo_municipio?: string | null
  min_rating?: number | null
  estrato_group?: string | null
  date_from?: string | null
  date_to?: string | null
  campana_id?: string | null
  template_id?: string | null
  con_envio?: boolean | null
  con_envio_canales?: Array<"correo" | "whatsapp" | "llamada"> | null
  opt_out_canal?: "correo" | "whatsapp" | "llamada" | null
  opt_out_whatsapp?: boolean | null
  con_scraper?: boolean | null
  envios_correo_min?: number | null
  envios_correo_max?: number | null
  envios_whatsapp_min?: number | null
  envios_whatsapp_max?: number | null
  envios_voz_min?: number | null
  envios_voz_max?: number | null
}

export type ProspeccionCanalConfigInput = {
  canal: "correo" | "whatsapp" | "llamada"
  template_id?: string
  template_ids?: string[]
  subject?: string | null
  body?: string | null
  body_html?: string | null
  message?: string | null
  programado_en?: string | null
  metadata?: Record<string, unknown>
}

export type ProspeccionLista = {
  id: string
  nombre: string
  descripcion?: string | null
  canal?: "correo" | "whatsapp" | "llamada" | null
  filtros: Record<string, unknown>
  metadata?: Record<string, unknown> | null
  total_estimado?: number | null
}

export type ProspeccionCampanaBatch = {
  id: string
  campana_id?: string | null
  campana_nombre?: string | null
  titulo?: string | null
  estado?: string | null
  total_prospectos?: number | null
  canales: string[]
  programacion: Record<string, unknown>
  filtros: Record<string, unknown>
  metadata: Record<string, unknown>
  lista_id?: string | null
  creado_en?: string | null
  totales: Record<string, number>
}

export type ProspeccionCampanaGroup = {
  campana_id?: string | null
  campana_nombre?: string | null
  totales: Record<string, number>
  batches: ProspeccionCampanaBatch[]
}

export type ProspeccionCampanaAtribucionItem = {
  campana_id?: string | null
  campana_nombre?: string | null
  canal?: string | null
  template_id?: string | null
  template_slug?: string | null
  template_nombre?: string | null
  twilio_content_sid?: string | null
  envios_totales: number
  envios_enviados: number
  envios_entregados: number
  envios_fallidos: number
  envios_omitidos: number
  envios_respondidos: number
  envios_pendientes?: number | null
  envios_procesando?: number | null
  envios_enviados_puros?: number | null
  brevo_aperturas: number
  brevo_clicks: number
  sesiones_utm: number
  tasa_entrega_pct: number
  tasa_respuesta_pct: number
  click_to_session_pct: number
}

export type ProspeccionCampanaDuplicateDefaults = {
  campana: {
    id: string
    nombre?: string | null
    descripcion?: string | null
  }
  defaults: {
    campana_id?: string | null
    campana_nombre?: string | null
    titulo?: string | null
    source?: "selected" | "lista" | "filters"
    lista_id?: string | null
    filtros?: ProspectoFiltroInput
    canales?: Record<
      "correo" | "whatsapp" | "llamada",
      {
        enabled?: boolean
        templateSlug?: string | null
        subject?: string | null
        body?: string | null
        message?: string | null
        schedule?: string | null
      }
    >
    programacion?: Record<string, string>
    separacion_segundos?: number | null
  }
}

export type CrmCampaign = {
  id: string
  nombre: string
  tipo?: string | null
  canal?: string | null
  presupuesto?: number | null
  fecha_inicio?: string | null
  fecha_fin?: string | null
  metadata?: Record<string, unknown> | null
}

export type ProspectosResponse = {
  ok: boolean
  items: ProspectoItem[]
  total: number
  total_exact?: boolean
  count_source?: "summary" | "postgrest_exact" | "postgrest_planned" | string
  degraded?: boolean
  has_more?: boolean
  limit: number
  offset: number
}

export type ProspectosBootstrapResponse = {
  ok: boolean
  prospectos: ProspectosResponse
  metadata: {
    ok: boolean
    queries: ProspectoQueryOption[]
    activities: string[]
    segmentos: string[]
    tipos_negocio: string[]
  }
  preferences?: Record<string, unknown> | null
}

export type ProspectoGuardarResponse = {
  ok: boolean
  total: number
  prospectos: ProspectoItem[]
  operation_id?: string
  replayed?: boolean
  solicitados?: number
  cumplen_criterio_contacto?: number
  sin_contacto_requerido?: number
  duplicados_lote?: number
  duplicados_tenant?: number
  nuevos_guardados?: number
  creditos_consumidos?: number
  creditos_restantes?: number
  omitidos_por_limite?: number
  required_contact_mode?: "any"
  period_start?: string
  period_end?: string
}

export type ProspeccionUsageResponse = {
  ok: boolean
  plan: {
    code?: string | null
    name?: string | null
  }
  access_status?: string | null
  period: {
    start: string
    end: string
    source: "billing" | "calendar_utc"
    persisted: boolean
  }
  credits: {
    limit: number
    consumed: number
    remaining: number
    usage_percentage: number
  }
  raw_results: {
    limit: number
    consumed: number
    remaining: number
  }
  required_contact_mode: "any"
}

export type ProspectoLookupResponse = {
  ok: boolean
  procesados: number
  detalles: Array<{ prospecto_id: string; lookup_status?: string | null; carrier_type?: string | null }>
}

export type ProspectoEmailLookupResponse = {
  ok: boolean
  procesados: number
  detalles: Array<{
    prospecto_id: string
    email?: string | null
    email_lookup_status?: string | null
    email_risk_score?: number | null
    email_recommendation?: string | null
  }>
}

export type ProspectoFullLookupResponse = {
  ok: boolean
  parcial?: boolean
  telefonos: {
    procesados: number
    detalles: Array<{ prospecto_id: string; lookup_status?: string | null; carrier_type?: string | null }>
  }
  sitios_web: {
    procesados: number
    fallidos: number
    detalles: Array<{
      prospecto_id: string
      website?: string | null
      website_lookup_status?: string | null
      website_http_status?: number | null
      website_final_url?: string | null
    }>
    errores?: Array<{ prospecto_id?: string | null; error?: string | null }>
  }
  correos: {
    procesados: number
    fallidos: number
    detalles: Array<{
      prospecto_id: string
      email?: string | null
      email_lookup_status?: string | null
      email_risk_score?: number | null
      email_recommendation?: string | null
    }>
    errores?: Array<{ prospecto_id?: string | null; error?: string | null }>
  }
}

export type ProspectoWebsiteLookupResponse = {
  ok: boolean
  procesados: number
  detalles: Array<{
    prospecto_id: string
    website?: string | null
    website_lookup_status?: string | null
    website_http_status?: number | null
    website_final_url?: string | null
  }>
}

export type ChecklistLookupResponse = ProspectoLookupResponse & {
  prospecto_ids?: string[]
}

export type ProspectoContactarResponse = {
  ok: boolean
  batch_id: string
  contactos: ProspectoContactoResumen[]
  total_contactos?: number
  contactos_truncados?: boolean
  omitidos?: ProspeccionOmitido[]
}

export type ContactarProspectosPayload = {
  prospecto_ids?: string[]
  correo_asunto?: string
  correo_cuerpo?: string
  whatsapp_mensaje?: string
  llamada_notas?: string
  lista_id?: string
  filtros?: ProspectoFiltroInput
  canales?: ProspeccionCanalConfigInput[]
  campana_id?: string
  batch_titulo?: string
  cantidad_maxima?: number
  separacion_segundos?: number
  envios_por_lote?: number
  intervalo_entre_lotes_segundos?: number
}

export type ProspectoContactoResumen = {
  prospecto_id: string
  correo?: string
  whatsapp?: string
  llamada?: string
  display_name?: string | null
  email?: string | null
  telefono?: string | null
  segmento?: string | null
  stage?: string | null
}

export type ProspectoCanalIndicator = {
  total?: number | null
  pendientes?: number | null
  exitosos?: number | null
  fallidos?: number | null
  omitidos?: number | null
  cancelados?: number | null
  ultimo_estado?: string | null
  ultima_actividad_en?: string | null
}

export type ProspectoContactIndicators = {
  prospecto_id: string
  canales?: Record<string, ProspectoCanalIndicator> | null
  total_envios?: number | null
  ultimo_contacto_en?: string | null
  total_respuestas?: number | null
  respondio?: boolean | null
  ultima_respuesta_en?: string | null
}

export type ProspeccionOmitido = {
  motivo: string
  prospecto_ids: string[]
  total: number
}

export type ProspectoAuditEntry = {
  id: string
  accion: "insert" | "update" | "delete"
  cambios: Record<string, unknown>
  realizado_por?: string | null
  realizado_en: string
}

export type ChecklistScraperResponse = {
  ok: boolean
  programados: number
  jobs: BuscadorJob[]
}

export async function getProspectosTablePreferences(): Promise<ProspectosTablePreferences | null> {
  const response = await requestJson<{
    ok: boolean
    preferences?: ProspectosTablePreferences | null
  }>("/api/prospeccion/prospectos/preferences")
  return response.preferences ?? null
}

export async function saveProspectosTablePreferences(
  preferences: ProspectosTablePreferences
): Promise<ProspectosTablePreferences | null> {
  const response = await requestJson<{
    ok: boolean
    preferences?: ProspectosTablePreferences | null
  }>("/api/prospeccion/prospectos/preferences", {
    method: "PUT",
    body: JSON.stringify(preferences),
  })
  return response.preferences ?? null
}

export async function listProspectosSavedViews(): Promise<ProspectosSavedView[]> {
  const response = await requestJson<{
    ok: boolean
    views?: ProspectosSavedView[]
  }>("/api/prospeccion/prospectos/views")
  return Array.isArray(response.views) ? response.views : []
}

export async function saveProspectosSavedViews(views: ProspectosSavedView[]): Promise<ProspectosSavedView[]> {
  const response = await requestJson<{
    ok: boolean
    views?: ProspectosSavedView[]
  }>("/api/prospeccion/prospectos/views", {
    method: "PUT",
    body: JSON.stringify({ views }),
  })
  return Array.isArray(response.views) ? response.views : []
}

export type ContactoBatch = {
  id: string
  iniciado_por?: string | null
  canales: string[]
  total_prospectos: number
  estado: string
  programado_en?: string | null
  finalizado_en?: string | null
  metadata?: Record<string, unknown> | null
  creado_en?: string | null
  campana_id?: string | null
  lista_id?: string | null
  titulo?: string | null
  filtros?: Record<string, unknown> | null
  programacion?: Record<string, unknown> | null
  totales?: Record<string, number> | null
  total_envios?: number | null
  envios_enviados?: number | null
  envios_por_lote?: number | null
  intervalo_entre_lotes_segundos?: number | null
  total_lotes?: number | null
  estrategia_plantillas?: string | null
  preparacion_estado?: string | null
  preparacion_total?: number | null
  preparacion_preparados?: number | null
  preparacion_fallidos?: number | null
  preparacion_error?: string | null
}

export type ContactoEnvio = {
  id: string
  batch_id: string
  prospecto_id: string
  canal: "correo" | "whatsapp" | "llamada"
  estado: string
  detalle?: Record<string, unknown> | null
  error?: string | null
  mensaje_id?: string | null
  sesiones_utm?: number | null
  programado_en?: string | null
  procesado_en?: string | null
  numero_lote?: number | null
  lote_programado_en?: string | null
  plantilla_id?: string | null
}

export type ContactoLog = {
  id: string
  prospecto_id: string
  canal: string
  accion?: string | null
  estado: string
  detalle?: Record<string, unknown> | null
  error?: string | null
  creado_en?: string | null
  batch_id?: string | null
  envio_id?: string | null
}

export type ContactoBatchResumen = {
  ok: boolean
  batch: ContactoBatch
  totales: Record<string, number>
  total_envios: number
}

export type ContactoTemplate = {
  id: string
  canal: "correo" | "whatsapp" | "llamada"
  campana_id?: string | null
  version_activa_id?: string | null
  email_creation_mode?: "visual" | "html" | "ai" | null
  email_message_kind?: "transactional" | "broadcast" | null
  slug: string
  nombre: string
  descripcion?: string | null
  asunto?: string | null
  cuerpo_texto?: string | null
  cuerpo_html?: string | null
  activo?: boolean
  provider?: "meta" | null
  usage_scope?: "whats_prosp" | null
  template_name?: string | null
  language_code?: string | null
  meta_category?: "marketing" | "utility" | "authentication" | null
  template_status?: "draft" | "pending" | "approved" | "rejected" | "paused" | "disabled" | "archived" | null
  meta_status?: "draft" | "pending" | "approved" | "rejected" | "paused" | "disabled" | "archived" | null
  meta_template_id?: string | null
  meta_header_format?: "none" | "text" | "image" | "video" | "document" | null
  meta_header_text?: string | null
  meta_header_logo_id?: string | null
  meta_header_sample_handle?: string | null
  meta_footer_text?: string | null
  meta_rejected_reason?: string | null
  meta_synced_at?: string | null
  metadata?: Record<string, unknown> | null
  imagenes?: ContactoTemplateImagen[]
  botones?: WhatsProspTemplateButton[]
}

export type WhatsProspTemplateButton = {
  id?: string | null
  posicion?: number
  tipo: "quick_reply" | "url" | "phone"
  texto: string
  url?: string | null
  telefono?: string | null
  payload?: string | null
}

export type ContactoTemplateImagenVariable =
  | "logo_url"
  | "hero_image_url"
  | "product_image_1_url"
  | "product_image_2_url"
  | "product_image_3_url"
  | "product_image_4_url"
  | "warranty_image_url"

export type ContactoTemplateImagen = {
  id?: string | null
  variable_clave: ContactoTemplateImagenVariable
  logo_id: string
  nombre?: string | null
  file_url?: string | null
}

export type ContactoTemplateVersion = {
  id: string
  organizacion_id: string
  template_id: string
  numero: number
  estado: "borrador" | "probada" | "publicada" | "archivada"
  metodo_creacion: "visual" | "html" | "ai"
  asunto?: string | null
  cuerpo_texto?: string | null
  cuerpo_html?: string | null
  estilo_diseno?: string | null
  creado_en?: string | null
  actualizado_en?: string | null
  publicado_en?: string | null
}

export type WhatsProspTemplateInput = {
  campana_id: string
  slug?: string | null
  nombre: string
  descripcion?: string | null
  cuerpo_texto?: string | null
  template_name: string
  language_code: string
  meta_category: "marketing" | "utility" | "authentication"
  meta_header_format?: "none" | "text" | "image" | "video" | "document"
  meta_header_text?: string | null
  meta_header_logo_id?: string | null
  meta_footer_text?: string | null
  botones?: WhatsProspTemplateButton[]
  template_status?: "draft" | "pending" | "approved" | "rejected" | "paused" | "disabled" | "archived"
  activo?: boolean
  metadata?: Record<string, unknown> | null
  imagenes?: Array<{ variable_clave: ContactoTemplateImagenVariable; logo_id: string }>
}

export type WhatsAppAtribucionTipoMatch = "exacta" | "contiene" | "regex"

export type WhatsAppAtribucionRule = {
  id: string
  parent_regla_id?: string | null
  version?: number | null
  vigente_desde?: string | null
  vigente_hasta?: string | null
  nombre_regla: string
  canal_publicitario: string
  frase_objetivo: string
  frase_normalizada?: string | null
  tipo_match: WhatsAppAtribucionTipoMatch
  campana_publicitaria?: string | null
  adset?: string | null
  anuncio?: string | null
  prioridad: number
  activo: boolean
  metadata?: Record<string, unknown> | null
  creado_en?: string | null
  actualizado_en?: string | null
}

export type WhatsAppAtribucionRuleInput = {
  nombre_regla: string
  canal_publicitario: string
  frase_objetivo: string
  tipo_match: WhatsAppAtribucionTipoMatch
  campana_publicitaria?: string | null
  adset?: string | null
  anuncio?: string | null
  prioridad?: number
  activo?: boolean
  metadata?: Record<string, unknown> | null
}

export type WhatsAppAtribucionRuleUpdateInput = Partial<WhatsAppAtribucionRuleInput>

export type WhatsAppAtribucionGasto = {
  id: string
  canal_publicitario: string
  campana_publicitaria: string
  fecha_inicio: string
  fecha_fin: string
  gasto_real: number
  moneda: string
  estado: "estimado" | "conciliado" | "cancelado" | string
  proveedor?: string | null
  referencia_externa?: string | null
  notas?: string | null
  creado_en?: string | null
  actualizado_en?: string | null
}

export type WhatsAppAtribucionGastoInput = Omit<WhatsAppAtribucionGasto, "id" | "creado_en" | "actualizado_en">

export type WhatsAppAtribucionSimulation = {
  ok: boolean
  match: boolean
  frase_normalizada: string
  applied_match_type?: WhatsAppAtribucionTipoMatch | null
  regla?: WhatsAppAtribucionRule | null
}

export type BrevoCatalogTemplate = {
  id: number
  name: string
  subject?: string | null
  is_active: boolean
  updated_at?: string | null
}

export type ProspectoManualInput = {
  display_name?: string | null
  nombre_comercial?: string | null
  titulo?: string | null
  nombre?: string | null
  primer_apellido?: string | null
  segundo_apellido?: string | null
  actividad?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  address?: string | null
  tipo_vialidad?: string | null
  nombre_vialidad?: string | null
  numero_exterior?: string | null
  numero_interior?: string | null
  colonia?: string | null
  codigo_postal?: string | null
  estado_cve?: string | null
  estado_nombre?: string | null
  municipio_cve?: string | null
  municipio_nombre?: string | null
  localidad_cve?: string | null
  localidad?: string | null
  asentamiento?: string | null
  entre_calles?: string | null
  referencia?: string | null
  segmento?: string | null
  metadata?: Record<string, unknown> | null
}

export type ProspectoUpdateInput = Partial<ProspectoManualInput>

export type ProspectoImportSummary = {
  ok: boolean
  total: number
  created: number
  skipped: number
  prospectos: ProspectoItem[]
  omitidos?: ProspectoImportOmitido[]
}

export type ProspectoImportOmitido = {
  row?: number | null
  display_name?: string | null
  email?: string | null
  phone?: string | null
  motivo: string
  detalle: string
}

export const PROSPECTO_IDS_MAX_BATCH = 300
export const PROSPECTO_IDS_MAX_BATCH_FULL_VALIDATION = 300

/**
 * Build an absolute URL when the code runs on the client, otherwise fall back to env origin.
 */
function buildClientUrl(path: string): URL {
  const origin =
    typeof window === "undefined" ? process.env.NEXT_PUBLIC_PANEL_ORIGIN || "http://localhost" : window.location.origin
  return new URL(path, origin)
}

/**
 * Parse JSON responses, surfacing backend error details when possible.
 */
async function requestJson<T>(input: string, init?: RequestInit, retryAuth = true, retryNetwork = true): Promise<T> {
  let response: Response
  try {
    response = await fetch(input, {
      cache: "no-store",
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error
    }
    if (retryNetwork) {
      await delay(400)
      return requestJson<T>(input, init, retryAuth, false)
    }
    const message = error instanceof Error ? error.message : null
    throw new Error(message || "Error de red al contactar el backend.")
  }

  const rawText = await response.text()
  let data: unknown = null
  if (rawText) {
    try {
      data = JSON.parse(rawText)
    } catch {
      data = rawText
    }
  }

  if (!response.ok) {
    if (retryAuth && shouldAttemptSessionRefresh(response.status, data)) {
      const refreshed = await refreshSession()
      if (refreshed) {
        return requestJson<T>(input, init, false, retryNetwork)
      }
    }
    if (retryNetwork && RETRYABLE_STATUS.has(response.status)) {
      await delay(400)
      return requestJson<T>(input, init, retryAuth, false)
    }
    const friendlyValidationMessage = extractValidationErrorMessage(data, response.status)
    const detail =
      friendlyValidationMessage ||
      extractStringField(data, "detail") ||
      extractStringField(data, "error") ||
      extractStringField(data, "message") ||
      (typeof rawText === "string" && rawText.trim().length ? rawText : null) ||
      `Error ${response.status}`
    if (detail === "whatsapp_template_required") {
      throw new Error(
        "WhatsApp de prospección en frío requiere plantilla aprobada. Configura `whatsapp.templates.sales` o selecciona una plantilla con `twilio_content_sid`."
      )
    }
    if (detail.startsWith("brevo_daily_quota_exceeded:")) {
      const parts = detail.split(":")
      const remaining = Number.parseInt(parts[1] ?? "", 10)
      const requested = Number.parseInt(parts[2] ?? "", 10)
      const quotaDay = parts[3] ?? ""
      if (Number.isFinite(remaining) && Number.isFinite(requested)) {
        const dayLabel = quotaDay ? ` (día Brevo UTC ${quotaDay})` : ""
        throw new Error(
          `No hay cupo suficiente en Brevo para este lote${dayLabel}. Restantes: ${remaining}. Intentas enviar: ${requested}.`
        )
      }
      throw new Error("Se alcanzó la cuota diaria de Brevo para correo.")
    }
    if (detail.startsWith("email_period_quota_exceeded:")) {
      const [, availableText, requestedText] = detail.split(":")
      const available = Number.parseInt(availableText ?? "", 10)
      const requested = Number.parseInt(requestedText ?? "", 10)
      if (Number.isFinite(available) && Number.isFinite(requested)) {
        throw new Error(`No se puede iniciar el lote: la cuota de correo del periodo tiene ${available.toLocaleString("es-MX")} envíos disponibles y este lote necesita ${requested.toLocaleString("es-MX")}. Reduce la selección o solicita una ampliación de cuota.`)
      }
      throw new Error("No hay cuota suficiente de correo para iniciar este lote.")
    }
    if (detail === "email_plan_not_active") {
      throw new Error("No hay un plan de correo activo para iniciar este lote.")
    }
    if (detail === "email_no_valid_recipients") {
      throw new Error("No se puede iniciar el lote: ningún destinatario tiene una dirección de correo válida.")
    }
    throw new Error(detail)
  }

  return (data as T) ?? ({} as T)
}

/**
 * List saved prospects with optional filters for fuente, lookup status or search term.
 */
export type ListProspectosParams = {
  limit?: number
  offset?: number
  search?: string
  fuente?: "google_places" | "denue" | "usuario"
  lookupStatus?: string
  emailLookupStatus?: string
  websiteLookupStatus?: string
  emailDomainRelation?: "same_as_website" | "different_from_website" | "no_website" | "no_email"
  segmento?: string
  segmentos?: string[]
  carrierType?: "mobile" | "landline" | "voip"
  order?: "creado" | "nombre" | "diverso"
  stage?: "discover" | "enrich" | "prepare" | "launch" | "evaluate"
  whatsappPermitido?: boolean
  llamadaPermitida?: boolean
  phonePresent?: boolean
  emailPresent?: boolean
  websitePresent?: boolean
  metadataQueries?: string[]
  actividades?: string[]
  tipoNegocio?: string[]
  dateFrom?: string
  dateTo?: string
  geoEstado?: string
  geoMunicipio?: string
  minRating?: number
  estratoGroup?: "micro" | "pequena" | "mediana" | "grande"
  campanaId?: string
  templateId?: string
  conEnvio?: boolean
  conEnvioCanales?: Array<"correo" | "whatsapp" | "llamada">
  optOutCanal?: "correo" | "whatsapp" | "llamada"
  optOutWhatsapp?: boolean
  optOutCorreo?: boolean
  conScraper?: boolean
  enviosCorreoMin?: number
  enviosCorreoMax?: number
  enviosWhatsappMin?: number
  enviosWhatsappMax?: number
  enviosVozMin?: number
  enviosVozMax?: number
  ultimoEnvioCanal?: "correo" | "whatsapp" | "voz"
  ultimoEnvioDesde?: string
  ultimoEnvioHasta?: string
  includeScraperStatus?: boolean
  includeContactIndicators?: boolean
  countExact?: boolean
  exportCursor?: boolean
  cursorCreatedAt?: string
  cursorId?: string
  prospectoIds?: string[]
  signal?: AbortSignal
}

function buildProspectosListUrl(basePath: string, params: ListProspectosParams = {}): URL {
  const url = buildClientUrl(basePath)
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (typeof params.countExact === "boolean") url.searchParams.set("count_exact", params.countExact ? "true" : "false")
  if (typeof params.exportCursor === "boolean") url.searchParams.set("export_cursor", params.exportCursor ? "true" : "false")
  if (params.cursorCreatedAt) url.searchParams.set("cursor_created_at", params.cursorCreatedAt)
  if (params.cursorId) url.searchParams.set("cursor_id", params.cursorId)
  if (params.prospectoIds?.length) {
    for (const value of params.prospectoIds) {
      if (value?.trim()) url.searchParams.append("prospecto_ids", value.trim())
    }
  }
  if (params.search?.trim().length) url.searchParams.set("search", params.search.trim())
  if (params.fuente) url.searchParams.set("fuente", params.fuente)
  if (params.lookupStatus?.trim().length) url.searchParams.set("lookup_status", params.lookupStatus.trim())
  if (params.emailLookupStatus?.trim().length) {
    url.searchParams.set("email_lookup_status", params.emailLookupStatus.trim())
  }
  if (params.websiteLookupStatus?.trim().length) {
    url.searchParams.set("website_lookup_status", params.websiteLookupStatus.trim())
  }
  if (params.emailDomainRelation?.trim().length) {
    url.searchParams.set("email_domain_relation", params.emailDomainRelation.trim())
  }
  if (params.segmento?.trim().length) url.searchParams.set("segmento", params.segmento.trim())
  if (params.segmentos?.length) {
    for (const value of params.segmentos) {
      const trimmed = value?.trim()
      if (trimmed) url.searchParams.append("segmentos", trimmed)
    }
  }
  if (params.tipoNegocio?.length) {
    for (const value of params.tipoNegocio) {
      const trimmed = value?.trim()
      if (trimmed) url.searchParams.append("tipo_negocio", trimmed)
    }
  }
  if (params.carrierType) url.searchParams.set("carrier_type", params.carrierType)
  if (params.order) url.searchParams.set("order", params.order)
  if (params.stage) url.searchParams.set("stage", params.stage)
  if (typeof params.whatsappPermitido === "boolean") {
    url.searchParams.set("whatsapp_permitido", params.whatsappPermitido ? "true" : "false")
  }
  if (typeof params.llamadaPermitida === "boolean") {
    url.searchParams.set("llamada_permitida", params.llamadaPermitida ? "true" : "false")
  }
  if (typeof params.phonePresent === "boolean") {
    url.searchParams.set("phone_present", params.phonePresent ? "true" : "false")
  }
  if (typeof params.emailPresent === "boolean") {
    url.searchParams.set("email_present", params.emailPresent ? "true" : "false")
  }
  if (typeof params.websitePresent === "boolean") {
    url.searchParams.set("website_present", params.websitePresent ? "true" : "false")
  }
  if (params.dateFrom) {
    url.searchParams.set("date_from", params.dateFrom)
  }
  if (params.dateTo) {
    url.searchParams.set("date_to", params.dateTo)
  }
  if (params.geoEstado?.trim().length) {
    url.searchParams.set("geo_estado", params.geoEstado.trim())
  }
  if (params.geoMunicipio?.trim().length) {
    url.searchParams.set("geo_municipio", params.geoMunicipio.trim())
  }
  if (typeof params.minRating === "number") {
    url.searchParams.set("min_rating", String(params.minRating))
  }
  if (params.estratoGroup) {
    url.searchParams.set("estrato_group", params.estratoGroup)
  }
  if (params.campanaId?.trim().length) {
    url.searchParams.set("campana_id", params.campanaId.trim())
  }
  if (params.templateId?.trim().length) {
    url.searchParams.set("template_id", params.templateId.trim())
  }
  if (typeof params.conEnvio === "boolean") {
    url.searchParams.set("con_envio", params.conEnvio ? "true" : "false")
  }
  if (params.conEnvioCanales?.length) {
    url.searchParams.set("con_envio_canales", params.conEnvioCanales.join(","))
    for (const canal of params.conEnvioCanales) {
      if (canal === "correo" || canal === "whatsapp" || canal === "llamada") {
        url.searchParams.append("con_envio_canal", canal)
      }
    }
  }
  const channelFilterIncludesWhatsapp = params.conEnvioCanales?.includes("whatsapp") ?? false
  if (typeof params.optOutWhatsapp === "boolean" && channelFilterIncludesWhatsapp) {
    url.searchParams.set("opt_out_whatsapp", params.optOutWhatsapp ? "true" : "false")
  }
  if (typeof params.optOutCorreo === "boolean") {
    url.searchParams.set("opt_out_correo", params.optOutCorreo ? "true" : "false")
  }
  if (params.optOutCanal) {
    url.searchParams.set("opt_out_canal", params.optOutCanal)
  }
  if (typeof params.conScraper === "boolean") {
    url.searchParams.set("con_scraper", params.conScraper ? "true" : "false")
  }
  if (typeof params.enviosCorreoMin === "number") {
    url.searchParams.set("envios_correo_min", String(params.enviosCorreoMin))
  }
  if (typeof params.enviosCorreoMax === "number") {
    url.searchParams.set("envios_correo_max", String(params.enviosCorreoMax))
  }
  if (typeof params.enviosWhatsappMin === "number") {
    url.searchParams.set("envios_whatsapp_min", String(params.enviosWhatsappMin))
  }
  if (typeof params.enviosWhatsappMax === "number") {
    url.searchParams.set("envios_whatsapp_max", String(params.enviosWhatsappMax))
  }
  if (typeof params.enviosVozMin === "number") {
    url.searchParams.set("envios_voz_min", String(params.enviosVozMin))
  }
  if (typeof params.enviosVozMax === "number") {
    url.searchParams.set("envios_voz_max", String(params.enviosVozMax))
  }
  if (params.ultimoEnvioCanal) url.searchParams.set("ultimo_envio_canal", params.ultimoEnvioCanal)
  if (params.ultimoEnvioDesde) url.searchParams.set("ultimo_envio_desde", params.ultimoEnvioDesde)
  if (params.ultimoEnvioHasta) url.searchParams.set("ultimo_envio_hasta", params.ultimoEnvioHasta)
  if (typeof params.includeScraperStatus === "boolean") {
    url.searchParams.set("include_scraper_status", params.includeScraperStatus ? "true" : "false")
  }
  if (typeof params.includeContactIndicators === "boolean") {
    url.searchParams.set("include_contact_indicators", params.includeContactIndicators ? "true" : "false")
  }
  if (params.metadataQueries?.length) {
    for (const value of params.metadataQueries) {
      const trimmed = value?.trim()
      if (trimmed) {
        url.searchParams.append("metadata_query", trimmed)
      }
    }
  }
  if (params.actividades?.length) {
    for (const value of params.actividades) {
      const trimmed = value?.trim()
      if (trimmed) {
        url.searchParams.append("actividad", trimmed)
      }
    }
  }
  return url
}

export async function listProspectos(params: ListProspectosParams = {}): Promise<ProspectosResponse> {
  const url = buildProspectosListUrl("/api/prospeccion/prospectos", params)
  return requestJson<ProspectosResponse>(url.toString(), { signal: params.signal })
}

export async function listProspectosBootstrap(
  params: ListProspectosParams & {
    queryFilters?: string[]
    includePreferences?: boolean
  } = {}
): Promise<ProspectosBootstrapResponse> {
  const url = buildProspectosListUrl("/api/prospeccion/prospectos/bootstrap", params)
  if (params.queryFilters?.length) {
    for (const value of params.queryFilters) {
      const trimmed = value?.trim()
      if (trimmed) {
        url.searchParams.append("query", trimmed)
      }
    }
  }
  if (typeof params.includePreferences === "boolean") {
    url.searchParams.set("include_preferences", params.includePreferences ? "true" : "false")
  }
  return requestJson<ProspectosBootstrapResponse>(url.toString())
}

export type ProspectoQueryOption = {
  value: string
  label: string
  count?: number
  created_at?: string | null
  estado?: string | null
  municipio?: string | null
}

export type ProspectosQueryMetadataResult = {
  queries: ProspectoQueryOption[]
  activities: string[]
  segmentos: string[]
  tipos_negocio: string[]
  degraded?: boolean
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const prospectosQueryMetadataInflight = new Map<string, Promise<ProspectosQueryMetadataResult>>()

function buildProspectosQueryMetadataInflightKey(params?: {
  queries?: string[]
  fuente?: "google_places" | "denue" | "usuario"
  dateFrom?: string
  dateTo?: string
  conEnvio?: boolean
  conEnvioCanales?: Array<"correo" | "whatsapp" | "llamada">
  campanaId?: string
  enviosCorreoMin?: number
  enviosCorreoMax?: number
  enviosWhatsappMin?: number
  enviosWhatsappMax?: number
  enviosVozMin?: number
  enviosVozMax?: number
}): string {
  const normalizedQueries = Array.from(
    new Set((params?.queries ?? []).map((value) => value?.trim()).filter((value): value is string => Boolean(value)))
  ).sort()
  return JSON.stringify({
    queries: normalizedQueries,
    fuente: params?.fuente ?? "",
    dateFrom: params?.dateFrom ?? "",
    dateTo: params?.dateTo ?? "",
    conEnvio: params?.conEnvio ?? null,
    conEnvioCanales: [...(params?.conEnvioCanales ?? [])].sort(),
    campanaId: params?.campanaId ?? "",
    enviosCorreoMin: params?.enviosCorreoMin ?? null,
    enviosCorreoMax: params?.enviosCorreoMax ?? null,
    enviosWhatsappMin: params?.enviosWhatsappMin ?? null,
    enviosWhatsappMax: params?.enviosWhatsappMax ?? null,
    enviosVozMin: params?.enviosVozMin ?? null,
    enviosVozMax: params?.enviosVozMax ?? null,
  })
}

export async function listProspectosQueryMetadata(params?: {
  queries?: string[]
  fuente?: "google_places" | "denue" | "usuario"
  dateFrom?: string
  dateTo?: string
  conEnvio?: boolean
  conEnvioCanales?: Array<"correo" | "whatsapp" | "llamada">
  campanaId?: string
  enviosCorreoMin?: number
  enviosCorreoMax?: number
  enviosWhatsappMin?: number
  enviosWhatsappMax?: number
  enviosVozMin?: number
  enviosVozMax?: number
  signal?: AbortSignal
}): Promise<ProspectosQueryMetadataResult> {
  const inflightKey = buildProspectosQueryMetadataInflightKey(params)
  const existingRequest = prospectosQueryMetadataInflight.get(inflightKey)
  if (existingRequest) {
    return existingRequest
  }
  const requestPromise = (async (): Promise<ProspectosQueryMetadataResult> => {
  const url = buildClientUrl("/api/prospeccion/prospectos/queries")
  if (params?.queries?.length) {
    for (const query of params.queries) {
      const trimmed = query?.trim()
      if (trimmed) {
        url.searchParams.append("query", trimmed)
      }
    }
  }
  if (params?.fuente) {
    url.searchParams.set("fuente", params.fuente)
  }
  if (params?.dateFrom) {
    url.searchParams.set("date_from", params.dateFrom)
  }
  if (params?.dateTo) {
    url.searchParams.set("date_to", params.dateTo)
  }
  if (typeof params?.conEnvio === "boolean") url.searchParams.set("con_envio", String(params.conEnvio))
  if (params?.conEnvioCanales?.length) {
    url.searchParams.set("con_envio_canales", params.conEnvioCanales.join(","))
  }
  if (params?.campanaId) url.searchParams.set("campana_id", params.campanaId)
  const countParams = [
    ["envios_correo_min", params?.enviosCorreoMin],
    ["envios_correo_max", params?.enviosCorreoMax],
    ["envios_whatsapp_min", params?.enviosWhatsappMin],
    ["envios_whatsapp_max", params?.enviosWhatsappMax],
    ["envios_voz_min", params?.enviosVozMin],
    ["envios_voz_max", params?.enviosVozMax],
  ] as const
  for (const [key, value] of countParams) {
    if (typeof value === "number") url.searchParams.set(key, String(value))
  }
  const response = await requestJson<{
    queries: Array<
      | string
      | {
          value: string
          label?: string
          count?: number
          created_at?: string | null
          estado?: string | null
          municipio?: string | null
        }
    >
    activities: string[]
    segmentos?: string[]
    tipos_negocio?: string[]
    degraded?: boolean
  }>(url.toString(), { cache: "no-store", signal: params?.signal })
  const normalizedQueries = (response.queries ?? [])
    .map((item) => {
      if (typeof item === "string") {
        return { value: item, label: item, count: undefined, created_at: null, estado: null, municipio: null }
      }
      return {
        value: item.value,
        label: item.label ?? item.value,
        count: item.count,
        created_at: item.created_at ?? null,
        estado: item.estado ?? null,
        municipio: item.municipio ?? null,
      }
    })
    .filter((item) => item.value)
  return {
    queries: normalizedQueries,
    activities: response.activities ?? [],
    segmentos: response.segmentos ?? [],
    tipos_negocio: response.tipos_negocio ?? [],
    degraded: response.degraded === true,
  }
  })()
  prospectosQueryMetadataInflight.set(inflightKey, requestPromise)
  try {
    return await requestPromise
  } finally {
    prospectosQueryMetadataInflight.delete(inflightKey)
  }
}

/**
 * Persist selected results from Google or DENUE searches as prospects.
 */
export async function guardarProspectos(payload: {
  fuente: "google_places" | "denue"
  operation_id?: string
  resultado_ids: string[]
  segmento?: string
  metadata?: Record<string, unknown>
}): Promise<ProspectoGuardarResponse> {
  return requestJson<ProspectoGuardarResponse>("/api/prospeccion/prospectos", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getProspeccionUsage(): Promise<ProspeccionUsageResponse> {
  return requestJson<ProspeccionUsageResponse>("/api/prospeccion/usage")
}

/**
 * Run phone verification for the provided prospect IDs.
 */
export async function verificarProspectos(payload: {
  prospecto_ids: string[]
  country_code?: string
  reintentar?: boolean
}): Promise<ProspectoLookupResponse> {
  const prospectoIds = payload.prospecto_ids
    .map((id) => (id || "").trim())
    .filter((id) => UUID_RE.test(id))
  if (!prospectoIds.length) {
    throw new Error("No hay prospectos válidos para verificar.")
  }
  if (prospectoIds.length > PROSPECTO_IDS_MAX_BATCH) {
    throw new Error(
      `Seleccionaste ${prospectoIds.length} prospectos. El máximo por validación de teléfonos es ${PROSPECTO_IDS_MAX_BATCH}. Divide el envío en lotes.`
    )
  }
  return requestJson<ProspectoLookupResponse>("/api/prospeccion/prospectos/verificar-telefonos", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      prospecto_ids: prospectoIds,
    }),
  })
}

/**
 * Run email validation for the provided prospect IDs.
 */
export async function verificarCorreosProspectos(payload: {
  prospecto_ids: string[]
  reintentar?: boolean
  check_smtp?: boolean
}): Promise<ProspectoEmailLookupResponse> {
  const prospectoIds = payload.prospecto_ids
    .map((id) => (id || "").trim())
    .filter((id) => UUID_RE.test(id))
  if (!prospectoIds.length) {
    throw new Error("No hay prospectos válidos para verificar.")
  }
  if (prospectoIds.length > PROSPECTO_IDS_MAX_BATCH) {
    throw new Error(
      `Seleccionaste ${prospectoIds.length} prospectos. El máximo por validación de correos es ${PROSPECTO_IDS_MAX_BATCH}. Divide el envío en lotes.`
    )
  }
  return requestJson<ProspectoEmailLookupResponse>("/api/prospeccion/prospectos/verificar-correos", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      check_smtp: payload.check_smtp ?? true,
      prospecto_ids: prospectoIds,
    }),
  })
}

/**
 * Run website validation for the provided prospect IDs.
 */
export async function verificarSitiosWebProspectos(payload: {
  prospecto_ids: string[]
  reintentar?: boolean
}): Promise<ProspectoWebsiteLookupResponse> {
  const prospectoIds = payload.prospecto_ids
    .map((id) => (id || "").trim())
    .filter((id) => UUID_RE.test(id))
  if (!prospectoIds.length) {
    throw new Error("No hay prospectos válidos para verificar.")
  }
  if (prospectoIds.length > PROSPECTO_IDS_MAX_BATCH) {
    throw new Error(
      `Seleccionaste ${prospectoIds.length} prospectos. El máximo por validación de sitios web es ${PROSPECTO_IDS_MAX_BATCH}. Divide el envío en lotes.`
    )
  }
  return requestJson<ProspectoWebsiteLookupResponse>("/api/prospeccion/prospectos/verificar-sitios-web", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      prospecto_ids: prospectoIds,
    }),
  })
}

/**
 * Run full validation (phone + website + email) for provided prospect IDs.
 */
export async function verificarCompletoProspectos(payload: {
  prospecto_ids: string[]
  country_code?: string
  check_smtp?: boolean
  reintentar?: boolean
}): Promise<ProspectoFullLookupResponse> {
  const prospectoIds = payload.prospecto_ids
    .map((id) => (id || "").trim())
    .filter((id) => UUID_RE.test(id))
  if (!prospectoIds.length) {
    throw new Error("No hay prospectos válidos para verificar.")
  }
  if (prospectoIds.length > PROSPECTO_IDS_MAX_BATCH_FULL_VALIDATION) {
    throw new Error(
      `Seleccionaste ${prospectoIds.length} prospectos. El máximo por validación completa es ${PROSPECTO_IDS_MAX_BATCH_FULL_VALIDATION}. Divide el proceso en lotes.`
    )
  }
  return requestJson<ProspectoFullLookupResponse>("/api/prospeccion/prospectos/verificar-completo", {
    method: "POST",
    body: JSON.stringify({
      check_smtp: payload.check_smtp ?? true,
      ...payload,
      prospecto_ids: prospectoIds,
    }),
  })
}

export async function ejecutarChecklistLookup(payload: {
  limit?: number
  reintentar?: boolean
  countryCode?: string
} = {}): Promise<ChecklistLookupResponse> {
  const body: Record<string, unknown> = {}
  if (typeof payload.limit === "number") {
    body.limit = payload.limit
  }
  if (typeof payload.reintentar === "boolean") {
    body.reintentar = payload.reintentar
  }
  if (payload.countryCode?.trim().length) {
    body.country_code = payload.countryCode.trim().toUpperCase()
  }
  return requestJson<ChecklistLookupResponse>("/api/prospeccion/prospectos/checklist/lookup", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export async function ejecutarChecklistScraper(payload: {
  limit?: number
  mode?: "generic" | "government" | "intelligent" | "auto" | "stealth"
  maxPages?: number
  maxDepth?: number
  maxRuntime?: number
  prospectoIds?: string[]
} = {}): Promise<ChecklistScraperResponse> {
  const body: Record<string, unknown> = {}
  if (typeof payload.limit === "number") {
    body.limit = payload.limit
  }
  if (payload.mode) {
    body.mode = payload.mode
  }
  if (typeof payload.maxPages === "number") {
    body.max_pages = payload.maxPages
  }
  if (typeof payload.maxDepth === "number") {
    body.max_depth = payload.maxDepth
  }
  if (typeof payload.maxRuntime === "number") {
    body.max_runtime = payload.maxRuntime
  }
  if (Array.isArray(payload.prospectoIds)) {
    const candidateIds = payload.prospectoIds
      .map((id) => (id || "").trim())
      .filter((id) => UUID_RE.test(id))
    if (candidateIds.length > PROSPECTO_IDS_MAX_BATCH) {
      throw new Error(
        `Seleccionaste ${candidateIds.length} prospectos. El máximo por corrida de scraper es ${PROSPECTO_IDS_MAX_BATCH}.`
      )
    }
    for (const id of payload.prospectoIds) {
      const trimmed = (id || "").trim()
      if (UUID_RE.test(trimmed)) {
        if (!Array.isArray(body.prospecto_ids)) {
          body.prospecto_ids = []
        }
        ;(body.prospecto_ids as string[]).push(trimmed)
      }
    }
  }
  return requestJson<ChecklistScraperResponse>("/api/prospeccion/prospectos/checklist/scraper", {
    method: "POST",
    body: JSON.stringify(body),
  })
}

/**
 * Schedule outbound contact (correo, WhatsApp o llamada) for the selected prospects.
 */
export async function contactarProspectos(
  payload: ContactarProspectosPayload,
  idempotencyKey?: string,
): Promise<ProspectoContactarResponse> {
  const key = idempotencyKey?.trim() || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
  return requestJson<ProspectoContactarResponse>("/api/prospeccion/prospectos/contactar", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify(payload),
  })
}

export async function listProspeccionListas(params: {
  limit?: number
  offset?: number
  search?: string
} = {}): Promise<{ ok: boolean; items: ProspeccionLista[]; total: number; limit: number; offset: number }> {
  const url = buildClientUrl("/api/prospeccion/contacto/listas")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (params.search?.trim().length) url.searchParams.set("search", params.search.trim())
  return requestJson(url.toString())
}

export async function createProspeccionLista(payload: {
  nombre: string
  descripcion?: string
  canal?: "correo" | "whatsapp" | "llamada"
  filtros: ProspectoFiltroInput
  metadata?: Record<string, unknown>
}): Promise<{ ok: boolean; lista: ProspeccionLista }> {
  return requestJson("/api/prospeccion/contacto/listas", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateProspeccionLista(
  listaId: string,
  payload: Partial<Omit<ProspeccionLista, "id" | "filtros">> & { filtros?: ProspectoFiltroInput }
): Promise<{ ok: boolean; lista: ProspeccionLista }> {
  return requestJson(`/api/prospeccion/contacto/listas/${listaId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function deleteProspeccionLista(listaId: string): Promise<void> {
  await requestJson(`/api/prospeccion/contacto/listas/${listaId}`, {
    method: "DELETE",
  })
}

export async function getProspeccionCampanas(limit?: number) {
  const url = buildClientUrl("/api/prospeccion/campanas")
  if (typeof limit === "number") url.searchParams.set("limit", String(limit))
  return requestJson<{ ok: boolean; items: ProspeccionCampanaGroup[] }>(url.toString())
}

export async function getProspeccionCampanaAtribucion(params: { campana_id?: string; limit?: number } = {}) {
  const url = buildClientUrl("/api/prospeccion/campanas/atribucion")
  if (params.campana_id?.trim()) {
    url.searchParams.set("campana_id", params.campana_id.trim())
  }
  if (typeof params.limit === "number") {
    url.searchParams.set("limit", String(params.limit))
  }
  return requestJson<{ ok: boolean; items: ProspeccionCampanaAtribucionItem[] }>(url.toString())
}

export async function listWhatsAppAtribucionReglas(params: {
  limit?: number
  offset?: number
  canal_publicitario?: string
  activo?: boolean
  search?: string
  include_historial?: boolean
} = {}) {
  const url = buildClientUrl("/api/prospeccion/whatsapp/atribucion/reglas")
  if (typeof params.limit === "number") {
    url.searchParams.set("limit", String(params.limit))
  }
  if (typeof params.offset === "number") {
    url.searchParams.set("offset", String(params.offset))
  }
  if (params.canal_publicitario?.trim()) {
    url.searchParams.set("canal_publicitario", params.canal_publicitario.trim())
  }
  if (typeof params.activo === "boolean") {
    url.searchParams.set("activo", params.activo ? "true" : "false")
  }
  if (params.search?.trim()) {
    url.searchParams.set("search", params.search.trim())
  }
  if (typeof params.include_historial === "boolean") {
    url.searchParams.set("include_historial", params.include_historial ? "true" : "false")
  }
  return requestJson<{
    ok: boolean
    items: WhatsAppAtribucionRule[]
    total: number
    limit: number
    offset: number
  }>(url.toString())
}

export async function createWhatsAppAtribucionRegla(payload: WhatsAppAtribucionRuleInput) {
  return requestJson<{ ok: boolean; regla: WhatsAppAtribucionRule }>("/api/prospeccion/whatsapp/atribucion/reglas", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateWhatsAppAtribucionRegla(reglaId: string, payload: WhatsAppAtribucionRuleUpdateInput) {
  return requestJson<{ ok: boolean; regla: WhatsAppAtribucionRule; versionado?: boolean; regla_anterior_id?: string }>(
    `/api/prospeccion/whatsapp/atribucion/reglas/${reglaId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  )
}

export async function deleteWhatsAppAtribucionRegla(reglaId: string) {
  await requestJson(`/api/prospeccion/whatsapp/atribucion/reglas/${reglaId}`, {
    method: "DELETE",
  })
}

export async function simulateWhatsAppAtribucionRegla(payload: { frase: string; include_inactive?: boolean }) {
  return requestJson<WhatsAppAtribucionSimulation>("/api/prospeccion/whatsapp/atribucion/reglas/simular", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function listWhatsAppAtribucionGastos(params: {
  limit?: number
  offset?: number
  canal_publicitario?: string
  campana_publicitaria?: string
  estado?: "estimado" | "conciliado" | "cancelado"
  date_from?: string
  date_to?: string
} = {}) {
  const url = buildClientUrl("/api/prospeccion/whatsapp/atribucion/gastos")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (params.canal_publicitario?.trim()) url.searchParams.set("canal_publicitario", params.canal_publicitario.trim())
  if (params.campana_publicitaria?.trim()) url.searchParams.set("campana_publicitaria", params.campana_publicitaria.trim())
  if (params.estado) url.searchParams.set("estado", params.estado)
  if (params.date_from) url.searchParams.set("date_from", params.date_from)
  if (params.date_to) url.searchParams.set("date_to", params.date_to)
  return requestJson<{ ok: boolean; items: WhatsAppAtribucionGasto[]; total: number; limit: number; offset: number }>(url.toString())
}

export async function createWhatsAppAtribucionGasto(payload: WhatsAppAtribucionGastoInput) {
  return requestJson<{ ok: boolean; gasto: WhatsAppAtribucionGasto }>("/api/prospeccion/whatsapp/atribucion/gastos", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateWhatsAppAtribucionGasto(gastoId: string, payload: Partial<WhatsAppAtribucionGastoInput>) {
  return requestJson<{ ok: boolean; gasto: WhatsAppAtribucionGasto }>(
    `/api/prospeccion/whatsapp/atribucion/gastos/${gastoId}`,
    { method: "PATCH", body: JSON.stringify(payload) },
  )
}

export async function deleteWhatsAppAtribucionGasto(gastoId: string) {
  await requestJson(`/api/prospeccion/whatsapp/atribucion/gastos/${gastoId}`, { method: "DELETE" })
}

export async function getProspeccionCampanaPreset(campanaId: string) {
  return requestJson<{ ok: boolean } & ProspeccionCampanaDuplicateDefaults>(
    `/api/prospeccion/campanas/${campanaId}/duplicar`
  )
}

export async function updateProspeccionCampana(
  campanaId: string,
  payload: {
    campana_nombre?: string
    batch_titulo?: string
    lista_id?: string | null
    filtros?: ProspectoFiltroInput
    canales?: ProspeccionCanalConfigInput[]
    separacion_segundos?: number
  }
) {
  return requestJson<{
    ok: boolean
    campana_id: string
    batch_id: string
    contactos: ProspectoContactoResumen[]
    omitidos?: ProspeccionOmitido[]
  }>(`/api/prospeccion/campanas/${campanaId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function deleteProspeccionCampana(campanaId: string) {
  return requestJson<{ ok: boolean; campana_id: string; envios_cancelados: number }>(
    `/api/prospeccion/campanas/${campanaId}`,
    { method: "DELETE", body: JSON.stringify({}) }
  )
}

export async function listCrmCampaigns() {
  return requestJson<CrmCampaign[]>("/api/prospeccion/crm/campanas")
}

export async function createCrmCampaign(payload: {
  nombre: string
  tipo?: string
  canal: "correo" | "whatsapp" | "llamada"
  presupuesto?: number
  fecha_inicio?: string
  fecha_fin?: string
  metadata?: Record<string, unknown>
}) {
  return requestJson<CrmCampaign>("/api/prospeccion/crm/campanas", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export type ConvertirProspectoPayload = {
  nombre?: string
  correo?: string
  correo_principal?: string
  correo_secundario?: string
  telefono?: string
  telefono_principal_e164?: string
  telefono_principal_tipo_linea?: string
  telefono_principal_extension?: string
  company_name?: string
  website?: string
  segmento?: string
  actividad?: string
  notas?: string
  stage?: "discover" | "enrich" | "prepare" | "launch" | "evaluate"
  canal_origen?: "correo" | "whatsapp" | "llamada" | "otro"
}

export async function convertirProspectoAContacto(prospectoId: string, payload: ConvertirProspectoPayload) {
  return requestJson<{ ok: boolean; prospecto: ProspectoItem; contacto: Record<string, unknown> }>(
    `/api/prospeccion/prospectos/${prospectoId}/convertir-contacto`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  )
}

export async function listContactoBatches(params: {
  limit?: number
  offset?: number
  estado?: string
  campana_id?: string
  order?: "reciente" | "antiguo"
  include_resumen?: boolean
  include_total?: boolean
} = {}): Promise<{ ok: boolean; items: ContactoBatch[]; total: number; limit: number; offset: number }> {
  const url = buildClientUrl("/api/prospeccion/contacto/batches")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (params.estado?.trim()) url.searchParams.set("estado", params.estado.trim())
  if (params.campana_id?.trim()) url.searchParams.set("campana_id", params.campana_id.trim())
  if (params.order) url.searchParams.set("order", params.order)
  if (params.include_resumen) url.searchParams.set("include_resumen", "true")
  if (params.include_total === false) url.searchParams.set("include_total", "false")
  return requestJson(url.toString())
}

export async function getContactoBatchResumen(batchId: string): Promise<ContactoBatchResumen> {
  return requestJson<ContactoBatchResumen>(`/api/prospeccion/contacto/batches/${batchId}`)
}

export async function listContactoEnvios(params: {
  limit?: number
  offset?: number
  batch_id?: string
  prospecto_id?: string
  canal?: "correo" | "whatsapp" | "llamada"
  estado?: string
  order?: "reciente" | "antiguo"
  include_total?: boolean
  include_sesiones_utm?: boolean
} = {}, signal?: AbortSignal): Promise<{ ok: boolean; items: ContactoEnvio[]; total: number; limit: number; offset: number }> {
  const url = buildClientUrl("/api/prospeccion/contacto/envios")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (params.batch_id) url.searchParams.set("batch_id", params.batch_id)
  if (params.prospecto_id) url.searchParams.set("prospecto_id", params.prospecto_id)
  if (params.canal) url.searchParams.set("canal", params.canal)
  if (params.estado?.trim()) url.searchParams.set("estado", params.estado.trim())
  if (params.order) url.searchParams.set("order", params.order)
  if (params.include_total === false) url.searchParams.set("include_total", "false")
  if (params.include_sesiones_utm === false) url.searchParams.set("include_sesiones_utm", "false")
  return requestJson(url.toString(), { signal })
}

export async function listContactoEnviosPorProspecto(
  prospectoId: string,
  params: { limit?: number; offset?: number } = {}
): Promise<{ ok: boolean; items: ContactoEnvio[]; total: number; limit: number; offset: number }> {
  const url = buildClientUrl(`/api/prospeccion/prospectos/${prospectoId}/contactos`)
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  return requestJson(url.toString())
}

export async function listProspectoContactIndicators(prospectoIds: string[]) {
  const normalizedIds = Array.from(
    new Set(
      prospectoIds
        .map((value) => (value || "").trim())
        .filter((value) => value.length > 0)
    )
  )
  if (!normalizedIds.length) {
    return { ok: true, items: [] as ProspectoContactIndicators[] }
  }
  const CHUNK_SIZE = 40
  const chunks: string[][] = []
  for (let index = 0; index < normalizedIds.length; index += CHUNK_SIZE) {
    chunks.push(normalizedIds.slice(index, index + CHUNK_SIZE))
  }
  const responses = await Promise.all(
    chunks.map(async (chunk) => {
      const url = buildClientUrl("/api/prospeccion/prospectos/contact-indicadores")
      const search = new URLSearchParams(url.search)
      for (const id of chunk) {
        search.append("prospecto_id", id)
      }
      url.search = search.toString()
      return requestJson<{ ok: boolean; items: ProspectoContactIndicators[] }>(url.toString())
    })
  )
  const mergedItems: ProspectoContactIndicators[] = []
  for (const response of responses) {
    if (Array.isArray(response.items)) {
      mergedItems.push(...response.items)
    }
  }
  return { ok: true, items: mergedItems }
}

export async function listContactoLogs(params: {
  limit?: number
  offset?: number
  batch_id?: string
  envio_id?: string
  prospecto_id?: string
  canal?: "correo" | "whatsapp" | "llamada"
  estado?: string
  order?: "reciente" | "antiguo"
  include_total?: boolean
} = {}): Promise<{ ok: boolean; items: ContactoLog[]; total: number; limit: number; offset: number }> {
  const url = buildClientUrl("/api/prospeccion/contacto/logs")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (typeof params.offset === "number") url.searchParams.set("offset", String(params.offset))
  if (params.batch_id) url.searchParams.set("batch_id", params.batch_id)
  if (params.envio_id) url.searchParams.set("envio_id", params.envio_id)
  if (params.prospecto_id) url.searchParams.set("prospecto_id", params.prospecto_id)
  if (params.canal) url.searchParams.set("canal", params.canal)
  if (params.estado?.trim()) url.searchParams.set("estado", params.estado.trim())
  if (params.order) url.searchParams.set("order", params.order)
  if (params.include_total === false) url.searchParams.set("include_total", "false")
  return requestJson(url.toString())
}

export async function listProspectoAudit(
  prospectoId: string,
  params: { limit?: number } = {},
): Promise<{ ok: boolean; items: ProspectoAuditEntry[] }> {
  const url = buildClientUrl(`/api/prospeccion/prospectos/${prospectoId}/audit`)
  if (typeof params.limit === "number") {
    url.searchParams.set("limit", String(params.limit))
  }
  return requestJson(url.toString())
}

export async function listContactoTemplates(params: {
  canal?: "correo" | "whatsapp" | "llamada"
  campana_id?: string
  approvedWhatsAppOnly?: boolean
  includeArchived?: boolean
} = {}) {
  const shouldIncludeWhatsApp = !params.canal || params.canal === "whatsapp"
  const shouldIncludeLegacy = !params.canal || params.canal === "correo" || params.canal === "llamada"

  const requests: Array<Promise<{ ok: boolean; items: ContactoTemplate[] }>> = []
  if (shouldIncludeLegacy) {
    const url = buildClientUrl("/api/prospeccion/contacto/templates")
    if (params.canal && params.canal !== "whatsapp") url.searchParams.set("canal", params.canal)
    if (params.campana_id?.trim()) url.searchParams.set("campana_id", params.campana_id.trim())
    requests.push(requestJson<{ ok: boolean; items: ContactoTemplate[] }>(url.toString()))
  }
  if (shouldIncludeWhatsApp) {
    const url = buildClientUrl("/api/prospeccion/whatsapp/templates")
    url.searchParams.set("page", "1")
    url.searchParams.set("page_size", "100")
    url.searchParams.set("active", "true")
    if (params.approvedWhatsAppOnly) url.searchParams.set("template_status", "approved")
    requests.push(requestJson<{ ok: boolean; items: ContactoTemplate[] }>(url.toString()))
  }
  const responses = await Promise.all(requests)
  const merged: ContactoTemplate[] = []
  responses.forEach((response) => {
    ;(response.items ?? []).forEach((item) => {
      if (!item || !item.id) return
      if (merged.some((existing) => existing.id === item.id)) return
      merged.push(item)
    })
  })

  const selectable = merged.filter(
    (item) =>
      item.activo !== false &&
      (params.includeArchived || item.template_status !== "archived") &&
      (!params.approvedWhatsAppOnly || item.canal !== "whatsapp" || item.template_status === "approved"),
  )
  const metaWhatsAppNames = new Set(
    selectable
      .filter((item) => item.canal === "whatsapp" && item.provider === "meta" && item.usage_scope === "whats_prosp")
      .map((item) => item.nombre.trim().normalize("NFKC").toLocaleLowerCase()),
  )
  const withoutLegacyWhatsAppDuplicates = selectable.filter((item) => {
    if (item.canal !== "whatsapp" || (item.provider === "meta" && item.usage_scope === "whats_prosp")) {
      return true
    }
    const name = item.nombre.trim().normalize("NFKC").toLocaleLowerCase()
    return !metaWhatsAppNames.has(name)
  })

  if (params.campana_id?.trim()) {
    const campaignId = params.campana_id.trim()
    const campaignItems = withoutLegacyWhatsAppDuplicates.filter((item) => {
      const metadataCampaignId = item.metadata && typeof item.metadata.campana_id === "string" ? item.metadata.campana_id : ""
      return item.campana_id === campaignId || metadataCampaignId === campaignId
    })
    // Las plantillas WhatsApp históricas no siempre guardan campaña. No se ocultan
    // mientras no exista ninguna plantilla asociada que permita filtrar con seguridad.
    if (campaignItems.length) return { ok: true, items: campaignItems }
  }
  return { ok: true, items: withoutLegacyWhatsAppDuplicates }
}

export async function createContactoTemplate(payload: {
  canal: "correo" | "whatsapp" | "llamada"
  email_creation_mode?: "visual" | "html" | "ai" | null
  email_message_kind?: "transactional" | "broadcast" | null
  nombre: string
  slug: string
  descripcion?: string | null
  asunto?: string | null
  cuerpo_texto?: string | null
  cuerpo_html?: string | null
  metadata?: Record<string, unknown>
  activo?: boolean
  campana_id?: string | null
  imagenes?: Array<{ variable_clave: ContactoTemplateImagenVariable; logo_id: string }>
}) {
  return requestJson<{ ok: boolean; template: ContactoTemplate }>("/api/prospeccion/contacto/templates", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateContactoTemplate(
  templateId: string,
  payload: {
    canal?: "correo" | "whatsapp" | "llamada"
    email_creation_mode?: "visual" | "html" | "ai" | null
    email_message_kind?: "transactional" | "broadcast" | null
    nombre?: string
    slug?: string
    descripcion?: string | null
    asunto?: string | null
    cuerpo_texto?: string | null
    cuerpo_html?: string | null
    metadata?: Record<string, unknown>
    activo?: boolean
    campana_id?: string | null
    imagenes?: Array<{ variable_clave: ContactoTemplateImagenVariable; logo_id: string }>
  },
) {
  return requestJson<{ ok: boolean; template: ContactoTemplate }>(`/api/prospeccion/contacto/templates/${templateId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function listContactoTemplateVersions(templateId: string) {
  return requestJson<{ ok: boolean; items: ContactoTemplateVersion[] }>(
    `/api/prospeccion/contacto/templates/${templateId}/versions`,
  )
}

export async function createContactoTemplateVersion(
  templateId: string,
  payload: {
    metodo_creacion: "visual" | "html" | "ai"
    asunto?: string | null
    cuerpo_texto?: string | null
    cuerpo_html?: string | null
    estilo_diseno?: string | null
    bloques?: Array<{
      orden: number
      tipo_bloque: "texto" | "imagen" | "boton" | "separador" | "espacio" | "columnas" | "firma"
      titulo?: string | null
      contenido?: string | null
      destino_url?: string | null
      logo_id?: string | null
      columnas?: Array<{
        orden: 0 | 1
        ancho_porcentaje: number
        elementos?: Array<{
          orden: number
          tipo_elemento: "texto" | "imagen" | "boton"
          contenido?: string | null
          destino_url?: string | null
          logo_id?: string | null
        }>
      }>
    }>
  },
) {
  return requestJson<{ ok: boolean; version: ContactoTemplateVersion }>(
    `/api/prospeccion/contacto/templates/${templateId}/versions`,
    { method: "POST", body: JSON.stringify(payload) },
  )
}

export async function sendContactoTemplateTest(payload: {
  destinatario: string
  asunto: string
  cuerpo_texto?: string | null
  cuerpo_html?: string | null
  campana_id: string
  template_id?: string | null
}) {
  return requestJson<{
    ok: boolean
    recipient: string
    provider: string
    provider_message_id: string
    sample_prospect: string
  }>("/api/prospeccion/contacto/templates/send-test", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function publishContactoTemplateVersion(templateId: string, versionId: string) {
  return requestJson<{ ok: boolean; version: ContactoTemplateVersion }>(
    `/api/prospeccion/contacto/templates/${templateId}/versions/${versionId}/publish`,
    { method: "POST" },
  )
}

export async function deleteContactoTemplateVersion(templateId: string, versionId: string) {
  await requestJson(
    `/api/prospeccion/contacto/templates/${templateId}/versions/${versionId}`,
    { method: "DELETE" },
  )
}

export async function getContactoTemplateVersionTree(templateId: string, versionId: string) {
  return requestJson<{
    ok: boolean
    version: ContactoTemplateVersion
    bloques: Array<Record<string, unknown>>
  }>(`/api/prospeccion/contacto/templates/${templateId}/versions/${versionId}`)
}

export async function deleteContactoTemplate(templateId: string) {
  await requestJson(`/api/prospeccion/contacto/templates/${templateId}`, {
    method: "DELETE",
  })
}

export async function createWhatsProspTemplate(payload: WhatsProspTemplateInput) {
  return requestJson<{ ok: boolean; template: ContactoTemplate }>("/api/prospeccion/whatsapp/templates", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function updateWhatsProspTemplate(
  templateId: string,
  payload: Partial<WhatsProspTemplateInput>,
) {
  return requestJson<{ ok: boolean; template: ContactoTemplate }>(`/api/prospeccion/whatsapp/templates/${templateId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function syncWhatsProspTemplate(templateId: string) {
  return requestJson<{ ok: boolean; template: ContactoTemplate; source: string }>(
    `/api/prospeccion/whatsapp/templates/${templateId}/sync`,
    { method: "POST" },
  )
}

export async function deleteWhatsProspTemplate(templateId: string) {
  await requestJson(`/api/prospeccion/whatsapp/templates/${templateId}`, {
    method: "DELETE",
  })
}

export async function listBrevoCatalogTemplates(params: { limit?: number; search?: string } = {}) {
  const url = buildClientUrl("/api/prospeccion/contacto/templates/brevo-catalog")
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  if (params.search?.trim()) url.searchParams.set("search", params.search.trim())
  return requestJson<{ ok: boolean; items: BrevoCatalogTemplate[] }>(url.toString())
}

export async function importBrevoContactoTemplate(payload: {
  brevo_template_id: number
  campana_id: string
  slug?: string | null
  nombre?: string | null
  descripcion?: string | null
}) {
  return requestJson<{ ok: boolean; template: ContactoTemplate }>("/api/prospeccion/contacto/templates/import-brevo", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function reintentarContactoEnvio(envioId: string) {
  return requestJson<{ ok: boolean; envio: ContactoEnvio }>(
    `/api/prospeccion/contacto/envios/${envioId}/reintentar`,
    {
      method: "POST",
    }
  )
}

export async function cancelarContactoEnvio(envioId: string) {
  return requestJson<{ ok: boolean; envio: ContactoEnvio }>(
    `/api/prospeccion/contacto/envios/${envioId}/cancelar`,
    {
      method: "POST",
    }
  )
}

export async function cancelarContactoBatch(batchId: string) {
  return requestJson<{ ok: boolean; batch: ContactoBatch; envios_cancelados: number }>(
    `/api/prospeccion/contacto/batches/${batchId}/cancelar`,
    {
      method: "POST",
    }
  )
}

export type BrevoQuotaSnapshot = {
  ok: boolean
  configured: boolean
  available: boolean
  timezone?: string | null
  date_local?: string | null
  date_brevo_utc?: string | null
  sent_today: number | null
  scheduled_today?: number | null
  projected_today?: number | null
  daily_limit: number | null
  remaining: number | null
  remaining_after_scheduled?: number | null
  usage_pct: number | null
  plan_type?: string | null
  plan_credits?: number | null
  warnings?: string[]
}

export type EmailCapacitySnapshot = {
  ok: boolean
  configured: boolean
  available: boolean
  period_kind: "daily" | "monthly" | null
  period_start?: string | null
  period_end?: string | null
  sent: number | null
  scheduled: number | null
  projected: number | null
  limit: number | null
  remaining: number | null
  usage_pct: number | null
  timezone?: string | null
  date_local?: string | null
  date_utc?: string | null
  warnings?: string[]
}

export type ProspeccionMetricasCampanaSummary = {
  envios_totales: number
  envios_enviados: number
  envios_entregados: number
  envios_respondidos: number
  brevo_aperturas: number
  brevo_clicks: number
  sesiones_utm: number
  tasa_entrega_pct: number
  tasa_respuesta_pct: number
}

export type ProspeccionMetricasWhatsAppCampanaSummary = {
  batches_total: number
  batches_completados: number
  batches_en_proceso: number
  batches_error: number
  prospectos_total: number
  mensajes_salientes: number
  mensajes_con_evento_entrega: number
  mensajes_entregados: number
  mensajes_leidos: number
  mensajes_fallidos: number
  mensajes_sin_evento_entrega: number
  mensajes_entrantes: number
  conversaciones_total: number
  conversaciones_respondidas: number
  conversaciones_sin_respuesta: number
  oportunidades_total: number
  oportunidades_abiertas: number
  oportunidades_ganadas: number
  oportunidades_perdidas: number
  monto_estimado_total: number
  tasa_entrega_pct: number
  tasa_lectura_pct: number
  tasa_fallo_pct: number
  tasa_trazabilidad_pct: number
  tasa_respuesta_pct: number
  tasa_oportunidad_pct: number
  tasa_cierre_pct: number
}

export type ProspeccionMetricasWhatsAppCampanaItem = ProspeccionMetricasWhatsAppCampanaSummary & {
  campana_id?: string | null
  campana_nombre?: string | null
  canal?: string | null
  template_id?: string | null
  template_slug?: string | null
  template_nombre?: string | null
  twilio_content_sid?: string | null
}

export type ProspeccionResultadoComercialWhatsAppSummary = {
  campanas: number
  envios: number
  entregados: number
  conversaciones: number
  respondieron: number
  oportunidades: number
  clientes: number
  costo_total: number
  costo_por_conversacion: number | null
  costo_por_oportunidad: number | null
  costo_adquisicion: number | null
  pendientes_cobro: number
  costo_estado: "sin_datos" | "conciliado" | "pendiente_conciliacion" | string
  tasa_entrega_pct: number
  tasa_respuesta_pct: number
  tasa_cierre_pct: number
}

export type ProspeccionResultadoComercialWhatsAppItem =
  Omit<ProspeccionResultadoComercialWhatsAppSummary, "campanas"> & {
    campana_id?: string | null
    campana_nombre?: string | null
    canal?: string | null
  }

export type ProspeccionMetricasFrasesSummary = {
  conversaciones_atribuidas: number
  contactos_unicos: number
  oportunidades_creadas: number
  clientes: number
  tasa_conversacion_oportunidad_pct: number
  monto_estimado_total: number
  gasto_publicitario: number
  moneda_gasto: string
  gasto_estado: "sin_datos" | "estimado" | "conciliado" | string
  cpo: number | null
  cac: number | null
}

export type ProspeccionMetricasFrasesByChannel = {
  canal_publicitario: string
  conversaciones_atribuidas: number
  contactos_unicos: number
  oportunidades_creadas: number
  tasa_conversacion_oportunidad_pct: number
  monto_estimado_total: number
}

export type ProspeccionMetricasFrasesByRule = {
  regla_id?: string | null
  regla_nombre: string
  frase_objetivo?: string | null
  canal_publicitario: string
  campana_publicitaria?: string | null
  conversaciones_atribuidas: number
  contactos_unicos: number
  oportunidades_creadas: number
  clientes: number
  tasa_conversacion_oportunidad_pct: number
  monto_estimado_total: number
  gasto_publicitario: number
  moneda_gasto: string
  gasto_estado: "sin_datos" | "estimado" | "conciliado" | string
  cpo: number | null
  cac: number | null
}

export type ProspeccionMetricasCampanaTimeseriesItem = {
  fecha: string
  envios_totales: number
  envios_enviados: number
  envios_entregados: number
  envios_respondidos: number
  envios_fallidos: number
  envios_omitidos: number
}

export type ProspeccionMetricasFrasesTimeseriesItem = {
  fecha: string
  conversaciones_atribuidas: number
  oportunidades_creadas: number
  monto_estimado_total: number
}

export type ProspeccionSaludCanales = {
  correo: {
    intentados: number
    aceptados: number
    entregados: number
    abiertos: number
    clics: number
    respondieron: number
    fallidos: number
    rebotes_temporales: number | null
    rebotes_permanentes: number | null
    bajas: number | null
    quejas: number | null
    datos_pendientes: string[]
  }
  whatsapp: {
    intentados: number
    aceptados: number
    entregados: number
    leidos: number
    respondieron: number
    fallidos: number
    no_entregados: number
    bajas: number | null
    bloqueados: number | null
    datos_pendientes: string[]
  }
  llamada: {
    intentados: number
    aceptados: number
    realizadas: number
    respondieron: number
    fallidos: number
    datos_pendientes: string[]
  }
}

export type ProspeccionMetricasResponse = {
  ok: boolean
  warnings?: string[]
  filters: {
    date_from?: string | null
    date_to?: string | null
    campana_id?: string | null
    canal: "todos" | "correo" | "whatsapp" | "llamada"
    campana_publicitaria?: string | null
    regla_id?: string | null
  }
  campanas: {
    summary: ProspeccionMetricasCampanaSummary
    items: ProspeccionCampanaAtribucionItem[]
    timeseries: ProspeccionMetricasCampanaTimeseriesItem[]
  }
  campanas_correo: {
    summary: ProspeccionMetricasCampanaSummary
    items: ProspeccionCampanaAtribucionItem[]
    timeseries: ProspeccionMetricasCampanaTimeseriesItem[]
  }
  campanas_whatsapp: {
    summary: ProspeccionMetricasWhatsAppCampanaSummary
    items: ProspeccionMetricasWhatsAppCampanaItem[]
  }
  frases_whatsapp: {
    summary: ProspeccionMetricasFrasesSummary
    by_channel: ProspeccionMetricasFrasesByChannel[]
    by_rule: ProspeccionMetricasFrasesByRule[]
    timeseries: ProspeccionMetricasFrasesTimeseriesItem[]
  }
  resultado_comercial_whatsapp?: {
    summary: ProspeccionResultadoComercialWhatsAppSummary
    items: ProspeccionResultadoComercialWhatsAppItem[]
    timeseries: Array<Record<string, unknown>>
  }
  salud_canales?: ProspeccionSaludCanales
}

export type LandingCtaVariantSummary = {
  variant: string
  clicks: number
  share_pct: number
}

export type LandingCtaByCta = {
  cta_id: string
  clicks: number
}

export type LandingCtaByVariantCta = {
  variant: string
  cta_id: string
  clicks: number
}

export type LandingCtaByDay = {
  date: string
  variant: string
  clicks: number
}

export type LandingCtaByHour = {
  hour: number
  variant: string
  clicks: number
}

export type LandingCtaByWeekday = {
  weekday: number
  variant: string
  clicks: number
}

export type LandingCtaByPath = {
  path: string
  clicks: number
  share_pct: number
}

export type LandingCtaByPathVariant = {
  path: string
  variant: string
  clicks: number
}

export type LandingCtaByPathCta = {
  path: string
  cta_id: string
  clicks: number
}

export type LandingCtaByAbQuery = {
  ab_query: string
  clicks: number
  share_pct: number
}

export type LandingCtaEventsResponse = {
  ok: boolean
  total: number
  by_variant: LandingCtaVariantSummary[]
  by_cta: LandingCtaByCta[]
  by_variant_cta: LandingCtaByVariantCta[]
  by_day: LandingCtaByDay[]
  by_hour?: LandingCtaByHour[]
  by_weekday?: LandingCtaByWeekday[]
  by_path?: LandingCtaByPath[]
  by_path_variant?: LandingCtaByPathVariant[]
  by_path_cta?: LandingCtaByPathCta[]
  by_ab_query?: LandingCtaByAbQuery[]
  timezone?: string
  events?: Array<{
    created_at?: string | null
    created_at_local?: string | null
    variant?: string | null
    ab_query?: string | null
    cta_id?: string | null
    location_href?: string | null
    path?: string | null
    referrer?: string | null
  }>
}

export async function getBrevoQuota() {
  return requestJson<BrevoQuotaSnapshot>("/api/prospeccion/contacto/brevo-quota")
}

export async function getEmailCapacity() {
  return requestJson<EmailCapacitySnapshot>("/api/prospeccion/contacto/email-capacity")
}

export async function getProspeccionMetricas(params: {
  date_from?: string
  date_to?: string
  campana_id?: string
  canal?: "todos" | "correo" | "whatsapp" | "llamada"
  campana_publicitaria?: string
  regla_id?: string
  limit?: number
  include_campaign_timeseries?: boolean
  include_whatsapp_timeseries?: boolean
  include_whatsapp_channels?: boolean
  lite?: boolean
} = {}, signal?: AbortSignal) {
  const url = buildClientUrl("/api/prospeccion/metricas")
  if (params.date_from) url.searchParams.set("date_from", params.date_from)
  if (params.date_to) url.searchParams.set("date_to", params.date_to)
  if (params.campana_id) url.searchParams.set("campana_id", params.campana_id)
  if (params.canal) url.searchParams.set("canal", params.canal)
  if (params.campana_publicitaria) url.searchParams.set("campana_publicitaria", params.campana_publicitaria)
  if (params.regla_id) url.searchParams.set("regla_id", params.regla_id)
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
   // flags de carga ligera
  if (params.include_campaign_timeseries === false) url.searchParams.set("include_campaign_timeseries", "false")
  if (params.include_whatsapp_timeseries === false) url.searchParams.set("include_whatsapp_timeseries", "false")
  if (params.include_whatsapp_channels === false) url.searchParams.set("include_whatsapp_channels", "false")
  if (params.lite) url.searchParams.set("lite", "true")
  return requestJson<ProspeccionMetricasResponse>(url.toString(), { signal })
}

export async function downloadProspeccionMetricasXlsx(params: {
  date_from?: string
  date_to?: string
  campana_id?: string
  canal?: "todos" | "correo" | "whatsapp" | "llamada"
  campana_publicitaria?: string
  regla_id?: string
  limit?: number
} = {}) {
  const url = buildClientUrl("/api/prospeccion/metricas/export/xlsx")
  if (params.date_from) url.searchParams.set("date_from", params.date_from)
  if (params.date_to) url.searchParams.set("date_to", params.date_to)
  if (params.campana_id) url.searchParams.set("campana_id", params.campana_id)
  if (params.canal) url.searchParams.set("canal", params.canal)
  if (params.campana_publicitaria) url.searchParams.set("campana_publicitaria", params.campana_publicitaria)
  if (params.regla_id) url.searchParams.set("regla_id", params.regla_id)
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  })
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const payload = (await response.json()) as { error?: string }
      if (payload?.error) {
        message = payload.error
      }
    } catch {
      // ignore invalid json payload
    }
    throw new Error(message)
  }

  const blob = await response.blob()
  const disposition = response.headers.get("content-disposition") || ""
  const match = disposition.match(/filename="?([^"]+)"?/)
  const filename = match?.[1] || `prospeccion_metricas_${Date.now()}.xlsx`
  return { blob, filename }
}

export async function getLandingCtaEvents(params: {
  date_from?: string
  date_to?: string
  event_type?: string
  limit?: number
} = {}) {
  const url = buildClientUrl("/api/crm/web/cta-events")
  if (params.date_from) url.searchParams.set("date_from", params.date_from)
  if (params.date_to) url.searchParams.set("date_to", params.date_to)
  if (params.event_type) url.searchParams.set("event_type", params.event_type)
  if (typeof params.limit === "number") url.searchParams.set("limit", String(params.limit))
  return requestJson<LandingCtaEventsResponse>(url.toString())
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractStringField(payload: unknown, key: string): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined
  }
  const container = payload as Record<string, unknown>
  const value = container[key]
  return typeof value === "string" ? value : undefined
}

function extractValidationErrorMessage(payload: unknown, status: number): string | undefined {
  if (status !== 422 || !payload || typeof payload !== "object") {
    return undefined
  }
  const detail = (payload as Record<string, unknown>)["detail"]
  if (!Array.isArray(detail)) {
    return undefined
  }

  for (const item of detail) {
    if (!item || typeof item !== "object") continue
    const err = item as Record<string, unknown>
    const type = typeof err.type === "string" ? err.type : ""
    const loc = Array.isArray(err.loc) ? err.loc.map((part) => String(part)) : []
    const ctx = err.ctx && typeof err.ctx === "object" ? (err.ctx as Record<string, unknown>) : {}
    const maxLength = Number(ctx.max_length)
    const actualLength = Number(ctx.actual_length)

    if (type === "too_long" && Number.isFinite(maxLength) && Number.isFinite(actualLength)) {
      if (loc.includes("prospecto_ids")) {
        return `Seleccionaste ${actualLength} prospectos y el máximo permitido es ${maxLength}. Divide el proceso en lotes.`
      }
      if (loc.includes("limit")) {
        return `El límite solicitado excede el máximo permitido (${maxLength}).`
      }
      return `La solicitud excede el máximo permitido (${maxLength} elementos).`
    }
  }

  const detailText = extractStringField(payload, "detail")
  if (detailText && /at most\s+\d+/i.test(detailText)) {
    const maxMatch = detailText.match(/at most\s+(\d+)/i)
    const actualMatch = detailText.match(/not\s+(\d+)/i)
    const maxLength = maxMatch ? Number(maxMatch[1]) : NaN
    const actualLength = actualMatch ? Number(actualMatch[1]) : NaN
    if (Number.isFinite(maxLength) && Number.isFinite(actualLength)) {
      return `Seleccionaste ${actualLength} prospectos y el máximo permitido es ${maxLength}. Divide el proceso en lotes.`
    }
    if (Number.isFinite(maxLength)) {
      return `La solicitud excede el máximo permitido (${maxLength} elementos).`
    }
    return "La solicitud excede el máximo permitido. Divide el proceso en lotes."
  }

  return undefined
}

/**
 * Create a manual prospect tagged with fuente Usuario.
 */
export async function crearProspectoManual(payload: ProspectoManualInput) {
  return requestJson<{ ok: boolean; prospecto: ProspectoItem }>("/api/prospeccion/prospectos/manual", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

/**
 * Importa prospectos manuales en lote desde archivos ya normalizados.
 */
export async function importarProspectos(payload: { items: ProspectoManualInput[] }) {
  return requestJson<ProspectoImportSummary>("/api/prospeccion/prospectos/importar", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

/**
 * Patch editable fields for a saved prospect.
 */
export async function actualizarProspecto(prospectoId: string, payload: ProspectoUpdateInput) {
  return requestJson<{ ok: boolean; prospecto: ProspectoItem }>(`/api/prospeccion/prospectos/${prospectoId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

/**
 * Delete a prospect and associated history.
 */
export async function eliminarProspecto(prospectoId: string) {
  return requestJson<{ ok: boolean; prospecto_id: string }>(`/api/prospeccion/prospectos/${prospectoId}`, {
    method: "DELETE",
  })
}

/**
 * Delete multiple prospects.
 */
export async function eliminarProspectos(prospectoIds: string[]) {
  return requestJson<{ ok: boolean; prospecto_ids: string[] }>("/api/prospeccion/prospectos/bulk-delete", {
    method: "POST",
    body: JSON.stringify({ ids: prospectoIds }),
  })
}

/**
 * Delete complete prospect groups by query/busqueda values.
 */
export async function eliminarGruposProspectos(queryValues: string[]) {
  return requestJson<{ ok: boolean; total: number; prospecto_ids: string[]; query_values: string[] }>(
    "/api/prospeccion/prospectos/grupos-delete",
    {
      method: "POST",
      body: JSON.stringify({ query_values: queryValues }),
    }
  )
}
