"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import * as XLSX from "@e965/xlsx"
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconDotsVertical,
  IconCalendar,
  IconHistory,
  IconLoader,
  IconPencil,
  IconPhoneCheck,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconTrash,
  IconMail,
  IconTargetArrow,
  IconUsersGroup,
  IconWorldSearch,
} from "@tabler/icons-react"

import { ProspeccionViewLayout } from "@/components/layouts/prospeccion-view-layout"
import { ProspeccionContactDrawer, type ProspeccionContactResult } from "@/components/prospeccion/prospeccion-contact-drawer"
import { ProspectosImportador } from "@/components/prospeccion/prospectos-importador"
import {
  ProspectosValidationSummary,
  ProspectosFilterSection,
  ProspectosRecentBatches,
  ProspectosSavedViews,
  ProspectosSourceVerification,
  ProspectosCampaignFilters,
  ProspectosContactCounts,
  ProspectosClassificationFilters,
  ProspectosOperationalFilters,
  ProspectosSearchFilters,
  ProspectosResultsHeader,
  type ProspectosValidationSummary as ProspectosValidationSummaryData,
} from "./prospectos-overview"
import { getActiveTimeZone } from "@/lib/timezone"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { canalLabel, contactHistoryDetail, contactStatusLabel, contactStatusVariant } from "@/lib/prospeccion/contact-utils"
import { PROSPECCION_SOURCE_LABELS } from "@/lib/prospeccion/source-labels"
import {
  actualizarProspecto,
  contactarProspectos,
  crearProspectoManual,
  eliminarProspecto,
  eliminarProspectos,
  eliminarGruposProspectos,
  convertirProspectoAContacto,
  type ConvertirProspectoPayload,
  listContactoTemplates,
  getEmailCapacity,
  listCrmCampaigns,
  listProspectos,
  listProspectosQueryMetadata,
  listContactoEnviosPorProspecto,
  listContactoLogs,
  listProspectoContactIndicators,
  listProspectoAudit,
  ejecutarChecklistScraper,
  getProspectosTablePreferences,
  getContactoBatchResumen,
  listProspectosSavedViews,
  type ProspectoItem,
  type ProspectoManualInput,
  type ProspectoAuditEntry,
  type ContactoEnvio,
  type ProspeccionOmitido,
  type ProspectoContactIndicators,
  type ContactoLog,
  type ContactoTemplate,
  type EmailCapacitySnapshot,
  type ProspectosTablePreferences,
  type ProspectosSavedView,
  type ListProspectosParams,
  type ProspectoQueryOption,
  type ProspeccionCanalConfigInput,
  saveProspectosTablePreferences,
  saveProspectosSavedViews,
  verificarProspectos,
  verificarCorreosProspectos,
  verificarSitiosWebProspectos,
  verificarCompletoProspectos,
  listContactoBatches,
  type ContactoBatch,
} from "@/lib/prospeccion/prospectos-client"
import { printProspectos, prospectoExportRow, PROSPECTOS_PDF_COLUMNS } from "./prospectos-print"

type FuenteFilter = "" | "google_places" | "denue" | "usuario"
type LookupFilter = "" | "pendiente" | "verificado" | "sin_numero" | "error"
type EmailLookupFilter = "" | "pendiente" | "sin_email" | "valido" | "invalido" | "dudoso" | "error" | "omitido_por_sitio"
type WebsiteLookupFilter = "" | "pendiente" | "sin_sitio" | "valido" | "invalido" | "dudoso" | "error"
type EmailDomainRelationFilter = "" | "same_as_website" | "different_from_website" | "no_website" | "no_email"
type ConEnvioCanalFilter = "correo" | "whatsapp" | "llamada"
type ConEnvioModoFilter = "" | "si" | "no"
type ConScraperFilter = "" | "si" | "no"
type MinRatingFilter = "" | "3" | "4" | "4.5"
type EstratoGroupFilter = "" | "micro" | "pequena" | "mediana" | "grande"
type EnvioCountChannel = "correo" | "whatsapp" | "voz"
type OrderOption = "creado" | "nombre" | "diverso"
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type ProspectosSortKey =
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
  | "creado"
  | "ultimo_envio"
  | "diverso"
type ProspectTableColumnId = Exclude<ProspectosSortKey, "actividad" | "segmento" | "diverso">
type ProspectosViewMode = "grupos" | "prospectos"
type GroupSortKey = "query" | "estado" | "municipio" | "count" | "created_at"

type Filters = {
  search: string
  fuente: FuenteFilter
  lookupStatus: LookupFilter
  emailLookupStatus: EmailLookupFilter
  websiteLookupStatus: WebsiteLookupFilter
  emailDomainRelation: EmailDomainRelationFilter
  campanaId: string
  conEnvioModo: ConEnvioModoFilter
  conEnvioCanales: ConEnvioCanalFilter[]
  enviosCorreoMin: string
  enviosCorreoMax: string
  enviosWhatsappMin: string
  enviosWhatsappMax: string
  enviosVozMin: string
  enviosVozMax: string
  ultimoEnvioCanal: "" | "correo" | "whatsapp" | "voz"
  ultimoEnvioDesde: string
  ultimoEnvioHasta: string
  conScraper: ConScraperFilter
  segmento: string
  segmentoFilters: string[]
  tipoNegocioFilters: string[]
  geoEstado: string
  geoMunicipio: string
  minRating: MinRatingFilter
  estratoGroup: EstratoGroupFilter
  order: OrderOption
  plantillaId: string
  carrierType: "" | "mobile" | "landline" | "voip"
  contactFilters: ContactPresenceFilter[]
  whatsappOptOut: WhatsAppOptOutFilter
  emailOptOut: WhatsAppOptOutFilter
  queryFilters: string[]
  actividadFilters: string[]
  dateOption: DateRangeOption
  customDateFrom: string
  customDateTo: string
}

type BannerState = {
  type: "success" | "error"
  message: string
}

type VerificationFeedbackState = {
  open: boolean
  status: "loading" | "success" | "error"
  title: string
  message: string
  results?: Array<{
    id: string
    name: string
    phoneStatus?: string | null
    carrierType?: string | null
    emailStatus?: string | null
  }>
}

type ContactDrawerData = {
  batchId?: string | null
  results: ProspeccionContactResult[]
  omitidos?: ProspeccionOmitido[]
}
type LocationOption = { value: string; label: string; total: number }
type EstadoGeografico = LocationOption & { municipios: LocationOption[] }
type CampaignOption = { id: string; nombre: string; canal: "correo" | "whatsapp" | "llamada" | null }
type ConsolidatedQueryOption = ProspectoQueryOption & { values: string[] }
const PLANNER_ALL_TEMPLATES_VALUE = "__all_templates__"
const plannerCanalLabel: Record<"correo" | "whatsapp" | "llamada", string> = {
  correo: "Correo",
  whatsapp: "WhatsApp",
  llamada: "Llamada",
}
const envioCanalLabel: Record<string, string> = {
  correo: "Correo",
  whatsapp: "WhatsApp",
  llamada: "Voz",
}
const envioCountChannelLabel: Record<EnvioCountChannel, string> = {
  correo: "Correo",
  whatsapp: "WhatsApp",
  voz: "Voz",
}
const ENVIO_COUNT_FILTER_FIELDS: Record<
  EnvioCountChannel,
  { min: keyof Filters; max: keyof Filters }
> = {
  correo: {
    min: "enviosCorreoMin",
    max: "enviosCorreoMax",
  },
  whatsapp: {
    min: "enviosWhatsappMin",
    max: "enviosWhatsappMax",
  },
  voz: {
    min: "enviosVozMin",
    max: "enviosVozMax",
  },
}

function normalizeCountInput(value: unknown): string {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value : ""
  const trimmed = raw.trim()
  return /^\d+$/.test(trimmed) ? trimmed : ""
}

function parseCountValue(value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number.parseInt(trimmed, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

function normalizeMinMaxPair(minimum?: number, maximum?: number): { min?: number; max?: number } {
  if (
    typeof minimum === "number" &&
    typeof maximum === "number" &&
    Number.isFinite(minimum) &&
    Number.isFinite(maximum) &&
    minimum > maximum
  ) {
    return { min: maximum, max: minimum }
  }
  return { min: minimum, max: maximum }
}

function composeProspectoDisplayName(values: {
  displayName?: string
  nombreComercial?: string
  nombre?: string
  primerApellido?: string
  segundoApellido?: string
}): string {
  const explicit = values.displayName?.trim()
  if (explicit) return explicit
  const company = values.nombreComercial?.trim()
  if (company) return company
  const person = [values.nombre, values.primerApellido, values.segundoApellido]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
    .join(" ")
  return person
}

function normalizeEnvioCanal(raw?: string | null): ConEnvioCanalFilter | null {
  const value = (raw || "").trim().toLowerCase()
  if (!value) return null
  if (value.includes("whatsapp") || value.includes("whastapp") || value === "wa") return "whatsapp"
  if (
    value.includes("correo") ||
    value.includes("email") ||
    value.includes("mail") ||
    value === "manual"
  ) {
    return "correo"
  }
  if (
    value.includes("llamada") ||
    value.includes("voz") ||
    value.includes("call") ||
    value.includes("phone")
  ) {
    return "llamada"
  }
  return null
}
const initialFilters: Filters = {
  search: "",
  fuente: "",
  lookupStatus: "",
  emailLookupStatus: "",
  websiteLookupStatus: "",
  emailDomainRelation: "",
  campanaId: "",
  plantillaId: "",
  conEnvioModo: "",
  conEnvioCanales: [],
  enviosCorreoMin: "",
  enviosCorreoMax: "",
  enviosWhatsappMin: "",
  enviosWhatsappMax: "",
  enviosVozMin: "",
  enviosVozMax: "",
  ultimoEnvioCanal: "",
  ultimoEnvioDesde: "",
  ultimoEnvioHasta: "",
  conScraper: "",
  segmento: "",
  segmentoFilters: [],
  tipoNegocioFilters: [],
  geoEstado: "",
  geoMunicipio: "",
  minRating: "",
  estratoGroup: "",
  order: "creado",
  carrierType: "",
  contactFilters: [],
  whatsappOptOut: "no",
  emailOptOut: "no",
  queryFilters: [],
  actividadFilters: [],
  dateOption: "",
  customDateFrom: "",
  customDateTo: "",
}

type ProspectoFormState = {
  displayName: string
  nombreComercial: string
  titulo: string
  nombre: string
  primerApellido: string
  segundoApellido: string
  actividad: string
  phone: string
  email: string
  website: string
  address: string
  segmento: string
  notas: string
}

const initialProspectoForm: ProspectoFormState = {
  displayName: "",
  nombreComercial: "",
  titulo: "",
  nombre: "",
  primerApellido: "",
  segundoApellido: "",
  actividad: "",
  phone: "",
  email: "",
  website: "",
  address: "",
  segmento: "",
  notas: "",
}

function arraysEqual(a: string[], b: string[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

type ProspeccionStage = "discover" | "enrich" | "prepare" | "launch" | "evaluate"
type ProspeccionCanal = "correo" | "whatsapp" | "llamada" | "otro"

const STAGE_LABELS: Record<ProspeccionStage, string> = {
  discover: "Discover",
  enrich: "Enrich",
  prepare: "Prepare",
  launch: "Launch",
  evaluate: "Evaluate",
}

const stageOptions: Array<{ value: ProspeccionStage; label: string }> = (Object.entries(
  STAGE_LABELS
) as Array<[ProspeccionStage, string]>).map(([value, label]) => ({
  value,
  label,
}))

const CANAL_LABELS: Record<ProspeccionCanal, string> = {
  correo: "Correo",
  whatsapp: "WhatsApp",
  llamada: "Llamada/voz",
  otro: "Otro",
}

const LOOKUP_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  verificado: "Verificado",
  sin_numero: "Sin número",
  error: "Error",
}

const EMAIL_LOOKUP_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  sin_email: "Sin correo",
  valido: "Válido",
  invalido: "Inválido",
  dudoso: "Dudoso",
  error: "Error",
  omitido_por_sitio: "Omitido por sitio",
}

const WEBSITE_LOOKUP_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  sin_sitio: "Sin sitio",
  valido: "Válido",
  invalido: "Inválido",
  dudoso: "Dudoso",
  error: "Error",
}

const EMAIL_DOMAIN_RELATION_LABELS: Record<Exclude<EmailDomainRelationFilter, "">, string> = {
  same_as_website: "Igual al sitio web",
  different_from_website: "Diferente al sitio web",
  no_website: "Sin sitio web",
  no_email: "Sin correo",
}

const RATING_FILTER_LABELS: Record<MinRatingFilter, string> = {
  "": "Todos",
  "3": "3+",
  "4": "4+",
  "4.5": "4.5+",
}

const ESTRATO_GROUP_LABELS: Record<EstratoGroupFilter, string> = {
  "": "Todos los tamaños",
  micro: "Micro (0-10)",
  pequena: "Pequeña (11-50)",
  mediana: "Mediana (51-250)",
  grande: "Grande (250+)",
}

const LOOKUP_STATUS_CLASSNAMES: Record<string, string> = {
  pendiente: "border-slate-200 bg-slate-50 text-slate-700",
  verificado: "border-emerald-200 bg-emerald-50 text-emerald-700",
  sin_numero: "border-slate-200 bg-slate-50 text-slate-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
}

const EMAIL_LOOKUP_STATUS_CLASSNAMES: Record<string, string> = {
  pendiente: "border-slate-200 bg-slate-50 text-slate-700",
  sin_email: "border-slate-200 bg-slate-50 text-slate-700",
  valido: "border-emerald-200 bg-emerald-50 text-emerald-700",
  dudoso: "border-amber-200 bg-amber-50 text-amber-700",
  invalido: "border-rose-200 bg-rose-50 text-rose-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
  omitido_por_sitio: "border-amber-200 bg-amber-50 text-amber-700",
}

const WEBSITE_LOOKUP_STATUS_CLASSNAMES: Record<string, string> = {
  pendiente: "border-slate-200 bg-slate-50 text-slate-700",
  sin_sitio: "border-slate-200 bg-slate-50 text-slate-700",
  valido: "border-emerald-200 bg-emerald-50 text-emerald-700",
  dudoso: "border-amber-200 bg-amber-50 text-amber-700",
  invalido: "border-rose-200 bg-rose-50 text-rose-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
}

const SCRAPER_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  running: "En proceso",
  pausing: "Pausando",
  canceling: "Cancelando",
  paused: "Pausado",
  canceled: "Cancelado",
  completed: "Completado",
  failed: "Error",
}

type ContactPresenceFilter =
  | "phone_has"
  | "phone_missing"
  | "email_has"
  | "email_missing"
  | "website_has"
  | "website_missing"

type WhatsAppOptOutFilter = "" | "si" | "no"

const CONTACT_FILTER_OPTIONS: Array<{ value: ContactPresenceFilter; label: string }> = [
  { value: "phone_has", label: "Tiene teléfono" },
  { value: "phone_missing", label: "No tiene teléfono" },
  { value: "email_has", label: "Tiene correo electrónico" },
  { value: "email_missing", label: "No tiene correo electrónico" },
  { value: "website_has", label: "Tiene sitio web" },
  { value: "website_missing", label: "No tiene sitio web" },
]

const WHATSAPP_OPTOUT_LABELS: Record<WhatsAppOptOutFilter, string> = {
  "": "Todos los estados",
  si: "Solicitaron no recibir",
  no: "Disponibles para WhatsApp",
}

const EMAIL_OPTOUT_LABELS: Record<WhatsAppOptOutFilter, string> = {
  "": "Todos los estados",
  si: "Solicitaron no recibir",
  no: "Disponibles para correo",
}

const CONTACT_FILTER_LABELS: Record<ContactPresenceFilter, string> = CONTACT_FILTER_OPTIONS.reduce(
  (acc, option) => {
    acc[option.value] = option.label
    return acc
  },
  {} as Record<ContactPresenceFilter, string>
)

const CONTACT_FILTER_ORDER = CONTACT_FILTER_OPTIONS.map((option) => option.value)
const CONTACT_FILTER_OPPOSITES: Partial<Record<ContactPresenceFilter, ContactPresenceFilter>> = {
  phone_has: "phone_missing",
  phone_missing: "phone_has",
  email_has: "email_missing",
  email_missing: "email_has",
  website_has: "website_missing",
  website_missing: "website_has",
}
function normalizeContactFiltersSelection(filters: Iterable<ContactPresenceFilter>): ContactPresenceFilter[] {
  const next = new Set<ContactPresenceFilter>()
  for (const value of filters) {
    const opposite = CONTACT_FILTER_OPPOSITES[value]
    if (opposite) {
      next.delete(opposite)
    }
    next.add(value)
  }
  return CONTACT_FILTER_ORDER.filter((filter) => next.has(filter))
}

const resolvePresenceFlag = (present: boolean, missing: boolean): boolean | undefined => {
  if (present && !missing) return true
  if (!present && missing) return false
  return undefined
}

type DateRangeOption = "" | "today" | "week" | "month" | "last_30" | "custom"

const DATE_RANGE_SELECT_OPTIONS: Array<{ value: Exclude<DateRangeOption, "">; label: string }> = [
  { value: "today", label: "Hoy" },
  { value: "week", label: "Esta semana" },
  { value: "month", label: "Este mes" },
  { value: "last_30", label: "Últimos 30 días" },
  { value: "custom", label: "Personalizado" },
]

const DATE_RANGE_LABELS: Record<Exclude<DateRangeOption, "">, string> = DATE_RANGE_SELECT_OPTIONS.reduce(
  (acc, option) => {
    acc[option.value] = option.label
    return acc
  },
  {} as Record<Exclude<DateRangeOption, "">, string>
)

const DATE_DISPLAY_FORMATTER = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" })
const NUMBER_FORMATTER = new Intl.NumberFormat("es-MX")

const toLocalIsoDate = (value: Date) => {
  const tzMs = value.getTimezoneOffset() * 60 * 1000
  return new Date(value.getTime() - tzMs).toISOString().slice(0, 10)
}

const getDateRangeFromFilters = (
  option: DateRangeOption,
  customFrom: string,
  customTo: string
): { from?: string; to?: string } => {
  if (!option) {
    return {}
  }
  const today = new Date()
  const toValue = toLocalIsoDate(today)
  switch (option) {
    case "today": {
      return { from: toValue, to: toValue }
    }
    case "week": {
      const start = new Date(today)
      const day = start.getDay()
      const diff = (day + 6) % 7
      start.setDate(start.getDate() - diff)
      return { from: toLocalIsoDate(start), to: toValue }
    }
    case "month": {
      const start = new Date(today)
      start.setDate(1)
      return { from: toLocalIsoDate(start), to: toValue }
    }
    case "last_30": {
      const start = new Date(today)
      start.setDate(start.getDate() - 29)
      return { from: toLocalIsoDate(start), to: toValue }
    }
    case "custom": {
      const from = customFrom?.trim()
      const to = customTo?.trim()
      if (from && to && from > to) {
        return { from: to, to: from }
      }
      return { from: from || undefined, to: to || undefined }
    }
    default:
      return {}
  }
}

const formatDateForLabel = (value: string) => {
  try {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) {
      return value
    }
    return DATE_DISPLAY_FORMATTER.format(parsed)
  } catch {
    return value
  }
}

const getDateFilterChipLabel = (
  option: DateRangeOption,
  customFrom: string,
  customTo: string
): string | null => {
  if (!option) {
    return null
  }
  if (option !== "custom") {
    return DATE_RANGE_LABELS[option]
  }
  const from = customFrom?.trim()
  const to = customTo?.trim()
  const fromLabel = from ? formatDateForLabel(from) : null
  const toLabel = to ? formatDateForLabel(to) : null
  if (fromLabel && toLabel) {
    return `Del ${fromLabel} al ${toLabel}`
  }
  if (fromLabel) {
    return `Desde ${fromLabel}`
  }
  if (toLabel) {
    return `Hasta ${toLabel}`
  }
  return DATE_RANGE_LABELS.custom
}

const FUENTE_LABELS: Record<string, string> = {
  google_places: "Google Places",
  denue: PROSPECCION_SOURCE_LABELS.denue,
  usuario: "Usuario",
}

const PROSPECTOS_TABLE_PREFS_KEY = "prospeccion_prospectos_table_prefs_v1"
const PROSPECTOS_DEFAULT_LIMIT = 100
const PROSPECTOS_METADATA_DEBOUNCE_MS = 350
const PROSPECTOS_STREAM_REFRESH_DEBOUNCE_MS = 500
const DEFAULT_TABLE_COLUMN_ORDER: ProspectTableColumnId[] = [
  "prospecto",
  "correo",
  "sitio_web",
  "fuente",
  "tamano_rating",
  "campana",
  "con_envio",
  "ultimo_envio",
  "creado",
]

const TABLE_COLUMN_META: Record<
  ProspectTableColumnId,
  {
    label: string
    widthClass: string
  }
> = {
  prospecto: { label: "Prospecto", widthClass: "w-[260px]" },
  correo: { label: "Contacto", widthClass: "w-[280px]" },
  sitio_web: { label: "Resultados", widthClass: "w-[280px]" },
  sitio_verificado: { label: "Sitio verificado", widthClass: "w-[140px]" },
  telefono: { label: "Teléfono", widthClass: "w-[140px]" },
  tipo_linea: { label: "Tipo de línea", widthClass: "w-[120px]" },
  telefono_verificado: { label: "Teléfono verificado", widthClass: "w-[130px]" },
  fuente: { label: "Fuente", widthClass: "w-[160px]" },
  tamano_rating: { label: "Tamaño/Rating", widthClass: "w-[130px]" },
  campana: { label: "Campaña", widthClass: "w-[140px]" },
  con_envio: { label: "Con envío", widthClass: "min-w-[220px]" },
  ultimo_envio: { label: "Último envío", widthClass: "w-[180px]" },
  creado: { label: "Creado", widthClass: "w-[120px]" },
}

type ProspectosTablePrefsState = {
  order: ProspectTableColumnId[]
  visibility: Record<ProspectTableColumnId, boolean>
}

type ProspectosSavedViewState = {
  filters: Filters
  tableSort: { key: ProspectosSortKey; direction: "asc" | "desc" }
  columns: ProspectosTablePrefsState
}

function normalizeProspectosTablePrefs(raw: unknown): ProspectosTablePrefsState | null {
  if (!raw || typeof raw !== "object") return null
  const payload = raw as ProspectosTablePreferences
  const parsedOrder = Array.isArray(payload.order)
    ? payload.order.filter((id): id is ProspectTableColumnId => id in TABLE_COLUMN_META && id !== "telefono")
    : []
  const order = parsedOrder.length
    ? [...parsedOrder, ...DEFAULT_TABLE_COLUMN_ORDER.filter((id) => !parsedOrder.includes(id))]
    : DEFAULT_TABLE_COLUMN_ORDER

  const visibility: Record<ProspectTableColumnId, boolean> = {
    prospecto: true,
    correo: true,
    sitio_web: true,
    sitio_verificado: false,
    telefono: false,
    tipo_linea: false,
    telefono_verificado: false,
    fuente: true,
    tamano_rating: true,
    campana: true,
    con_envio: true,
  ultimo_envio: true,
    creado: true,
  }
  if (payload.visibility && typeof payload.visibility === "object") {
    for (const columnId of Object.keys(TABLE_COLUMN_META) as ProspectTableColumnId[]) {
      const value = payload.visibility[columnId]
      if (typeof value === "boolean") {
        visibility[columnId] = value
      }
    }
  }
  visibility.telefono = false
  return { order, visibility }
}

function normalizeSavedViewState(raw: unknown): ProspectosSavedViewState | null {
  if (!raw || typeof raw !== "object") return null
  const state = raw as Record<string, unknown>
  const rawFilters = state["filters"]
  const rawTableSort = state["tableSort"]
  const rawColumns = state["columns"]
  if (!rawFilters || typeof rawFilters !== "object") return null
  if (!rawTableSort || typeof rawTableSort !== "object") return null
  const filtersObj = rawFilters as Record<string, unknown>
  const tableSortObj = rawTableSort as Record<string, unknown>
  const columnsState = normalizeProspectosTablePrefs(rawColumns)
  if (!columnsState) return null

  const nextFilters: Filters = {
    search: typeof filtersObj["search"] === "string" ? filtersObj["search"] : "",
    fuente:
      filtersObj["fuente"] === "google_places" || filtersObj["fuente"] === "denue" || filtersObj["fuente"] === "usuario"
        ? filtersObj["fuente"]
        : "",
    lookupStatus:
      filtersObj["lookupStatus"] === "pendiente" ||
      filtersObj["lookupStatus"] === "verificado" ||
      filtersObj["lookupStatus"] === "sin_numero" ||
      filtersObj["lookupStatus"] === "error"
        ? filtersObj["lookupStatus"]
        : "",
    emailLookupStatus:
      filtersObj["emailLookupStatus"] === "pendiente" ||
      filtersObj["emailLookupStatus"] === "sin_email" ||
      filtersObj["emailLookupStatus"] === "valido" ||
      filtersObj["emailLookupStatus"] === "invalido" ||
      filtersObj["emailLookupStatus"] === "dudoso" ||
      filtersObj["emailLookupStatus"] === "error" ||
      filtersObj["emailLookupStatus"] === "omitido_por_sitio"
        ? filtersObj["emailLookupStatus"]
        : "",
    websiteLookupStatus:
      filtersObj["websiteLookupStatus"] === "pendiente" ||
      filtersObj["websiteLookupStatus"] === "sin_sitio" ||
      filtersObj["websiteLookupStatus"] === "valido" ||
      filtersObj["websiteLookupStatus"] === "invalido" ||
      filtersObj["websiteLookupStatus"] === "dudoso" ||
      filtersObj["websiteLookupStatus"] === "error"
        ? filtersObj["websiteLookupStatus"]
        : "",
    emailDomainRelation:
      filtersObj["emailDomainRelation"] === "same_as_website" ||
      filtersObj["emailDomainRelation"] === "different_from_website" ||
      filtersObj["emailDomainRelation"] === "no_website" ||
      filtersObj["emailDomainRelation"] === "no_email"
        ? filtersObj["emailDomainRelation"]
        : "",
    campanaId: typeof filtersObj["campanaId"] === "string" ? filtersObj["campanaId"] : "",
    plantillaId: typeof filtersObj["plantillaId"] === "string" ? filtersObj["plantillaId"] : "",
    conEnvioModo:
      filtersObj["conEnvioModo"] === "si" || filtersObj["conEnvioModo"] === "no"
        ? filtersObj["conEnvioModo"]
        : "",
    conEnvioCanales: Array.isArray(filtersObj["conEnvioCanales"])
      ? (filtersObj["conEnvioCanales"] as unknown[]).filter(
          (value): value is ConEnvioCanalFilter =>
            value === "correo" || value === "whatsapp" || value === "llamada"
        )
      : filtersObj["conEnvio"] === "si"
        ? ["correo", "whatsapp", "llamada"]
        : [],
    enviosCorreoMin: normalizeCountInput(filtersObj["enviosCorreoMin"]),
    enviosCorreoMax: normalizeCountInput(filtersObj["enviosCorreoMax"]),
    enviosWhatsappMin: normalizeCountInput(filtersObj["enviosWhatsappMin"]),
    enviosWhatsappMax: normalizeCountInput(filtersObj["enviosWhatsappMax"]),
    enviosVozMin: normalizeCountInput(filtersObj["enviosVozMin"]),
    enviosVozMax: normalizeCountInput(filtersObj["enviosVozMax"]),
    ultimoEnvioCanal: filtersObj["ultimoEnvioCanal"] === "correo" || filtersObj["ultimoEnvioCanal"] === "whatsapp" || filtersObj["ultimoEnvioCanal"] === "voz" ? filtersObj["ultimoEnvioCanal"] : "",
    ultimoEnvioDesde: typeof filtersObj["ultimoEnvioDesde"] === "string" ? filtersObj["ultimoEnvioDesde"] : "",
    ultimoEnvioHasta: typeof filtersObj["ultimoEnvioHasta"] === "string" ? filtersObj["ultimoEnvioHasta"] : "",
    conScraper:
      filtersObj["conScraper"] === "si" || filtersObj["conScraper"] === "no"
        ? filtersObj["conScraper"]
        : "",
    segmento: typeof filtersObj["segmento"] === "string" ? filtersObj["segmento"] : "",
    segmentoFilters: Array.isArray(filtersObj["segmentoFilters"])
      ? (filtersObj["segmentoFilters"] as unknown[]).filter((value): value is string => typeof value === "string")
      : typeof filtersObj["segmento"] === "string" && filtersObj["segmento"]
        ? [filtersObj["segmento"]]
        : [],
    tipoNegocioFilters: Array.isArray(filtersObj["tipoNegocioFilters"])
      ? (filtersObj["tipoNegocioFilters"] as unknown[]).filter((value): value is string => typeof value === "string")
      : [],
    geoEstado: typeof filtersObj["geoEstado"] === "string" ? filtersObj["geoEstado"] : "",
    geoMunicipio: typeof filtersObj["geoMunicipio"] === "string" ? filtersObj["geoMunicipio"] : "",
    minRating:
      filtersObj["minRating"] === "3" || filtersObj["minRating"] === "4" || filtersObj["minRating"] === "4.5"
        ? filtersObj["minRating"]
        : "",
    estratoGroup:
      filtersObj["estratoGroup"] === "micro" ||
      filtersObj["estratoGroup"] === "pequena" ||
      filtersObj["estratoGroup"] === "mediana" ||
      filtersObj["estratoGroup"] === "grande"
        ? filtersObj["estratoGroup"]
        : "",
    order:
      filtersObj["order"] === "nombre" || filtersObj["order"] === "diverso"
        ? filtersObj["order"]
        : "creado",
    carrierType:
      filtersObj["carrierType"] === "mobile" || filtersObj["carrierType"] === "landline" || filtersObj["carrierType"] === "voip"
        ? filtersObj["carrierType"]
        : "",
    contactFilters: Array.isArray(filtersObj["contactFilters"])
      ? normalizeContactFiltersSelection(
          (filtersObj["contactFilters"] as unknown[]).filter(
            (value): value is ContactPresenceFilter =>
              value === "phone_has" ||
              value === "phone_missing" ||
              value === "email_has" ||
              value === "email_missing" ||
              value === "website_has" ||
              value === "website_missing"
          )
        )
      : [],
    whatsappOptOut:
      filtersObj["whatsappOptOut"] === "si" || filtersObj["whatsappOptOut"] === "no"
        ? filtersObj["whatsappOptOut"]
        : "no",
    emailOptOut:
      filtersObj["emailOptOut"] === "si" || filtersObj["emailOptOut"] === "no"
        ? filtersObj["emailOptOut"]
        : "no",
    queryFilters: Array.isArray(filtersObj["queryFilters"])
      ? (filtersObj["queryFilters"] as unknown[]).filter((value): value is string => typeof value === "string")
      : [],
    actividadFilters: Array.isArray(filtersObj["actividadFilters"])
      ? (filtersObj["actividadFilters"] as unknown[]).filter((value): value is string => typeof value === "string")
      : [],
    dateOption:
      filtersObj["dateOption"] === "today" ||
      filtersObj["dateOption"] === "week" ||
      filtersObj["dateOption"] === "month" ||
      filtersObj["dateOption"] === "last_30" ||
      filtersObj["dateOption"] === "custom"
        ? filtersObj["dateOption"]
        : "",
    customDateFrom: typeof filtersObj["customDateFrom"] === "string" ? filtersObj["customDateFrom"] : "",
    customDateTo: typeof filtersObj["customDateTo"] === "string" ? filtersObj["customDateTo"] : "",
  }
  const key = tableSortObj["key"]
  const direction = tableSortObj["direction"]
  const sortKey: ProspectosSortKey =
    key === "prospecto" ||
    key === "correo" ||
    key === "sitio_web" ||
    key === "sitio_verificado" ||
    key === "telefono" ||
    key === "tipo_linea" ||
    key === "telefono_verificado" ||
    key === "fuente" ||
    key === "actividad" ||
    key === "segmento" ||
    key === "tamano_rating" ||
    key === "campana" ||
    key === "con_envio" ||
    key === "creado" ||
    key === "diverso"
      ? key
      : "creado"
  const sortDirection: "asc" | "desc" = direction === "asc" ? "asc" : "desc"
  return {
    filters: nextFilters,
    tableSort: { key: sortKey, direction: sortDirection },
    columns: columnsState,
  }
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: getActiveTimeZone(),
})

export default function ProspectosClientPage() {
  return (
    <ProspeccionViewLayout title="Prospección · Prospectos">
      <ProspectosView />
    </ProspeccionViewLayout>
  )
}

function ProspectosView() {
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [tableSort, setTableSort] = useState<{ key: ProspectosSortKey; direction: "asc" | "desc" }>({
    key: "creado",
    direction: "desc",
  })
  const [columnOrder, setColumnOrder] = useState<ProspectTableColumnId[]>(DEFAULT_TABLE_COLUMN_ORDER)
  const [columnVisibility, setColumnVisibility] = useState<Record<ProspectTableColumnId, boolean>>({
    prospecto: true,
    correo: true,
    sitio_web: true,
    sitio_verificado: true,
    telefono: true,
    tipo_linea: true,
    telefono_verificado: true,
    fuente: true,
    tamano_rating: true,
    campana: true,
    con_envio: true,
    ultimo_envio: true,
    creado: true,
  })
  const [tablePrefsHydrated, setTablePrefsHydrated] = useState(false)
  const [savedViews, setSavedViews] = useState<ProspectosSavedView[]>([])
  const [savedViewId, setSavedViewId] = useState("")
  const [savedViewName, setSavedViewName] = useState("")
  const [savedViewsLoading, setSavedViewsLoading] = useState(false)
  const [savedViewsSaving, setSavedViewsSaving] = useState(false)
  const [searchInput, setSearchInput] = useState(initialFilters.search)
  const [prospectosViewMode, setProspectosViewMode] = useState<ProspectosViewMode>("prospectos")
  const [openedQueryScope, setOpenedQueryScope] = useState<string | null>(null)
  const [groupSort, setGroupSort] = useState<{ key: GroupSortKey; direction: "asc" | "desc" }>({
    key: "created_at",
    direction: "desc",
  })
  const [items, setItems] = useState<ProspectoItem[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [limit, setLimit] = useState<number>(PROSPECTOS_DEFAULT_LIMIT)
  const [limitInput, setLimitInput] = useState(String(PROSPECTOS_DEFAULT_LIMIT))
  const [offset, setOffset] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadedFilters, setLoadedFilters] = useState<Filters | null>(null)
  const [exportAction, setExportAction] = useState<"pdf" | "xlsx" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [banner, setBanner] = useState<BannerState | null>(null)
  const [action, setAction] = useState<"lookup" | "email_lookup" | "website_lookup" | "full_lookup" | "contact" | null>(null)
  const [formDialogOpen, setFormDialogOpen] = useState(false)
  const [formMode, setFormMode] = useState<"create" | "edit">("create")
  const [formValues, setFormValues] = useState<ProspectoFormState>(initialProspectoForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingDisplayNameBase, setEditingDisplayNameBase] = useState("")
  const [metadataBase, setMetadataBase] = useState<Record<string, unknown>>({})
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ProspectoItem | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false)
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null)
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)
  const [selectedGroups, setSelectedGroups] = useState<Set<string>>(new Set())
  const [groupDeleteDialogOpen, setGroupDeleteDialogOpen] = useState(false)
  const [groupDeleteError, setGroupDeleteError] = useState<string | null>(null)
  const [groupDeleteLoading, setGroupDeleteLoading] = useState(false)
  const [contactDrawerOpen, setContactDrawerOpen] = useState(false)
  const [contactDrawerData, setContactDrawerData] = useState<ContactDrawerData | null>(null)
  const [contactIndicators, setContactIndicators] = useState<Record<string, ProspectoContactIndicators>>({})
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false)
  const [historyProspect, setHistoryProspect] = useState<ProspectoItem | null>(null)
  const [historyEntries, setHistoryEntries] = useState<ContactoEnvio[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [timelineEntries, setTimelineEntries] = useState<ContactoLog[]>([])
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [timelineError, setTimelineError] = useState<string | null>(null)
  const [auditEntries, setAuditEntries] = useState<ProspectoAuditEntry[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditError, setAuditError] = useState<string | null>(null)
  const [historyTab, setHistoryTab] = useState<"timeline" | "envios" | "audit">("timeline")
  const [checklistAction, setChecklistAction] = useState<"lookup" | "scraper" | null>(null)
  const [recentBatches, setRecentBatches] = useState<ContactoBatch[]>([])
  const [recentBatchLoading, setRecentBatchLoading] = useState(false)
  const [recentBatchError, setRecentBatchError] = useState<string | null>(null)
  const [queryOptions, setQueryOptions] = useState<ProspectoQueryOption[]>([])
  const [activityOptions, setActivityOptions] = useState<string[]>([])
  const [segmentoOptions, setSegmentoOptions] = useState<string[]>([])
  const [tipoNegocioOptions, setTipoNegocioOptions] = useState<string[]>([])
  const [queryOptionsLoading, setQueryOptionsLoading] = useState(false)
  const [queryFilterSearch, setQueryFilterSearch] = useState("")
  const [activityFilterSearch, setActivityFilterSearch] = useState("")
  const [segmentoFilterSearch, setSegmentoFilterSearch] = useState("")
  const [tipoNegocioFilterSearch, setTipoNegocioFilterSearch] = useState("")
  const [activityOptionsLoading, setActivityOptionsLoading] = useState(false)
  const [validationSummary, setValidationSummary] = useState<ProspectosValidationSummaryData | null>(null)
  const [validationSummaryLoading, setValidationSummaryLoading] = useState(false)
  const [distribucion, setDistribucion] = useState<EstadoGeografico[]>([])
  const [distribucionAbierta, setDistribucionAbierta] = useState(false)
  const [geoError, setGeoError] = useState(false)
  const geoEstadoOptions = useMemo(() => distribucion.filter((estado) => estado.value), [distribucion])
  const geoMunicipioOptions = useMemo(
    () => distribucion.find((estado) => estado.value === filters.geoEstado)?.municipios.filter((municipio) => municipio.value) ?? [],
    [distribucion, filters.geoEstado]
  )
  const [geoLoading, setGeoLoading] = useState(false)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [plannerCampaignId, setPlannerCampaignId] = useState("")
  const [plannerScheduleDate, setPlannerScheduleDate] = useState("")
  const [plannerScheduleTime, setPlannerScheduleTime] = useState("10:00")
  const [plannerSeparationSeconds, setPlannerSeparationSeconds] = useState("5")
  const [plannerBatchSize, setPlannerBatchSize] = useState("")
  const [plannerBatchIntervalMinutes, setPlannerBatchIntervalMinutes] = useState("")
  const [campaignFilterOptions, setCampaignFilterOptions] = useState<CampaignOption[]>([])
  const [campaignFilterLoading, setCampaignFilterLoading] = useState(false)
  const [templateFilterOptions, setTemplateFilterOptions] = useState<ContactoTemplate[]>([])
  const [templateFilterLoading, setTemplateFilterLoading] = useState(false)
  const [plannerCampaignOptions, setPlannerCampaignOptions] = useState<CampaignOption[]>([])
  const [plannerCampaignsLoading, setPlannerCampaignsLoading] = useState(false)
  const [plannerScheduleMode, setPlannerScheduleMode] = useState<"ahora" | "programado">("ahora")
  const [plannerTemplates, setPlannerTemplates] = useState<ContactoTemplate[]>([])
  const [plannerTemplatesLoading, setPlannerTemplatesLoading] = useState(false)
  const [plannerTemplateSelection, setPlannerTemplateSelection] = useState<{
    correo: string[]
    whatsapp: string[]
    llamada: string[]
  }>({ correo: [], whatsapp: [], llamada: [] })
  const [plannerExecuting, setPlannerExecuting] = useState(false)
  const plannerIdempotencyKeyRef = useRef<string | null>(null)
  const [plannerError, setPlannerError] = useState<string | null>(null)
  const [plannerEmailCapacity, setPlannerEmailCapacity] = useState<EmailCapacitySnapshot | null>(null)
  const [plannerEmailCapacityLoading, setPlannerEmailCapacityLoading] = useState(false)
  const [convertDialogOpen, setConvertDialogOpen] = useState(false)
  const [convertProspect, setConvertProspect] = useState<ProspectoItem | null>(null)
  const [convertForm, setConvertForm] = useState<{
    nombre: string
    correo: string
    telefono: string
    telefonoTipoLinea: string
    telefonoExtension: string
    company: string
    notas: string
    stage: ProspeccionStage
    canal: ProspeccionCanal
  }>({
    nombre: "",
    correo: "",
    telefono: "",
    telefonoTipoLinea: "",
    telefonoExtension: "",
    company: "",
    notas: "",
    stage: "evaluate",
    canal: "correo",
  })
  const [convertError, setConvertError] = useState<string | null>(null)
  const [convertSubmitting, setConvertSubmitting] = useState(false)
  const [limitErrorDialog, setLimitErrorDialog] = useState<{ open: boolean; message: string }>({
    open: false,
    message: "",
  })
  const [verificationDialog, setVerificationDialog] = useState<VerificationFeedbackState>({
    open: false,
    status: "loading",
    title: "",
    message: "",
  })
  const queryFiltersInitialEffect = useRef(true)
  const lastQueryScopeRef = useRef("")
  const lastActivitiesScopeRef = useRef("")
  const prospectosRequestSeqRef = useRef(0)
  const prospectosAbortControllerRef = useRef<AbortController | null>(null)
  const queryMetadataRequestSeqRef = useRef(0)
  const queryMetadataAbortControllerRef = useRef<AbortController | null>(null)
  const activityMetadataRequestSeqRef = useRef(0)
  const activityMetadataAbortControllerRef = useRef<AbortController | null>(null)
  const baseActivityOptionsRef = useRef<string[]>([])
  const plannerDateInputRef = useRef<HTMLInputElement | null>(null)
  const tablePrefsSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tablePrefsLastSavedRef = useRef<string>("")
  const prospectosStreamRef = useRef<EventSource | null>(null)
  const prospectosStreamRefreshTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prospectosStreamRefreshInFlightRef = useRef(false)
  const validationSummaryRequestRef = useRef<Promise<void> | null>(null)
  const [mounted, setMounted] = useState(false)


  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMounted(true)
    }, 0)
    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [])

  const currentIds = useMemo(() => items.map((item) => item.id).filter(Boolean) as string[], [items])
  const geoEstadoLabelMap = useMemo(
    () => new Map(geoEstadoOptions.map((option) => [option.value, option.label])),
    [geoEstadoOptions]
  )
  const geoMunicipioLabelMap = useMemo(
    () => new Map(geoMunicipioOptions.map((option) => [option.value, option.label])),
    [geoMunicipioOptions]
  )
  const selectionReady = !loading && !error && loadedFilters === filters
  const selectedIds = useMemo(() => Array.from(selected.values()), [selected])
  const selectedCount = selectedIds.length
  const selectedGroupValues = useMemo(() => Array.from(selectedGroups.values()), [selectedGroups])
  const selectedGroupCount = selectedGroupValues.length
  const selectedPlannerCampaign = useMemo(
    () => plannerCampaignOptions.find((item) => item.id === plannerCampaignId) ?? null,
    [plannerCampaignId, plannerCampaignOptions]
  )
  const selectedPlannerCanal = selectedPlannerCampaign?.canal ?? null
  const selectedPlannerTemplatesByCanal = useMemo(
    () => (selectedPlannerCanal ? plannerTemplates.filter((tpl) => tpl.canal === selectedPlannerCanal) : []),
    [plannerTemplates, selectedPlannerCanal]
  )
  const selectedPlannerTemplateIds = useMemo(
    () => (selectedPlannerCanal ? plannerTemplateSelection[selectedPlannerCanal] ?? [] : []),
    [plannerTemplateSelection, selectedPlannerCanal]
  )
  const selectedPlannerTemplateAll = selectedPlannerTemplateIds.includes(PLANNER_ALL_TEMPLATES_VALUE)
  const plannerEmailRemaining = plannerEmailCapacity?.remaining ?? null
  const plannerEmailCapacityBlocked =
    selectedPlannerCanal === "correo" &&
    plannerEmailCapacity?.configured === true &&
    plannerEmailCapacity?.available === true &&
    plannerEmailRemaining !== null &&
    plannerEmailRemaining <= 0
  const orderSelectedByOptions = (selection: Set<string>, options: string[]) => {
    const ordered: string[] = []
    const seen = new Set<string>()
    options.forEach((option) => {
      if (selection.has(option)) {
        ordered.push(option)
        seen.add(option)
      }
    })
    for (const value of selection) {
      if (!seen.has(value)) {
        ordered.push(value)
      }
    }
    return ordered
  }
  const consolidatedQueryOptions = useMemo<ConsolidatedQueryOption[]>(() => {
    const byLabel = new Map<string, ConsolidatedQueryOption>()
    for (const option of queryOptions) {
      const value = (option.value || "").trim()
      if (!value) continue
      const label = (option.label || value).trim() || value
      const key = label.toLocaleLowerCase("es-MX")
      const current = byLabel.get(key)
      if (!current) {
        byLabel.set(key, {
          value,
          values: [value],
          label,
          count: typeof option.count === "number" ? option.count : undefined,
          created_at: option.created_at ?? null,
          estado: option.estado ?? null,
          municipio: option.municipio ?? null,
        })
        continue
      }
      if (!current.values.includes(value)) {
        current.values.push(value)
      }
      if (typeof option.count === "number") {
        current.count = (current.count ?? 0) + option.count
      }
      if (option.created_at) {
        if (!current.created_at || option.created_at > current.created_at) {
          current.created_at = option.created_at
        }
      }
      const nextEstado = option.estado ?? null
      if (nextEstado && current.estado && nextEstado !== current.estado) {
        current.estado = "Múltiples"
      } else if (nextEstado && !current.estado) {
        current.estado = nextEstado
      }
      const nextMunicipio = option.municipio ?? null
      if (nextMunicipio && current.municipio && nextMunicipio !== current.municipio) {
        current.municipio = "Múltiples"
      } else if (nextMunicipio && !current.municipio) {
        current.municipio = nextMunicipio
      }
    }
    return Array.from(byLabel.values())
  }, [queryOptions])
  const metadataCountsAreScoped = useMemo(
    () =>
      !filters.search.trim() &&
      !filters.lookupStatus &&
      !filters.emailLookupStatus &&
      !filters.websiteLookupStatus &&
      !filters.emailDomainRelation &&
      !filters.campanaId &&
      !filters.plantillaId &&
      !filters.conEnvioModo &&
      filters.conEnvioCanales.length === 0 &&
      !filters.enviosCorreoMin &&
      !filters.enviosCorreoMax &&
      !filters.enviosWhatsappMin &&
      !filters.enviosWhatsappMax &&
      !filters.enviosVozMin &&
      !filters.enviosVozMax &&
      !filters.conScraper &&
      !filters.segmento &&
      !filters.geoEstado &&
      !filters.geoMunicipio &&
      !filters.minRating &&
      !filters.estratoGroup &&
      !filters.carrierType &&
      filters.contactFilters.length === 0 &&
      filters.whatsappOptOut === "" &&
      filters.emailOptOut === "" &&
      filters.actividadFilters.length === 0 &&
      filters.queryFilters.length === 0 &&
      filters.tipoNegocioFilters.length === 0,
    [filters]
  )
  const scopedConsolidatedQueryOptions = useMemo(
    () =>
      metadataCountsAreScoped
        ? consolidatedQueryOptions
        : consolidatedQueryOptions.map((option) => ({ ...option, count: undefined })),
    [consolidatedQueryOptions, metadataCountsAreScoped]
  )
  const filteredQueryOptions = useMemo(() => {
    const needle = queryFilterSearch.trim().toLocaleLowerCase("es-MX")
    if (!needle) return scopedConsolidatedQueryOptions
    return scopedConsolidatedQueryOptions.filter((option) =>
      `${option.label} ${option.value}`.toLocaleLowerCase("es-MX").includes(needle)
    )
  }, [queryFilterSearch, scopedConsolidatedQueryOptions])
  const filteredActivityOptions = useMemo(() => {
    const needle = activityFilterSearch.trim().toLocaleLowerCase("es-MX")
    if (!needle) return activityOptions
    return activityOptions.filter((option) => option.toLocaleLowerCase("es-MX").includes(needle))
  }, [activityFilterSearch, activityOptions])
  const filteredSegmentoOptions = useMemo(() => {
    const needle = segmentoFilterSearch.trim().toLocaleLowerCase("es-MX")
    if (!needle) return segmentoOptions
    return segmentoOptions.filter((option) => option.toLocaleLowerCase("es-MX").includes(needle))
  }, [segmentoFilterSearch, segmentoOptions])
  const filteredTipoNegocioOptions = useMemo(() => {
    const needle = tipoNegocioFilterSearch.trim().toLocaleLowerCase("es-MX")
    if (!needle) return tipoNegocioOptions
    return tipoNegocioOptions.filter((option) => option.toLocaleLowerCase("es-MX").includes(needle))
  }, [tipoNegocioFilterSearch, tipoNegocioOptions])
  const queryLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const option of scopedConsolidatedQueryOptions) {
      for (const value of option.values) {
        map.set(value, option.label)
      }
    }
    return map
  }, [scopedConsolidatedQueryOptions])
  const effectiveMetadataQueries = useMemo(() => {
    if (openedQueryScope) return filters.queryFilters.length ? filters.queryFilters : [openedQueryScope]
    return filters.queryFilters.length ? filters.queryFilters : undefined
  }, [filters.queryFilters, openedQueryScope])
  const groupedQueryOptions = useMemo<ConsolidatedQueryOption[]>(() => {
    const rows = [...scopedConsolidatedQueryOptions]
    rows.sort((a, b) => {
      let base = 0
      if (groupSort.key === "query") {
        base = (a.label || "").localeCompare(b.label || "", "es", { sensitivity: "base" })
      } else if (groupSort.key === "estado") {
        base = (a.estado || "").localeCompare(b.estado || "", "es", { sensitivity: "base" })
      } else if (groupSort.key === "municipio") {
        base = (a.municipio || "").localeCompare(b.municipio || "", "es", { sensitivity: "base" })
      } else if (groupSort.key === "count") {
        base = (a.count ?? 0) - (b.count ?? 0)
      } else {
        const aTs = a.created_at ? new Date(a.created_at).getTime() : 0
        const bTs = b.created_at ? new Date(b.created_at).getTime() : 0
        base = aTs - bTs
      }
      if (base === 0) {
        base = (a.label || "").localeCompare(b.label || "", "es", { sensitivity: "base" })
      }
      return groupSort.direction === "asc" ? base : -base
    })
    return rows
  }, [groupSort.direction, groupSort.key, scopedConsolidatedQueryOptions])
  const selectedGroupQueryValues = useMemo(() => {
    if (!selectedGroupValues.length) {
      return [] as string[]
    }
    const selected = new Set(selectedGroupValues)
    const expanded: string[] = []
    const seen = new Set<string>()
    for (const group of groupedQueryOptions) {
      if (!selected.has(group.value)) continue
      for (const value of group.values) {
        if (!value || seen.has(value)) continue
        seen.add(value)
        expanded.push(value)
      }
    }
    for (const value of selectedGroupValues) {
      if (!value || seen.has(value)) continue
      seen.add(value)
      expanded.push(value)
    }
    return expanded
  }, [groupedQueryOptions, selectedGroupValues])
  const campaignLabelMap = useMemo(
    () => new Map(campaignFilterOptions.map((option) => [option.id, option.nombre])),
    [campaignFilterOptions]
  )
  const toggleTableSort = useCallback((key: ProspectosSortKey) => {
    setTableSort((current) => {
      if (current.key === key) {
        return { key, direction: current.direction === "asc" ? "desc" : "asc" }
      }
      return { key, direction: "asc" }
    })
  }, [])
  const toggleGroupSort = useCallback((key: GroupSortKey) => {
    setGroupSort((current) => {
      if (current.key === key) {
        return { key, direction: current.direction === "asc" ? "desc" : "asc" }
      }
      return { key, direction: key === "created_at" ? "desc" : "asc" }
    })
  }, [])
  const sortedItems = useMemo(() => {
    const rows = [...items]
    if (tableSort.key === "diverso") return rows
    rows.sort((a, b) => {
      const aName = (a.display_name || "").trim()
      const bName = (b.display_name || "").trim()
      const aEmail = (a.email || "").trim().toLowerCase()
      const bEmail = (b.email || "").trim().toLowerCase()
      const aWebsite = (a.website || "").trim().toLowerCase()
      const bWebsite = (b.website || "").trim().toLowerCase()
      const aWebsiteLookup = (a.website_lookup_status || "").trim().toLowerCase()
      const bWebsiteLookup = (b.website_lookup_status || "").trim().toLowerCase()
      const aPhone = (a.phone_e164 || a.phone || "").trim()
      const bPhone = (b.phone_e164 || b.phone || "").trim()
      const aCarrier = carrierLabel(a.carrier_type).toLowerCase()
      const bCarrier = carrierLabel(b.carrier_type).toLowerCase()
      const aLookup = (a.lookup_status || "").toLowerCase()
      const bLookup = (b.lookup_status || "").toLowerCase()
      const aFuente = FUENTE_LABELS[a.fuente] ?? a.fuente
      const bFuente = FUENTE_LABELS[b.fuente] ?? b.fuente
      const aRating = typeof a.rating === "number" ? a.rating : null
      const bRating = typeof b.rating === "number" ? b.rating : null
      const aActividad = (a.actividad || "").trim().toLowerCase()
      const bActividad = (b.actividad || "").trim().toLowerCase()
      const aSegmento = (a.segmento || "").trim().toLowerCase()
      const bSegmento = (b.segmento || "").trim().toLowerCase()
      const aSize = (a.estrato || "").trim().toLowerCase()
      const bSize = (b.estrato || "").trim().toLowerCase()
      const aCampaign = (extractProspectoCampaignName(a.metadata) || "").trim().toLowerCase()
      const bCampaign = (extractProspectoCampaignName(b.metadata) || "").trim().toLowerCase()
      const aHasEnvios = ((a.id ? contactIndicators[a.id]?.total_envios : 0) ?? 0) > 0 ? 1 : 0
      const bHasEnvios = ((b.id ? contactIndicators[b.id]?.total_envios : 0) ?? 0) > 0 ? 1 : 0
      const aCreated = a.creado_en ? new Date(a.creado_en).getTime() : 0
      const bCreated = b.creado_en ? new Date(b.creado_en).getTime() : 0

      let base = 0
      switch (tableSort.key) {
        case "prospecto":
          base = aName.localeCompare(bName, "es", { sensitivity: "base" })
          break
        case "correo":
          base = aEmail.localeCompare(bEmail, "es", { sensitivity: "base" })
          break
        case "sitio_web":
          base = aWebsite.localeCompare(bWebsite, "es", { sensitivity: "base" })
          break
        case "sitio_verificado":
          base = aWebsiteLookup.localeCompare(bWebsiteLookup, "es", { sensitivity: "base" })
          break
        case "telefono":
          base = aPhone.localeCompare(bPhone, "es", { sensitivity: "base" })
          break
        case "tipo_linea":
          base = aCarrier.localeCompare(bCarrier, "es", { sensitivity: "base" })
          break
        case "telefono_verificado":
          base = aLookup.localeCompare(bLookup, "es", { sensitivity: "base" })
          break
        case "fuente":
          base = aFuente.localeCompare(bFuente, "es", { sensitivity: "base" })
          break
        case "actividad":
          base = aActividad.localeCompare(bActividad, "es", { sensitivity: "base" })
          break
        case "segmento":
          base = aSegmento.localeCompare(bSegmento, "es", { sensitivity: "base" })
          break
        case "tamano_rating":
          if (aRating !== null || bRating !== null) {
            base = (aRating ?? -1) - (bRating ?? -1)
          } else {
            base = aSize.localeCompare(bSize, "es", { sensitivity: "base" })
          }
          break
        case "campana":
          base = aCampaign.localeCompare(bCampaign, "es", { sensitivity: "base" })
          break
        case "con_envio":
          base = aHasEnvios - bHasEnvios
          break
        case "ultimo_envio":
          base = Math.max(...[a.ultimo_envio_correo_en, a.ultimo_envio_whatsapp_en, a.ultimo_envio_voz_en].map((v) => v ? new Date(v).getTime() : 0)) - Math.max(...[b.ultimo_envio_correo_en, b.ultimo_envio_whatsapp_en, b.ultimo_envio_voz_en].map((v) => v ? new Date(v).getTime() : 0))
          break
        case "creado":
        default:
          base = aCreated - bCreated
          break
      }
      if (base === 0) {
        return aName.localeCompare(bName, "es", { sensitivity: "base" })
      }
      return tableSort.direction === "asc" ? base : -base
    })
    return rows
  }, [contactIndicators, items, tableSort.direction, tableSort.key])
  const visibleColumns = useMemo(
    () => columnOrder.filter((columnId) => columnVisibility[columnId] !== false),
    [columnOrder, columnVisibility]
  )
  const visibleColumnsCount = visibleColumns.length

  useEffect(() => {
    if (typeof window === "undefined") return
    let cancelled = false
    const hydratePrefs = async () => {
      const localRaw = window.localStorage.getItem(PROSPECTOS_TABLE_PREFS_KEY)
      const localPrefs = (() => {
        if (!localRaw) return null
        try {
          return normalizeProspectosTablePrefs(JSON.parse(localRaw))
        } catch {
          return null
        }
      })()
      if (localPrefs) {
        setColumnOrder(localPrefs.order)
        setColumnVisibility(localPrefs.visibility)
      }
      try {
        const remotePrefs = await getProspectosTablePreferences()
        const normalizedRemote = normalizeProspectosTablePrefs(remotePrefs)
        if (cancelled) return
        if (normalizedRemote) {
          setColumnOrder(normalizedRemote.order)
          setColumnVisibility(normalizedRemote.visibility)
          window.localStorage.setItem(
            PROSPECTOS_TABLE_PREFS_KEY,
            JSON.stringify({ order: normalizedRemote.order, visibility: normalizedRemote.visibility })
          )
        } else if (localPrefs) {
          void saveProspectosTablePreferences({
            order: localPrefs.order,
            visibility: localPrefs.visibility,
          }).catch(() => undefined)
        }
      } catch {
        // Si backend falla, se conserva fallback local.
      } finally {
        if (!cancelled) {
          setTablePrefsHydrated(true)
        }
      }
    }
    void hydratePrefs()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !tablePrefsHydrated) return
    const payload = { order: columnOrder, visibility: columnVisibility }
    const snapshot = JSON.stringify(payload)
    window.localStorage.setItem(PROSPECTOS_TABLE_PREFS_KEY, snapshot)
    if (snapshot === tablePrefsLastSavedRef.current) return
    tablePrefsLastSavedRef.current = snapshot
    if (tablePrefsSaveTimeoutRef.current) {
      clearTimeout(tablePrefsSaveTimeoutRef.current)
    }
    tablePrefsSaveTimeoutRef.current = setTimeout(() => {
      void saveProspectosTablePreferences(payload).catch(() => undefined)
    }, 400)
    return () => {
      if (tablePrefsSaveTimeoutRef.current) {
        clearTimeout(tablePrefsSaveTimeoutRef.current)
      }
    }
    }, [columnOrder, columnVisibility, tablePrefsHydrated])

  useEffect(() => {
    let cancelled = false
    const loadSavedViews = async () => {
      setSavedViewsLoading(true)
      try {
        const rows = await listProspectosSavedViews()
        if (cancelled) return
        setSavedViews(rows)
      } catch {
        if (!cancelled) {
          setSavedViews([])
        }
      } finally {
        if (!cancelled) {
          setSavedViewsLoading(false)
        }
      }
    }
    void loadSavedViews()
    return () => {
      cancelled = true
    }
  }, [])

  const applySavedView = useCallback((view: ProspectosSavedView) => {
    const state = normalizeSavedViewState(view.state)
    if (!state) return false
    setFilters(state.filters)
    setSearchInput(state.filters.search)
    setTableSort(state.tableSort)
    setColumnOrder(state.columns.order)
    setColumnVisibility(state.columns.visibility)
    setBanner({ type: "success", message: `Vista aplicada: ${view.name}` })
    return true
  }, [])

  const handleSelectSavedView = useCallback(
    (value: string) => {
      setSavedViewId(value)
      if (value === "none") return
      const selectedView = savedViews.find((item) => item.id === value)
      if (!selectedView) return
      applySavedView(selectedView)
      setSavedViewName(selectedView.name)
    },
    [applySavedView, savedViews]
  )

  const handleSaveCurrentView = useCallback(async () => {
    const name = savedViewName.trim()
    if (!name) {
      setBanner({ type: "error", message: "Escribe un nombre para guardar la vista." })
      return
    }
    const state: ProspectosSavedViewState = {
      filters,
      tableSort,
      columns: { order: columnOrder, visibility: columnVisibility },
    }
    const viewId =
      savedViewId && savedViewId !== "none"
        ? savedViewId
        : typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `view-${Date.now()}`
    const next: ProspectosSavedView[] = [
      ...savedViews.filter((item) => item.id !== viewId),
      { id: viewId, name, state: state as unknown as Record<string, unknown> },
    ].slice(0, 20)
    setSavedViewsSaving(true)
    try {
      const persisted = await saveProspectosSavedViews(next)
      setSavedViews(persisted)
      setSavedViewId(viewId)
      setBanner({ type: "success", message: `Vista guardada: ${name}` })
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo guardar la vista."
      setBanner({ type: "error", message })
    } finally {
      setSavedViewsSaving(false)
    }
  }, [columnOrder, columnVisibility, filters, savedViewId, savedViewName, savedViews, tableSort])

  const handleDeleteSavedView = useCallback(async () => {
    if (!savedViewId || savedViewId === "none") return
    const target = savedViews.find((item) => item.id === savedViewId)
    if (!target) return
    const next = savedViews.filter((item) => item.id !== savedViewId)
    setSavedViewsSaving(true)
    try {
      const persisted = await saveProspectosSavedViews(next)
      setSavedViews(persisted)
      setSavedViewId("")
      setSavedViewName("")
      setBanner({ type: "success", message: `Vista eliminada: ${target.name}` })
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo eliminar la vista."
      setBanner({ type: "error", message })
    } finally {
      setSavedViewsSaving(false)
    }
  }, [savedViewId, savedViews])

  const moveTableColumn = useCallback((draggedId: ProspectTableColumnId, targetId: ProspectTableColumnId) => {
    if (draggedId === targetId) return
    setColumnOrder((prev) => {
      const from = prev.indexOf(draggedId)
      const to = prev.indexOf(targetId)
      if (from < 0 || to < 0) return prev
      const next = [...prev]
      next.splice(from, 1)
      next.splice(to, 0, draggedId)
      return next
    })
  }, [])

  const toggleColumnVisibility = useCallback((columnId: ProspectTableColumnId, visible: boolean) => {
    setColumnVisibility((prev) => ({ ...prev, [columnId]: visible }))
  }, [])

  const selectionChips = useMemo(() => {
    const chips: string[] = []
    if (filters.fuente) {
      chips.push(`Fuente: ${FUENTE_LABELS[filters.fuente] ?? filters.fuente}`)
    }
    if (filters.segmento.trim()) {
      chips.push(`Segmento: ${filters.segmento.trim()}`)
    }
    if (filters.geoEstado.trim()) {
      chips.push(`Estado: ${geoEstadoLabelMap.get(filters.geoEstado.trim()) ?? filters.geoEstado.trim()}`)
    }
    if (filters.geoMunicipio.trim()) {
      chips.push(`Municipio: ${geoMunicipioLabelMap.get(filters.geoMunicipio.trim()) ?? filters.geoMunicipio.trim()}`)
    }
    if (filters.minRating) {
      chips.push(`Rating: ${RATING_FILTER_LABELS[filters.minRating]}`)
    }
    if (filters.estratoGroup) {
      chips.push(`Tamaño: ${ESTRATO_GROUP_LABELS[filters.estratoGroup]}`)
    }
    if (filters.lookupStatus) {
      chips.push(`Verificación teléfono: ${LOOKUP_STATUS_LABELS[filters.lookupStatus] ?? filters.lookupStatus}`)
    }
    if (filters.emailLookupStatus) {
      chips.push(
        `Verificación correo: ${EMAIL_LOOKUP_STATUS_LABELS[filters.emailLookupStatus] ?? filters.emailLookupStatus}`
      )
    }
    if (filters.websiteLookupStatus) {
      chips.push(
        `Verificación sitio web: ${
          WEBSITE_LOOKUP_STATUS_LABELS[filters.websiteLookupStatus] ?? filters.websiteLookupStatus
        }`
      )
    }
    if (filters.emailDomainRelation) {
      chips.push(
        `Relación dominio correo/sitio: ${
          EMAIL_DOMAIN_RELATION_LABELS[filters.emailDomainRelation] ?? filters.emailDomainRelation
        }`
      )
    }
    if (filters.campanaId) {
      chips.push(`Campaña: ${campaignLabelMap.get(filters.campanaId) ?? "Campaña"}`)
    }
    if (filters.plantillaId) {
      const template = templateFilterOptions.find((item) => item.id === filters.plantillaId)
      chips.push(`Plantilla: ${template?.nombre ?? "Plantilla"}`)
    }
    if (filters.conEnvioCanales.length || filters.conEnvioModo) {
      const labels = filters.conEnvioCanales.length
        ? filters.conEnvioCanales.map((canal) => envioCanalLabel[canal] ?? canal)
        : ["Todos los canales"]
      const prefix = filters.conEnvioModo === "no" ? "Sin envío" : "Con envío"
      chips.push(`${prefix}: ${labels.join(", ")}`)
    }
    for (const channel of ["correo", "whatsapp", "voz"] as const) {
      const config = ENVIO_COUNT_FILTER_FIELDS[channel]
      const minValue = filters[config.min] as string
      const maxValue = filters[config.max] as string
      if (!minValue && !maxValue) continue
      const rangeLabel = minValue && maxValue ? `${minValue} - ${maxValue}` : minValue ? `${minValue}+` : `hasta ${maxValue}`
      chips.push(`${envioCountChannelLabel[channel]} envíos: ${rangeLabel}`)
    }
    if (filters.conScraper) {
      chips.push(`Con scraper: ${filters.conScraper === "si" ? "Sí" : "No"}`)
    }
    if (filters.carrierType) {
      const label = carrierLabel(filters.carrierType)
      chips.push(`Línea: ${label || filters.carrierType}`)
    }
    if (filters.contactFilters.length) {
      filters.contactFilters.forEach((filterKey) => {
        chips.push(CONTACT_FILTER_LABELS[filterKey])
      })
    }
    if (filters.whatsappOptOut) {
      chips.push(WHATSAPP_OPTOUT_LABELS[filters.whatsappOptOut])
    }
    if (filters.emailOptOut) {
      chips.push(`Correo: ${EMAIL_OPTOUT_LABELS[filters.emailOptOut]}`)
    }
    if (filters.queryFilters.length) {
      const labels = filters.queryFilters.map((value) => queryLabelMap.get(value) ?? value)
      chips.push(`Consulta: ${labels.join(", ")}`)
    }
    if (filters.actividadFilters.length) {
      chips.push(`Actividad: ${filters.actividadFilters.join(", ")}`)
    }
    if (filters.tipoNegocioFilters.length) {
      chips.push(`Tipo de negocio (Google): ${filters.tipoNegocioFilters.join(", ")}`)
    }
    const dateChip = getDateFilterChipLabel(filters.dateOption, filters.customDateFrom, filters.customDateTo)
    if (dateChip) {
      chips.push(`Fecha: ${dateChip}`)
    }
    return chips
  }, [campaignLabelMap, filters, geoEstadoLabelMap, geoMunicipioLabelMap, queryLabelMap, templateFilterOptions])

  const buildExportParams = useCallback(
    (pageLimit: number, cursor?: { createdAt: string; id: string }): ListProspectosParams => {
      const phonePresent = resolvePresenceFlag(filters.contactFilters.includes("phone_has"), filters.contactFilters.includes("phone_missing"))
      const emailPresent = resolvePresenceFlag(filters.contactFilters.includes("email_has"), filters.contactFilters.includes("email_missing"))
      const websitePresent = resolvePresenceFlag(filters.contactFilters.includes("website_has"), filters.contactFilters.includes("website_missing"))
      const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(filters.dateOption, filters.customDateFrom, filters.customDateTo)
      return {
        limit: pageLimit,
        offset: 0,
        countExact: false,
        includeContactIndicators: false,
        exportCursor: true,
        cursorCreatedAt: cursor?.createdAt,
        cursorId: cursor?.id,
        prospectoIds: selectedIds.length ? selectedIds : undefined,
        search: filters.search || undefined,
        fuente: filters.fuente || undefined,
        lookupStatus: filters.lookupStatus || undefined,
        emailLookupStatus: filters.emailLookupStatus || undefined,
        websiteLookupStatus: filters.websiteLookupStatus || undefined,
        emailDomainRelation: filters.emailDomainRelation || undefined,
        campanaId: filters.campanaId || undefined,
        templateId: filters.plantillaId || undefined,
        conEnvio: resolveConEnvio(filters.conEnvioModo, filters.conEnvioCanales),
        conEnvioCanales: filters.conEnvioCanales.length ? filters.conEnvioCanales : undefined,
        optOutWhatsapp: filters.whatsappOptOut === "si" ? true : filters.whatsappOptOut === "no" ? false : undefined,
        optOutCorreo: filters.emailOptOut === "si" ? true : filters.emailOptOut === "no" ? false : undefined,
        conScraper: filters.conScraper === "si" ? true : filters.conScraper === "no" ? false : undefined,
        segmento: filters.segmento || undefined,
        segmentos: filters.segmentoFilters.length ? filters.segmentoFilters : undefined,
        tipoNegocio: filters.tipoNegocioFilters.length ? filters.tipoNegocioFilters : undefined,
        geoEstado: filters.geoEstado || undefined,
        geoMunicipio: filters.geoMunicipio || undefined,
        minRating: filters.minRating ? Number(filters.minRating) : undefined,
        estratoGroup: filters.estratoGroup || undefined,
        carrierType: filters.carrierType || undefined,
        order: filters.order,
        phonePresent,
        emailPresent,
        websitePresent,
        ...buildEnvioCountFilters(filters),
        ultimoEnvioCanal: filters.ultimoEnvioCanal || undefined,
        ultimoEnvioDesde: filters.ultimoEnvioDesde || undefined,
        ultimoEnvioHasta: filters.ultimoEnvioHasta || undefined,
        metadataQueries: effectiveMetadataQueries,
        actividades: filters.actividadFilters.length ? filters.actividadFilters : undefined,
        dateFrom,
        dateTo,
      }
    },
    [effectiveMetadataQueries, filters, selectedIds]
  )

  const fetchAllFilteredProspectos = useCallback(async () => {
    // PostgREST/Supabase aplica un máximo efectivo de 1,000 filas por
    // respuesta aunque el parámetro limit sea mayor. Usar ese tamaño evita
    // interpretar una respuesta truncada como el final de la exportación.
    const pageSize = 1000
    let page = await listProspectos(buildExportParams(pageSize))
    const allItems = [...(page.items ?? [])]
    // `has_more` puede venir false cuando el proxy/PostgREST recorta la
    // respuesta al máximo efectivo de 1,000 filas. La cantidad recibida es
    // la señal confiable para continuar el cursor.
    while ((page.items?.length ?? 0) === pageSize) {
      const pageItems = page.items ?? []
      const lastItem = pageItems[pageItems.length - 1]
      if (!lastItem?.creado_en || !lastItem.id) break
      const nextPage = await listProspectos(buildExportParams(pageSize, { createdAt: lastItem.creado_en, id: lastItem.id }))
      const nextItems = nextPage.items ?? []
      if (!nextItems.length || nextItems[nextItems.length - 1]?.id === lastItem.id) break
      allItems.push(...nextItems)
      page = nextPage
    }
    return { items: allItems, total: allItems.length }
  }, [buildExportParams])

  const handleExport = useCallback(async (format: "pdf" | "xlsx") => {
    const printWindow = format === "pdf" ? window.open("", "_blank") : null
    if (format === "pdf" && !printWindow) {
      setBanner({ type: "error", message: "El navegador bloqueó la ventana de impresión." })
      return
    }
    if (printWindow) {
      printWindow.document.write("<p style=\"font:16px Arial;padding:32px\">Preparando el listado de prospectos…</p>")
      printWindow.document.close()
    }
    setExportAction(format)
    try {
      const result = await fetchAllFilteredProspectos()
      const selectedSet = new Set(selectedIds)
      const exportItems = selectedIds.length
        ? result.items.filter((item) => selectedSet.has(item.id))
        : result.items
      const exportTotal = exportItems.length
      const exportFilters = selectedIds.length
        ? [...selectionChips, `Seleccionados: ${exportTotal.toLocaleString("es-MX")}`]
        : selectionChips
      if (format === "pdf") {
        printProspectos(exportItems, PROSPECTOS_PDF_COLUMNS, {
          chips: exportFilters,
          total: exportTotal,
          envioFallback: filters.conEnvioModo === "si" ? "Sí" : filters.conEnvioModo === "no" ? "No" : undefined,
        }, printWindow as Window)
      } else {
        const rows = exportItems.map(prospectoExportRow)
        const worksheet = XLSX.utils.json_to_sheet(rows)
        const workbook = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(workbook, worksheet, "Prospectos")
        XLSX.writeFile(workbook, `prospectos_filtrados_${new Date().toISOString().slice(0, 10)}.xlsx`)
      }
      setBanner({ type: "success", message: `${format === "pdf" ? "Impresión" : "Excel"} preparado con ${exportTotal.toLocaleString("es-MX")} prospectos.` })
    } catch (err) {
      printWindow?.close()
      setBanner({ type: "error", message: err instanceof Error ? err.message : "No se pudo preparar la exportación." })
    } finally {
      setExportAction(null)
    }
  }, [fetchAllFilteredProspectos, filters.conEnvioModo, selectedIds, selectionChips])

  const fetchProspectos = useCallback(
    async (nextOffset = 0) => {
      const requestSeq = ++prospectosRequestSeqRef.current
      prospectosAbortControllerRef.current?.abort()
      const abortController = new AbortController()
      prospectosAbortControllerRef.current = abortController
      setLoading(true)
      setError(null)
      try {
        const phonePresent = resolvePresenceFlag(
          filters.contactFilters.includes("phone_has"),
          filters.contactFilters.includes("phone_missing")
        )
        const emailPresent = resolvePresenceFlag(
          filters.contactFilters.includes("email_has"),
          filters.contactFilters.includes("email_missing")
        )
        const websitePresent = resolvePresenceFlag(
          filters.contactFilters.includes("website_has"),
          filters.contactFilters.includes("website_missing")
        )
        const envioCountFilters = buildEnvioCountFilters(filters)
        const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
          filters.dateOption,
          filters.customDateFrom,
          filters.customDateTo
        )
        const response = await listProspectos({
          limit,
          offset: nextOffset,
          search: filters.search || undefined,
          fuente: filters.fuente || undefined,
          lookupStatus: filters.lookupStatus || undefined,
          emailLookupStatus: filters.emailLookupStatus || undefined,
          websiteLookupStatus: filters.websiteLookupStatus || undefined,
          campanaId: filters.campanaId || undefined,
          templateId: filters.plantillaId || undefined,
          conEnvio: resolveConEnvio(filters.conEnvioModo, filters.conEnvioCanales),
          conEnvioCanales: filters.conEnvioCanales.length ? filters.conEnvioCanales : undefined,
          optOutWhatsapp: filters.whatsappOptOut === "si" ? true : filters.whatsappOptOut === "no" ? false : undefined,
          optOutCorreo: filters.emailOptOut === "si" ? true : filters.emailOptOut === "no" ? false : undefined,
          conScraper:
            filters.conScraper === "si" ? true : filters.conScraper === "no" ? false : undefined,
          includeScraperStatus: false,
          segmento: filters.segmento || undefined,
          segmentos: filters.segmentoFilters.length ? filters.segmentoFilters : undefined,
          tipoNegocio: filters.tipoNegocioFilters.length ? filters.tipoNegocioFilters : undefined,
          geoEstado: filters.geoEstado || undefined,
          geoMunicipio: filters.geoMunicipio || undefined,
          minRating: filters.minRating ? Number(filters.minRating) : undefined,
          estratoGroup: filters.estratoGroup || undefined,
          carrierType: filters.carrierType || undefined,
          emailDomainRelation: filters.emailDomainRelation || undefined,
          order: filters.order,
          phonePresent,
          emailPresent,
          websitePresent,
          ...envioCountFilters,
          metadataQueries: effectiveMetadataQueries,
          actividades: filters.actividadFilters.length ? filters.actividadFilters : undefined,
          dateFrom,
          dateTo,
          signal: abortController.signal,
        })
        if (requestSeq !== prospectosRequestSeqRef.current) {
          return
        }
        const rows = response.items ?? []
        setItems(rows)
        setLoadedFilters(filters)
        const nextTotal =
          typeof response.total === "number" ? response.total : nextOffset + rows.length
        setTotal(nextTotal)
        setHasMore(response.has_more ?? rows.length >= limit)
        setOffset(nextOffset)
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return
        }
        if (requestSeq !== prospectosRequestSeqRef.current) {
          return
        }
        const message = err instanceof Error ? err.message : "No se pudieron cargar los prospectos."
        setError(message)
      } finally {
        if (requestSeq === prospectosRequestSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [effectiveMetadataQueries, filters, limit]
  )

  const appendProspectos = useCallback(
    async (startOffset: number, needed: number) => {
      if (needed <= 0) return
      try {
        const phonePresent = resolvePresenceFlag(
          filters.contactFilters.includes("phone_has"),
          filters.contactFilters.includes("phone_missing")
        )
        const emailPresent = resolvePresenceFlag(
          filters.contactFilters.includes("email_has"),
          filters.contactFilters.includes("email_missing")
        )
        const websitePresent = resolvePresenceFlag(
          filters.contactFilters.includes("website_has"),
          filters.contactFilters.includes("website_missing")
        )
        const envioCountFilters = buildEnvioCountFilters(filters)
        const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
          filters.dateOption,
          filters.customDateFrom,
          filters.customDateTo
        )
        const response = await listProspectos({
          limit: needed,
          offset: startOffset,
          search: filters.search || undefined,
          fuente: filters.fuente || undefined,
          lookupStatus: filters.lookupStatus || undefined,
          emailLookupStatus: filters.emailLookupStatus || undefined,
          websiteLookupStatus: filters.websiteLookupStatus || undefined,
          campanaId: filters.campanaId || undefined,
          templateId: filters.plantillaId || undefined,
          conEnvio: resolveConEnvio(filters.conEnvioModo, filters.conEnvioCanales),
          conEnvioCanales: filters.conEnvioCanales.length ? filters.conEnvioCanales : undefined,
          optOutWhatsapp: filters.whatsappOptOut === "si" ? true : filters.whatsappOptOut === "no" ? false : undefined,
          optOutCorreo: filters.emailOptOut === "si" ? true : filters.emailOptOut === "no" ? false : undefined,
          conScraper:
            filters.conScraper === "si" ? true : filters.conScraper === "no" ? false : undefined,
          includeScraperStatus: false,
          segmento: filters.segmento || undefined,
          segmentos: filters.segmentoFilters.length ? filters.segmentoFilters : undefined,
          tipoNegocio: filters.tipoNegocioFilters.length ? filters.tipoNegocioFilters : undefined,
          geoEstado: filters.geoEstado || undefined,
          geoMunicipio: filters.geoMunicipio || undefined,
          minRating: filters.minRating ? Number(filters.minRating) : undefined,
          estratoGroup: filters.estratoGroup || undefined,
          carrierType: filters.carrierType || undefined,
          emailDomainRelation: filters.emailDomainRelation || undefined,
          order: filters.order,
          phonePresent,
          emailPresent,
          websitePresent,
          ...envioCountFilters,
          metadataQueries: effectiveMetadataQueries,
          actividades: filters.actividadFilters.length ? filters.actividadFilters : undefined,
          dateFrom,
          dateTo,
        })
        const rows = response.items ?? []
        if (rows.length) {
          setItems((prev) => [...prev, ...rows])
        }
        if (typeof response.total === "number") {
          setTotal(response.total)
        } else if (rows.length) {
          setTotal((prev) => Math.max(prev, startOffset + rows.length))
        }
        setHasMore(response.has_more ?? rows.length >= needed)
      } catch {
        // Silencioso: solo relleno de huecos.
      }
    },
    [effectiveMetadataQueries, filters]
  )

  useEffect(() => {
    // La selección sobrevive al cambio de página. Se limpia únicamente cuando
    // cambia el universo de consulta porque fetchProspectos cambia por filtros
    // o por tamaño de página, no al navegar mediante fetchProspectos(offset).
    setSelected(new Set<string>())
    void fetchProspectos(0)
  }, [fetchProspectos])

  useEffect(() => {
    let cancelled = false
    setGeoLoading(true)
    fetch("/api/prospeccion/prospectos/distribucion", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Error al cargar estados")
        return response.json() as Promise<EstadoGeografico[]>
      })
      .then((options) => {
        if (!cancelled) setDistribucion(options)
      })
      .catch(() => {
        if (!cancelled) setGeoError(true)
      })
      .finally(() => {
        if (!cancelled) setGeoLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadQueryOptions = useCallback(async (scope: { fuente?: FuenteFilter; dateFrom?: string; dateTo?: string }) => {
    const requestSeq = ++queryMetadataRequestSeqRef.current
    queryMetadataAbortControllerRef.current?.abort()
    const abortController = new AbortController()
    queryMetadataAbortControllerRef.current = abortController
    setQueryOptionsLoading(true)
    try {
      const response = await listProspectosQueryMetadata({
        fuente: scope.fuente || undefined,
        dateFrom: scope.dateFrom,
        dateTo: scope.dateTo,
        conEnvio: resolveConEnvio(filters.conEnvioModo, filters.conEnvioCanales),
        conEnvioCanales: filters.conEnvioCanales.length ? filters.conEnvioCanales : undefined,
        campanaId: filters.campanaId || undefined,
        ...buildEnvioCountFilters(filters),
        signal: abortController.signal,
      })
      if (requestSeq !== queryMetadataRequestSeqRef.current) {
        return
      }
      if (response.degraded) {
        return
      }
      const queries = response.queries ?? []
      const activities = response.activities ?? []
      const segmentos = response.segmentos ?? []
      const tiposNegocio = response.tipos_negocio ?? []
      setQueryOptions(queries)
      baseActivityOptionsRef.current = activities
      setActivityOptions(activities)
      setSegmentoOptions(segmentos)
      setTipoNegocioOptions(tiposNegocio)
      const queryValues = new Set(queries.map((item) => item.value))
      const segmentoValues = new Set(segmentos)
      const tipoNegocioValues = new Set(tiposNegocio)
      setFilters((prev) => {
        const nextQueryFilters = prev.queryFilters.filter((value) => queryValues.has(value))
        const nextActividadFilters = prev.actividadFilters.filter((value) => activities.includes(value))
        const nextSegmentoFilters = prev.segmentoFilters.filter((value) => segmentoValues.has(value))
        const nextTipoNegocioFilters = prev.tipoNegocioFilters.filter((value) => tipoNegocioValues.has(value))
        const nextSegmento = nextSegmentoFilters.length === 1 ? nextSegmentoFilters[0] : ""
        if (
          arraysEqual(nextQueryFilters, prev.queryFilters) &&
          arraysEqual(nextActividadFilters, prev.actividadFilters) &&
          nextSegmento === prev.segmento &&
          arraysEqual(nextSegmentoFilters, prev.segmentoFilters) &&
          arraysEqual(nextTipoNegocioFilters, prev.tipoNegocioFilters)
        ) {
          return prev
        }
        return {
          ...prev,
          queryFilters: nextQueryFilters,
          actividadFilters: nextActividadFilters,
          segmento: nextSegmento,
          segmentoFilters: nextSegmentoFilters,
          tipoNegocioFilters: nextTipoNegocioFilters,
        }
      })
    } catch {
      if (requestSeq !== queryMetadataRequestSeqRef.current) {
        return
      }
      setQueryOptions([])
      setActivityOptions([])
      setSegmentoOptions([])
      setTipoNegocioOptions([])
      setFilters((prev) => {
        if (!prev.queryFilters.length && !prev.actividadFilters.length && !prev.segmento && !prev.tipoNegocioFilters.length) {
          return prev
        }
        return {
          ...prev,
          queryFilters: [],
          actividadFilters: [],
          segmento: "",
          segmentoFilters: [],
          tipoNegocioFilters: [],
        }
      })
    } finally {
      if (requestSeq === queryMetadataRequestSeqRef.current) {
        setQueryOptionsLoading(false)
      }
    }
  }, [filters])

  const loadActivitiesForQueries = useCallback(
    async (selectedQueries: string[]) => {
      const requestSeq = ++activityMetadataRequestSeqRef.current
      activityMetadataAbortControllerRef.current?.abort()
      const abortController = new AbortController()
      activityMetadataAbortControllerRef.current = abortController
      setActivityOptionsLoading(true)
      try {
        const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
          filters.dateOption,
          filters.customDateFrom,
          filters.customDateTo
        )
        const response = await listProspectosQueryMetadata({
          queries: selectedQueries.length ? selectedQueries : undefined,
          fuente: filters.fuente || undefined,
          dateFrom,
          dateTo,
          conEnvio: resolveConEnvio(filters.conEnvioModo, filters.conEnvioCanales),
          conEnvioCanales: filters.conEnvioCanales.length ? filters.conEnvioCanales : undefined,
          campanaId: filters.campanaId || undefined,
          ...buildEnvioCountFilters(filters),
          signal: abortController.signal,
        })
        if (requestSeq !== activityMetadataRequestSeqRef.current) {
          return
        }
        if (response.degraded) {
          return
        }
        const activities = response.activities ?? []
        setActivityOptions(activities)
        setFilters((prev) => {
          const nextActividadFilters = prev.actividadFilters.filter((value) => activities.includes(value))
          if (arraysEqual(nextActividadFilters, prev.actividadFilters)) {
            return prev
          }
          return {
            ...prev,
            actividadFilters: nextActividadFilters,
          }
        })
      } catch {
        if (requestSeq !== activityMetadataRequestSeqRef.current) {
          return
        }
        setActivityOptions([])
        setFilters((prev) => {
          if (!prev.actividadFilters.length) {
            return prev
          }
          return {
            ...prev,
            actividadFilters: [],
          }
        })
      } finally {
        if (requestSeq === activityMetadataRequestSeqRef.current) {
          setActivityOptionsLoading(false)
        }
      }
    },
    [filters]
  )

  useEffect(() => {
    if (!openedQueryScope) return
    if (prospectosViewMode !== "prospectos") return
    const stillExists = queryOptions.some((item) => item.value === openedQueryScope)
    if (!stillExists) {
      setOpenedQueryScope(null)
      setFilters((prev) => ({ ...prev, queryFilters: [] }))
      setProspectosViewMode("grupos")
    }
  }, [openedQueryScope, prospectosViewMode, queryOptions])

  useEffect(() => {
    setSelectedGroups((prev) => {
      if (!prev.size) return prev
      const available = new Set(groupedQueryOptions.map((group) => group.value))
      const next = new Set<string>()
      for (const value of prev) {
        if (available.has(value)) {
          next.add(value)
        }
      }
      if (next.size === prev.size) return prev
      return next
    })
  }, [groupedQueryOptions])

  useEffect(() => {
    const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
      filters.dateOption,
      filters.customDateFrom,
      filters.customDateTo
    )
    const scopeKey = JSON.stringify({
      fuente: filters.fuente || "",
      dateFrom: dateFrom || "",
      dateTo: dateTo || "",
    })
    if (scopeKey === lastQueryScopeRef.current) {
      return
    }
    const timerId = setTimeout(() => {
      lastQueryScopeRef.current = scopeKey
      void loadQueryOptions({ fuente: filters.fuente || undefined, dateFrom, dateTo })
    }, PROSPECTOS_METADATA_DEBOUNCE_MS)
    return () => {
      clearTimeout(timerId)
    }
  }, [filters.customDateFrom, filters.customDateTo, filters.dateOption, filters.fuente, loadQueryOptions])

  const refreshProspectosAndMetadata = useCallback(
    async (nextOffset = 0) => {
      const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
        filters.dateOption,
        filters.customDateFrom,
        filters.customDateTo
      )
      await Promise.all([
        fetchProspectos(nextOffset),
        loadQueryOptions({ fuente: filters.fuente || undefined, dateFrom, dateTo }),
      ])
    },
    [
      fetchProspectos,
      filters.customDateFrom,
      filters.customDateTo,
      filters.dateOption,
      filters.fuente,
      loadQueryOptions,
    ]
  )

  useEffect(() => {
    if (queryFiltersInitialEffect.current) {
      queryFiltersInitialEffect.current = false
      return
    }
    const selectedQueries = effectiveMetadataQueries ?? []
    if (!selectedQueries.length) {
      const baselineActivities = baseActivityOptionsRef.current
      setActivityOptions(baselineActivities)
      setFilters((prev) => {
        const nextActividadFilters = prev.actividadFilters.filter((value) => baselineActivities.includes(value))
        if (arraysEqual(nextActividadFilters, prev.actividadFilters)) {
          return prev
        }
        return {
          ...prev,
          actividadFilters: nextActividadFilters,
        }
      })
      lastActivitiesScopeRef.current = ""
      return
    }
    const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
      filters.dateOption,
      filters.customDateFrom,
      filters.customDateTo
    )
    const scopeKey = JSON.stringify({
      queries: selectedQueries,
      fuente: filters.fuente || "",
      dateFrom: dateFrom || "",
      dateTo: dateTo || "",
    })
    if (scopeKey === lastActivitiesScopeRef.current) {
      return
    }
    const timerId = setTimeout(() => {
      lastActivitiesScopeRef.current = scopeKey
      void loadActivitiesForQueries(selectedQueries)
    }, PROSPECTOS_METADATA_DEBOUNCE_MS)
    return () => {
      clearTimeout(timerId)
    }
  }, [
    effectiveMetadataQueries,
    filters.customDateFrom,
    filters.customDateTo,
    filters.dateOption,
    filters.fuente,
    loadActivitiesForQueries,
  ])

  const fetchRecentBatches = useCallback(async () => {
    setRecentBatchLoading(true)
    setRecentBatchError(null)
    try {
      const response = await listContactoBatches({ limit: 3 })
      const rows = response.items ?? []
      const enriched = await Promise.all(
        rows.map(async (batch) => {
          try {
            const resumen = await getContactoBatchResumen(batch.id)
            return {
              ...batch,
              totales: resumen.totales ?? {},
              total_envios: typeof resumen.total_envios === "number" ? resumen.total_envios : null,
            }
          } catch {
            return batch
          }
        })
      )
      setRecentBatches(enriched)
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudieron cargar los lotes recientes."
      setRecentBatchError(message)
    } finally {
      setRecentBatchLoading(false)
    }
  }, [])

  const fetchValidationSummary = useCallback(() => {
    const inFlight = validationSummaryRequestRef.current
    if (inFlight) return inFlight

    const request = (async () => {
      setValidationSummaryLoading(true)
      try {
        const response = await fetch("/api/prospeccion/prospectos/checklist", { cache: "no-store" })
        if (!response.ok) {
          throw new Error("validation_summary_failed")
        }
        const data = (await response.json()) as {
          checklist?: Partial<ProspectosValidationSummaryData>
        }
        const checklist = data.checklist ?? {}
        setValidationSummary({
          total_prospectos: Number(checklist.total_prospectos) || 0,
          telefonos_verificados: Number(checklist.telefonos_verificados) || 0,
          telefonos_pendientes: Number(checklist.telefonos_pendientes) || 0,
          telefonos_errores: Number(checklist.telefonos_errores) || 0,
          telefonos_sin_numero: Number(checklist.telefonos_sin_numero) || 0,
          correos_validos: Number(checklist.correos_validos) || 0,
          correos_invalidos: Number(checklist.correos_invalidos) || 0,
          correos_dudosos: Number(checklist.correos_dudosos) || 0,
          correos_pendientes: Number(checklist.correos_pendientes) || 0,
          correos_errores: Number(checklist.correos_errores) || 0,
          correos_sin_email: Number(checklist.correos_sin_email) || 0,
          sitios_web_validos: Number(checklist.sitios_web_validos) || 0,
          sitios_web_invalidos: Number(checklist.sitios_web_invalidos) || 0,
          sitios_web_dudosos: Number(checklist.sitios_web_dudosos) || 0,
          sitios_web_pendientes: Number(checklist.sitios_web_pendientes) || 0,
          sitios_web_errores: Number(checklist.sitios_web_errores) || 0,
          sitios_web_sin_sitio: Number(checklist.sitios_web_sin_sitio) || 0,
        })
      } catch {
        // Conserva el ultimo resumen visible; el endpoint es secundario.
      } finally {
        setValidationSummaryLoading(false)
      }
    })()
    validationSummaryRequestRef.current = request
    void request.finally(() => {
      if (validationSummaryRequestRef.current === request) {
        validationSummaryRequestRef.current = null
      }
    })
    return request
  }, [])

  const refreshProspectosSummaries = useCallback(() => {
    void fetchValidationSummary()
  }, [fetchValidationSummary])

  useEffect(() => {
    refreshProspectosSummaries()
  }, [refreshProspectosSummaries])

  useEffect(() => {
    void fetchRecentBatches()
  }, [fetchRecentBatches])

  useEffect(() => {
    if (typeof window === "undefined") return undefined
    let closed = false
    const stream = new EventSource("/api/prospeccion/prospectos/stream")
    prospectosStreamRef.current = stream

    const runRefresh = async () => {
      if (closed) return
      if (prospectosStreamRefreshInFlightRef.current) return
      prospectosStreamRefreshInFlightRef.current = true
      try {
        const { from: dateFrom, to: dateTo } = getDateRangeFromFilters(
          filters.dateOption,
          filters.customDateFrom,
          filters.customDateTo
        )
        await Promise.all([
          fetchProspectos(0),
          loadQueryOptions({ fuente: filters.fuente || undefined, dateFrom, dateTo }),
          fetchValidationSummary(),
        ])
      } finally {
        prospectosStreamRefreshInFlightRef.current = false
      }
    }

    const scheduleRefresh = () => {
      if (closed) return
      if (prospectosStreamRefreshTimeoutRef.current) {
        clearTimeout(prospectosStreamRefreshTimeoutRef.current)
      }
      prospectosStreamRefreshTimeoutRef.current = setTimeout(() => {
        prospectosStreamRefreshTimeoutRef.current = null
        void runRefresh()
      }, PROSPECTOS_STREAM_REFRESH_DEBOUNCE_MS)
    }

    stream.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { type?: string }
        const eventType = (payload?.type ?? "").toLowerCase()
        if (!eventType || eventType === "ping" || eventType === "connected") {
          return
        }
      } catch {
        // si falla parseo, forzamos refresh para no perder invalidaciones
      }
      scheduleRefresh()
    }

    return () => {
      closed = true
      if (prospectosStreamRefreshTimeoutRef.current) {
        clearTimeout(prospectosStreamRefreshTimeoutRef.current)
        prospectosStreamRefreshTimeoutRef.current = null
      }
      stream.close()
      if (prospectosStreamRef.current === stream) {
        prospectosStreamRef.current = null
      }
    }
  }, [
    fetchProspectos,
    fetchValidationSummary,
    filters.customDateFrom,
    filters.customDateTo,
    filters.dateOption,
    filters.fuente,
    loadQueryOptions,
  ])

  useEffect(() => {
    if (!formDialogOpen) {
      setFormValues(initialProspectoForm)
      setFormError(null)
      setFormMode("create")
      setEditingId(null)
      setEditingDisplayNameBase("")
      setMetadataBase({})
      setFormSubmitting(false)
    }
  }, [formDialogOpen])

  const handleScraperSelected = useCallback(async () => {
    if (!selectedIds.length) return
    if (selectedIds.length > 300) {
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message: "Solo puedes ejecutar scraper sobre 300 prospectos a la vez. Reduce la selección e inténtalo de nuevo.",
      })
      return
    }
    setChecklistAction("scraper")
    setBanner(null)
    setVerificationDialog({
      open: true,
      status: "loading",
      title: "Procesando solicitud",
      message: "Lanzando scraper para prospectos seleccionados...",
    })
    const cappedIds = selectedIds
      .map((id) => id.trim())
      .filter((id) => UUID_RE.test(id))
      .slice(0, 300)
    if (!cappedIds.length) {
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message: "La selección actual no contiene IDs válidos para lanzar el scraper.",
      })
      setChecklistAction(null)
      return
    }
    const limit = Math.max(1, Math.min(300, cappedIds.length))
    try {
      const response = await ejecutarChecklistScraper({
        limit,
        mode: "government",
        maxPages: 500,
        maxDepth: 10,
        prospectoIds: cappedIds,
      })
      if (!response.programados) {
        setVerificationDialog({
          open: true,
          status: "error",
          title: "Operación con error",
          message: "Los prospectos seleccionados no tienen sitio web válido para lanzar el scraper.",
        })
      } else {
        setVerificationDialog({
          open: true,
          status: "success",
          title: "Operación completada",
          message: `Scraper lanzado para ${response.programados} prospectos seleccionados.`,
        })
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo lanzar el scraper."
      if (isFriendlyLimitError(message)) {
        setLimitErrorDialog({ open: true, message })
      }
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message,
      })
    } finally {
      setChecklistAction(null)
    }
  }, [selectedIds])

  useEffect(() => {
    if (!deleteDialogOpen) {
      setDeleteTarget(null)
      setDeleteError(null)
      setDeleteLoading(false)
    }
  }, [deleteDialogOpen])

  useEffect(() => {
    if (!historyDialogOpen) {
      setHistoryEntries([])
      setHistoryProspect(null)
      setHistoryError(null)
      setHistoryLoading(false)
      setTimelineEntries([])
      setTimelineError(null)
      setTimelineLoading(false)
      setAuditEntries([])
      setAuditError(null)
      setAuditLoading(false)
      setHistoryTab("timeline")
    }
  }, [historyDialogOpen])

  const openContactDrawer = useCallback((data: ContactDrawerData) => {
    if (!data.results?.length) {
      setContactDrawerData(null)
      setContactDrawerOpen(false)
      return
    }
    setContactDrawerData(data)
    setContactDrawerOpen(true)
  }, [])

  const handleContactDrawerOpenChange = useCallback((open: boolean) => {
    setContactDrawerOpen(open)
    if (!open) {
      setContactDrawerData(null)
    }
  }, [])

  useEffect(() => {
    if (prospectosViewMode !== "prospectos") {
      setContactIndicators({})
      return
    }
    if (!currentIds.length) {
      setContactIndicators({})
      return
    }
    const candidateIds = [...currentIds]
    if (selectedIds.length) {
      const selectedSet = new Set(selectedIds)
      for (const id of currentIds) {
        if (!selectedSet.has(id) || candidateIds.includes(id)) {
          continue
        }
        candidateIds.push(id)
      }
    }
    let cancelled = false
    const timerId = setTimeout(() => {
      ;(async () => {
        try {
          const response = await listProspectoContactIndicators(candidateIds)
          if (cancelled) return
          const indicators: Record<string, ProspectoContactIndicators> = {}
          for (const indicator of response.items ?? []) {
            const key = indicator?.prospecto_id
            if (key) {
              indicators[key] = indicator
            }
          }
          setContactIndicators(indicators)
        } catch {
          if (!cancelled) {
            setContactIndicators({})
          }
        }
      })()
    }, PROSPECTOS_METADATA_DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timerId)
    }
  }, [currentIds, prospectosViewMode, selectedIds])
  const selectedCurrentCount = currentIds.reduce((count, id) => count + (selected.has(id) ? 1 : 0), 0)
  const allSelected = currentIds.length > 0 && selectedCurrentCount === currentIds.length
  const someCurrentSelected = selectedCurrentCount > 0 && !allSelected
  const activeQueryGroup = openedQueryScope ?? (filters.queryFilters.length === 1 ? filters.queryFilters[0] : null)
  const allGroupsSelected =
    groupedQueryOptions.length > 0 && groupedQueryOptions.every((group) => selectedGroups.has(group.value))
  const someGroupsSelected =
    !allGroupsSelected && groupedQueryOptions.some((group) => selectedGroups.has(group.value))
  const effectiveTotal = hasMore ? Math.max(total, offset + items.length + 1) : total
  const showingFrom = items.length ? offset + 1 : 0
  const showingTo = items.length ? offset + items.length : 0
  const pageCount = limit ? Math.ceil(effectiveTotal / limit) : 1
  const currentPage = limit ? Math.floor(offset / limit) + 1 : 1
  const activeQueryGroupLabel = activeQueryGroup ? queryLabelMap.get(activeQueryGroup) ?? activeQueryGroup : null

  useEffect(() => {
    setLimitInput(String(limit))
  }, [limit])
  const handleToggleRow = (id: string, checked: boolean) => {
    if (!selectionReady) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) {
        next.add(id)
      } else {
        next.delete(id)
      }
      return next
    })
  }

  const handleToggleAll = (checked: boolean) => {
    if (!selectionReady) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) {
        currentIds.forEach((id) => {
          if (id) next.add(id)
        })
      } else {
        currentIds.forEach((id) => {
          if (id) next.delete(id)
        })
      }
      return next
    })
  }

  const applyLookupUpdates = useCallback(
    (
      updates: Array<{
        prospecto_id: string
        lookup_status?: string | null
        website_lookup_status?: string | null
        email_lookup_status?: string | null
        carrier_type?: string | null
        website_http_status?: number | null
        website_final_url?: string | null
        email_risk_score?: number | null
        email_recommendation?: string | null
      }>,
    ) => {
      if (!updates.length) return
      const updateMap = new Map<string, (typeof updates)[number]>()
      for (const update of updates) {
        updateMap.set(update.prospecto_id, { ...updateMap.get(update.prospecto_id), ...update })
      }
      setItems((prev) =>
        prev.map((item) => {
          const update = updateMap.get(item.id)
          if (!update) return item
          return {
            ...item,
            lookup_status: update.lookup_status ?? item.lookup_status,
            website_lookup_status: update.website_lookup_status ?? item.website_lookup_status,
            email_lookup_status: update.email_lookup_status ?? item.email_lookup_status,
            carrier_type: update.carrier_type === undefined ? item.carrier_type : update.carrier_type,
            website_http_status:
              typeof update.website_http_status === "number" ? update.website_http_status : item.website_http_status,
            website_final_url: update.website_final_url ?? item.website_final_url,
            email_risk_score:
              typeof update.email_risk_score === "number" ? update.email_risk_score : item.email_risk_score,
            email_recommendation: update.email_recommendation ?? item.email_recommendation,
          }
        }),
      )
    },
    [],
  )

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFilters((prev) => ({ ...prev, search: searchInput.trim() }))
  }

  const handleClearFilters = () => {
    setFilters(initialFilters)
    setSearchInput(initialFilters.search)
    setProspectosViewMode("grupos")
    setOpenedQueryScope(null)
    setSelectedGroups(new Set())
  }

  const handleOpenQueryGroup = useCallback((queryValues: string[] | string) => {
    const normalizedValues = (Array.isArray(queryValues) ? queryValues : [queryValues])
      .map((value) => (value || "").trim())
      .filter((value) => value.length > 0)
    const nextValues = normalizedValues.length ? normalizedValues : []
    setOffset(0)
    setOpenedQueryScope(nextValues[0] ?? null)
    setFilters((prev) => ({
      ...prev,
      queryFilters: nextValues,
    }))
    setProspectosViewMode("prospectos")
  }, [])

  const handleBackToQueryGroups = useCallback(() => {
    setOffset(0)
    setOpenedQueryScope(null)
    setFilters((prev) => ({ ...prev, queryFilters: [] }))
    setProspectosViewMode("grupos")
  }, [])

  const handleToggleGroup = useCallback((queryValue: string, enabled: boolean) => {
    setSelectedGroups((prev) => {
      const next = new Set(prev)
      if (enabled) {
        next.add(queryValue)
      } else {
        next.delete(queryValue)
      }
      return next
    })
  }, [])

  const handleToggleAllGroups = useCallback(
    (enabled: boolean) => {
      if (!groupedQueryOptions.length) {
        setSelectedGroups(new Set())
        return
      }
      if (enabled) {
        setSelectedGroups(new Set(groupedQueryOptions.map((group) => group.value)))
        return
      }
      setSelectedGroups(new Set())
    },
    [groupedQueryOptions]
  )

  const handleContactFilterToggle = (value: ContactPresenceFilter, enabled: boolean) => {
    setFilters((prev) => {
      const next = new Set(prev.contactFilters)
      if (enabled) {
        const opposite = CONTACT_FILTER_OPPOSITES[value]
        if (opposite) {
          next.delete(opposite)
        }
        next.add(value)
      } else {
        next.delete(value)
      }
      return {
        ...prev,
        contactFilters: normalizeContactFiltersSelection(next),
      }
    })
  }

  const handleQueryFilterToggle = (values: string[], enabled: boolean) => {
    if (openedQueryScope) return
    setFilters((prev) => {
      const next = new Set(prev.queryFilters)
      for (const value of values) {
        if (enabled) {
          next.add(value)
        } else {
          next.delete(value)
        }
      }
      return {
        ...prev,
        queryFilters: orderSelectedByOptions(
          next,
          queryOptions.map((option) => option.value)
        ),
      }
    })
    setProspectosViewMode("prospectos")
  }

  const handleActividadFilterToggle = (value: string, enabled: boolean) => {
    setFilters((prev) => {
      const next = new Set(prev.actividadFilters)
      if (enabled) {
        next.add(value)
      } else {
        next.delete(value)
      }
      return {
        ...prev,
        actividadFilters: orderSelectedByOptions(next, activityOptions),
      }
    })
  }

  const handleLimitCommit = useCallback(
    (rawValue: string) => {
      const parsed = Number.parseInt(rawValue, 10)
      if (Number.isNaN(parsed) || parsed < 1) {
        setLimitInput(String(limit))
        return
      }
      const normalized = Math.min(500, parsed)
      setLimitInput(String(normalized))
      if (normalized !== limit) {
        setOffset(0)
        setLimit(normalized)
      }
    },
    [limit]
  )

  const renderProspectosPaginationControls = () => (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <span className="text-xs">Filas:</span>
        <Input
          type="number"
          min={1}
          max={500}
          step={1}
          className="h-8 w-24"
          value={limitInput}
          onChange={(event) => setLimitInput(event.target.value)}
          onBlur={(event) => handleLimitCommit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              handleLimitCommit(event.currentTarget.value)
            }
          }}
        />
      </div>
      <div className="text-xs text-muted-foreground">
        Página {currentPage} de {Math.max(pageCount, 1)}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchProspectos(Math.max(0, offset - limit))}
          disabled={loading || offset === 0}
        >
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void fetchProspectos(offset + limit)}
          disabled={loading || !hasMore}
        >
          Siguiente
        </Button>
      </div>
    </div>
  )

  const handleVerify = useCallback(async () => {
    if (!selectedIds.length) return
    setAction("lookup")
    setBanner(null)
    setVerificationDialog({
      open: true,
      status: "loading",
      title: "Procesando solicitud",
      message: `Procesando ${selectedIds.length} prospectos...`,
    })
    try {
      const response = await verificarProspectos({
        prospecto_ids: selectedIds,
        reintentar: true,
      })
      applyLookupUpdates(response.detalles ?? [])
      setVerificationDialog({
        open: true,
        status: "success",
        title: "Operación completada",
        message: `Verificación de teléfonos: se actualizaron ${response.procesados} prospectos.`,
      })
      await fetchProspectos(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo verificar los teléfonos."
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message,
      })
    } finally {
      setAction(null)
    }
  }, [applyLookupUpdates, fetchProspectos, offset, refreshProspectosSummaries, selectedIds])

  const handleVerifyEmails = useCallback(async () => {
    if (!selectedIds.length) return
    setAction("email_lookup")
    setBanner(null)
    setVerificationDialog({
      open: true,
      status: "loading",
      title: "Procesando solicitud",
      message: `Procesando ${selectedIds.length} prospectos...`,
    })
    try {
      const response = await verificarCorreosProspectos({
        prospecto_ids: selectedIds,
        reintentar: true,
        check_smtp: true,
      })
      applyLookupUpdates(
        (response.detalles ?? []).map((item) => ({
          prospecto_id: item.prospecto_id,
          email_lookup_status: item.email_lookup_status ?? null,
          email_risk_score: item.email_risk_score ?? null,
          email_recommendation: item.email_recommendation ?? null,
        })),
      )
      setVerificationDialog({
        open: true,
        status: "success",
        title: "Operación completada",
        message: `Validación de correos: se validaron ${response.procesados} registros.`,
      })
      await fetchProspectos(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudieron validar los correos."
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message,
      })
    } finally {
      setAction(null)
    }
  }, [applyLookupUpdates, fetchProspectos, offset, refreshProspectosSummaries, selectedIds])

  const handleVerifyWebsites = useCallback(async () => {
    if (!selectedIds.length) return
    setAction("website_lookup")
    setBanner(null)
    setVerificationDialog({
      open: true,
      status: "loading",
      title: "Procesando solicitud",
      message: `Procesando ${selectedIds.length} prospectos...`,
    })
    try {
      const response = await verificarSitiosWebProspectos({
        prospecto_ids: selectedIds,
        reintentar: true,
      })
      applyLookupUpdates(
        (response.detalles ?? []).map((item) => ({
          prospecto_id: item.prospecto_id,
          website_lookup_status: item.website_lookup_status ?? null,
          website_http_status: item.website_http_status ?? null,
          website_final_url: item.website_final_url ?? null,
        })),
      )
      setVerificationDialog({
        open: true,
        status: "success",
        title: "Operación completada",
        message: `Verificación de sitios web: se validaron ${response.procesados} registros.`,
      })
      await fetchProspectos(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudieron validar los sitios web."
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message,
      })
    } finally {
      setAction(null)
    }
  }, [applyLookupUpdates, fetchProspectos, offset, refreshProspectosSummaries, selectedIds])

  const fullValidationIds = useMemo(() => currentIds.filter((id) => selected.has(id)), [currentIds, selected])

  const handleVerifyFull = useCallback(async () => {
    if (!fullValidationIds.length) return
    setAction("full_lookup")
    setBanner(null)
    setVerificationDialog({
      open: true,
      status: "loading",
      title: "Procesando solicitud",
      message: `Procesando ${fullValidationIds.length} prospectos...`,
    })
    try {
      const response = await verificarCompletoProspectos({
        prospecto_ids: fullValidationIds,
        reintentar: true,
        check_smtp: true,
      })
      await fetchProspectos(offset)
      applyLookupUpdates(
        [
          ...(response.telefonos?.detalles ?? []).map((item) => ({
            prospecto_id: item.prospecto_id,
            lookup_status: item.lookup_status ?? null,
            carrier_type: item.carrier_type ?? null,
          })),
          ...(response.sitios_web?.detalles ?? []).map((item) => ({
            prospecto_id: item.prospecto_id,
            website_lookup_status: item.website_lookup_status ?? null,
            website_http_status: item.website_http_status ?? null,
            website_final_url: item.website_final_url ?? null,
          })),
          ...(response.correos?.detalles ?? []).map((item) => ({
            prospecto_id: item.prospecto_id,
            email_lookup_status: item.email_lookup_status ?? null,
            email_risk_score: item.email_risk_score ?? null,
            email_recommendation: item.email_recommendation ?? null,
          })),
        ],
      )
      const phoneById = new Map(response.telefonos?.detalles.map((item) => [item.prospecto_id, item]))
      const emailById = new Map(response.correos?.detalles.map((item) => [item.prospecto_id, item]))
      const prospectById = new Map(items.map((item) => [item.id, item]))
      const results = fullValidationIds.map((id) => {
        const prospect = prospectById.get(id)
        const phone = phoneById.get(id)
        const fullName = [prospect?.nombre?.trim(), prospect?.primer_apellido?.trim()].filter(Boolean).join(" ")
        return {
          id,
          name: fullName || prospect?.display_name || prospect?.nombre_comercial || prospect?.titulo || id,
          phoneStatus: phone?.lookup_status,
          carrierType: phone?.carrier_type,
          emailStatus: emailById.get(id)?.email_lookup_status,
        }
      })
      const phones = response.telefonos?.procesados ?? 0
      const websites = response.sitios_web?.procesados ?? 0
      const emails = response.correos?.procesados ?? 0
      const prefix = response.parcial ? "Validación parcial." : "Validación completa."
      setVerificationDialog({
        open: true,
        status: response.parcial ? "error" : "success",
        title: response.parcial ? "Operación con error" : "Operación completada",
        message: `${prefix} Teléfonos: ${phones}, Sitios: ${websites}, Correos: ${emails}.`,
        results,
      })
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo ejecutar la validación completa."
      setVerificationDialog({
        open: true,
        status: "error",
        title: "Operación con error",
        message,
      })
    } finally {
      setAction(null)
    }
  }, [applyLookupUpdates, fetchProspectos, items, offset, refreshProspectosSummaries, fullValidationIds])

  const loadCampaignFilterOptions = useCallback(async () => {
    setCampaignFilterLoading(true)
    try {
      const campaigns = await listCrmCampaigns()
      const ordered = (Array.isArray(campaigns) ? campaigns : [])
        .map((campaign) => {
          const canalRaw = typeof campaign.canal === "string" ? campaign.canal.toLowerCase().trim() : ""
          const canal: CampaignOption["canal"] =
            canalRaw === "correo" || canalRaw === "whatsapp" || canalRaw === "llamada" ? canalRaw : null
          return {
            id: campaign.id,
            nombre: campaign.nombre?.trim() || "Campaña",
            canal,
          }
        })
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }))
      setCampaignFilterOptions(ordered)
      setFilters((prev) => {
        if (!prev.campanaId) return prev
        return ordered.some((item) => item.id === prev.campanaId) ? prev : { ...prev, campanaId: "" }
      })
    } catch {
      setCampaignFilterOptions([])
      setFilters((prev) => ({ ...prev, campanaId: "" }))
    } finally {
      setCampaignFilterLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCampaignFilterOptions()
  }, [loadCampaignFilterOptions])

  useEffect(() => {
    let cancelled = false
    const campanaId = filters.campanaId.trim()
    if (!campanaId) {
      setTemplateFilterOptions([])
      setTemplateFilterLoading(false)
      setFilters((prev) => (prev.plantillaId ? { ...prev, plantillaId: "" } : prev))
      return () => {
        cancelled = true
      }
    }

    setTemplateFilterLoading(true)
    void listContactoTemplates({ campana_id: campanaId })
      .then((response) => {
        if (cancelled) return
        const options = (response.items ?? [])
          .filter((item) => item?.id && !item.id.startsWith("runtime:"))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }))
        setTemplateFilterOptions(options)
        setFilters((prev) =>
          prev.plantillaId && options.some((item) => item.id === prev.plantillaId)
            ? prev
            : { ...prev, plantillaId: "" }
        )
      })
      .catch(() => {
        if (cancelled) return
        setTemplateFilterOptions([])
        setFilters((prev) => ({ ...prev, plantillaId: "" }))
      })
      .finally(() => {
        if (!cancelled) setTemplateFilterLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [filters.campanaId])

  const handlePlannerOpen = useCallback(() => {
    setPlannerCampaignId("")
    setPlannerScheduleDate("")
    setPlannerScheduleTime("10:00")
    setPlannerScheduleMode("ahora")
    setPlannerSeparationSeconds("5")
    setPlannerBatchSize("")
    setPlannerBatchIntervalMinutes("")
    setPlannerTemplates([])
    setPlannerTemplateSelection({ correo: [], whatsapp: [], llamada: [] })
    setPlannerError(null)
    setPlannerEmailCapacity(null)
    setPlannerOpen(true)
  }, [])

  const fetchPlannerCampaignOptions = useCallback(async () => {
    setPlannerCampaignsLoading(true)
    try {
      const campaigns = await listCrmCampaigns()
      const ordered = (Array.isArray(campaigns) ? campaigns : [])
        .map((campaign) => {
          const canalRaw = typeof campaign.canal === "string" ? campaign.canal.toLowerCase().trim() : ""
          const canal: CampaignOption["canal"] =
            canalRaw === "correo" || canalRaw === "whatsapp" || canalRaw === "llamada" ? canalRaw : null
          return {
            id: campaign.id,
            nombre: campaign.nombre?.trim() || "Campaña",
            canal,
          }
        })
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }))
      setPlannerCampaignOptions(ordered)
      setPlannerCampaignId((prev) => (prev && ordered.some((item) => item.id === prev) ? prev : ordered[0]?.id ?? ""))
    } catch (err) {
      setPlannerCampaignOptions([])
      const message = err instanceof Error ? err.message : "No se pudieron cargar las campañas."
      setPlannerError(message)
    } finally {
      setPlannerCampaignsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!plannerOpen) return
    void fetchPlannerCampaignOptions()
  }, [fetchPlannerCampaignOptions, plannerOpen])

  useEffect(() => {
    if (!plannerOpen) return
    if (selectedPlannerCanal !== "correo") {
      setPlannerEmailCapacity(null)
      setPlannerEmailCapacityLoading(false)
      return
    }
    let cancelled = false
    const loadEmailCapacity = async () => {
      setPlannerEmailCapacityLoading(true)
      try {
        const response = await getEmailCapacity()
        if (!cancelled) {
          setPlannerEmailCapacity(response)
        }
      } catch {
        if (!cancelled) {
          setPlannerEmailCapacity(null)
        }
      } finally {
        if (!cancelled) {
          setPlannerEmailCapacityLoading(false)
        }
      }
    }
    void loadEmailCapacity()
    return () => {
      cancelled = true
    }
  }, [plannerOpen, selectedPlannerCanal])

  const fetchPlannerTemplates = useCallback(async (campanaId: string) => {
    setPlannerTemplatesLoading(true)
    try {
      const response = await listContactoTemplates({ campana_id: campanaId, approvedWhatsAppOnly: true })
      const items = (response.items ?? []) as ContactoTemplate[]
      setPlannerTemplates(items)
      const byCanal = (canal: "correo" | "whatsapp" | "llamada") =>
        items.filter((item) => item.canal === canal).map((item) => item.id)
      setPlannerTemplateSelection({
        correo: byCanal("correo").slice(0, 1),
        whatsapp: byCanal("whatsapp").slice(0, 1),
        llamada: byCanal("llamada").slice(0, 1),
      })
    } catch (err) {
      setPlannerTemplates([])
      setPlannerTemplateSelection({ correo: [], whatsapp: [], llamada: [] })
      const message = err instanceof Error ? err.message : "No se pudieron cargar las plantillas de la campaña."
      setPlannerError(message)
    } finally {
      setPlannerTemplatesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!plannerOpen || !plannerCampaignId) return
    void fetchPlannerTemplates(plannerCampaignId)
  }, [fetchPlannerTemplates, plannerCampaignId, plannerOpen])

  const handlePlannerOpenChange = useCallback(
    (open: boolean) => {
      setPlannerOpen(open)
      if (!open) {
        setPlannerError(null)
        setPlannerCampaignId("")
        setPlannerScheduleDate("")
        setPlannerScheduleTime("10:00")
        setPlannerScheduleMode("ahora")
        setPlannerSeparationSeconds("5")
        setPlannerBatchSize("")
        setPlannerBatchIntervalMinutes("")
        setPlannerTemplates([])
        setPlannerTemplateSelection({ correo: [], whatsapp: [], llamada: [] })
        setPlannerEmailCapacity(null)
      }
    },
    []
  )

  const handlePlannerContinue = useCallback(async () => {
    setPlannerError(null)
    if (!selectionReady) {
      setPlannerError("Espera a que se carguen los prospectos del filtro actual.")
      return
    }
    if (!selectedCount) {
      setPlannerError("Selecciona al menos un prospecto.")
      return
    }
    if (!plannerCampaignId) {
      setPlannerError("Selecciona una campaña.")
      return
    }
    if (!selectedPlannerCanal) {
      setPlannerError("La campaña seleccionada no tiene un canal válido.")
      return
    }
    if (plannerEmailCapacityBlocked) {
      setPlannerError("No hay capacidad disponible para programar este lote de correo en el periodo actual.")
      return
    }
    const separacion = Number.parseInt(plannerSeparationSeconds || "5", 10)
    if (Number.isNaN(separacion) || separacion < 5 || separacion > 3600) {
      setPlannerError("La separación debe estar entre 5 y 3600 segundos.")
      return
    }
    const enviosPorLote = plannerBatchSize.trim() ? Number.parseInt(plannerBatchSize, 10) : selectedCount
    const intervaloMinutos = plannerBatchIntervalMinutes.trim()
      ? Number.parseInt(plannerBatchIntervalMinutes, 10)
      : 0
    if (Number.isNaN(enviosPorLote) || enviosPorLote < 1 || enviosPorLote > selectedCount) {
      setPlannerError("El tamaño de cada lote debe estar entre 1 y el total seleccionado.")
      return
    }
    if (plannerBatchSize.trim() && (Number.isNaN(intervaloMinutos) || intervaloMinutos <= 0)) {
      setPlannerError("Captura el intervalo entre lotes en minutos.")
      return
    }
    const intervaloEntreLotes = intervaloMinutos * 60
    if (plannerBatchSize.trim() && intervaloEntreLotes < (enviosPorLote - 1) * separacion) {
      setPlannerError(
        `El intervalo entre lotes debe ser de al menos ${Math.ceil(((enviosPorLote - 1) * separacion) / 60)} minutos para evitar solapamientos.`
      )
      return
    }
    setPlannerExecuting(true)
    const requestIdempotencyKey =
      (plannerIdempotencyKeyRef.current ??=
        globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`)
    try {
      const templates = plannerTemplates
      const scheduleValue =
        plannerScheduleMode === "programado" && plannerScheduleDate
          ? new Date(`${plannerScheduleDate}T${plannerScheduleTime || "00:00"}`).toISOString()
          : undefined
      const buildCanalPayload = (
        canal: "correo" | "whatsapp" | "llamada",
        template: ContactoTemplate
      ): ProspeccionCanalConfigInput => {
        const entry: ProspeccionCanalConfigInput = {
          canal,
          template_id: template.id,
        }
        if (canal === "correo") {
          if (template.asunto) entry.subject = template.asunto
          if (template.cuerpo_texto) entry.body = template.cuerpo_texto
          if (template.cuerpo_html) entry.body_html = template.cuerpo_html
        }
        if (canal === "whatsapp") {
          if (template.cuerpo_texto) entry.body = template.cuerpo_texto
        }
        if (canal === "llamada") {
          entry.message = template.cuerpo_texto?.trim() || template.descripcion?.trim() || ""
        }
        if (scheduleValue) {
          entry.programado_en = scheduleValue
        }
        return entry
      }

      const canal = selectedPlannerCanal
      const selectedTemplateIds = plannerTemplateSelection[canal] ?? []
      if (!selectedTemplateIds.length) {
        setPlannerError("Selecciona una plantilla para el canal de la campaña.")
        return
      }
      const nameMap = new Map(items.map((item) => [item.id, item.display_name]))
      const canalTemplates = selectedTemplateIds.includes(PLANNER_ALL_TEMPLATES_VALUE)
        ? templates.filter((item) => item.canal === canal)
        : templates.filter((item) => item.canal === canal && selectedTemplateIds.includes(item.id))
      if (!canalTemplates.length) {
        setPlannerError("Selecciona una plantilla válida para continuar.")
        return
      }

      const template = canalTemplates[0]
      const canalPayload = buildCanalPayload(canal, template)
      if (canalTemplates.length > 1) canalPayload.template_ids = canalTemplates.map((item) => item.id)
      const response = await contactarProspectos({
        prospecto_ids: selectedIds,
        campana_id: plannerCampaignId,
        ...(filters.geoEstado || filters.geoMunicipio
          ? { filtros: { geo_estado: filters.geoEstado || undefined, geo_municipio: filters.geoMunicipio || undefined } }
          : {}),
        canales: [canalPayload],
        separacion_segundos: separacion,
        ...(plannerBatchSize.trim()
          ? {
              envios_por_lote: enviosPorLote,
              intervalo_entre_lotes_segundos: intervaloEntreLotes,
            }
          : {}),
      }, requestIdempotencyKey)
      const enrichedResults = (response.contactos ?? []).map((resumen) => ({
        ...resumen,
        display_name: nameMap.get(resumen.prospecto_id) ?? resumen.display_name ?? null,
      }))
      if (enrichedResults.length) {
        openContactDrawer({
          batchId: response.batch_id ?? null,
          results: enrichedResults,
          omitidos: response.omitidos,
        })
      }
      setBanner({
        type: "success",
        message: response.batch_id
          ? `Campaña en cola: ${selectedCount.toLocaleString("es-MX")} prospectos conservan su lote y se procesarán paso a paso. El panel mostrará el avance real.`
          : "Lote ejecutado.",
      })
      handlePlannerOpenChange(false)
      await fetchProspectos(offset)
      void fetchRecentBatches()
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo ejecutar el lote."
      setPlannerError(message.includes("prospectos_fuera_de_seleccion_geografica")
        ? "La selección incluye prospectos fuera del estado o municipio indicado. Vuelve a seleccionar los destinatarios."
        : message)
    } finally {
      setPlannerExecuting(false)
      plannerIdempotencyKeyRef.current = null
    }
  }, [
    fetchProspectos,
    fetchRecentBatches,
    refreshProspectosSummaries,
    handlePlannerOpenChange,
    items,
    offset,
    openContactDrawer,
    plannerCampaignId,
    plannerScheduleDate,
    plannerScheduleMode,
    plannerScheduleTime,
    selectedPlannerCanal,
    plannerTemplateSelection,
    plannerTemplates,
    plannerSeparationSeconds,
    plannerBatchSize,
    plannerBatchIntervalMinutes,
    selectedCount,
    selectedIds,
    selectionReady,
    filters.geoEstado,
    filters.geoMunicipio,
    plannerEmailCapacityBlocked,
  ])

  const openPlannerDatePicker = useCallback(() => {
    const input = plannerDateInputRef.current
    if (!input) return
    // Chromium supports showPicker; fallback keeps compatibility on Firefox.
    const pickerInput = input as HTMLInputElement & { showPicker?: () => void }
    if (typeof pickerInput.showPicker === "function") {
      pickerInput.showPicker()
      return
    }
    input.focus()
    input.click()
  }, [])

  const handleOpenConvertDialog = useCallback((prospecto: ProspectoItem) => {
    if (!prospecto.id) return
    const metadataRecord = isRecord(prospecto.metadata) ? prospecto.metadata : {}
    const rawStage = typeof metadataRecord["stage"] === "string" ? metadataRecord["stage"] : null
    const stageValue =
      rawStage && stageOptions.some((option) => option.value === rawStage)
        ? (rawStage as ProspeccionStage)
        : "evaluate"
    setConvertProspect(prospecto)
    let canal: ProspeccionCanal = "otro"
    const emailValue = prospecto.correo_principal || prospecto.correo_secundario || prospecto.email || ""
    const phoneValue =
      prospecto.telefono_principal_e164 ||
      prospecto.telefono_movil_1_e164 ||
      prospecto.phone_e164 ||
      prospecto.phone ||
      ""
    if (emailValue) {
      canal = "correo"
    } else if (prospecto.whatsapp_permitido) {
      canal = "whatsapp"
    } else if (phoneValue) {
      canal = "llamada"
    }
    const personName = composeProspectoDisplayName({
      nombre: prospecto.nombre ?? undefined,
      primerApellido: prospecto.primer_apellido ?? undefined,
      segundoApellido: prospecto.segundo_apellido ?? undefined,
    })
    setConvertForm({
      nombre: personName || prospecto.display_name || "",
      correo: emailValue,
      telefono: phoneValue,
      telefonoTipoLinea: "",
      telefonoExtension: "",
      company: prospecto.nombre_comercial ?? prospecto.segmento ?? prospecto.display_name ?? "",
      notas: "",
      stage: stageValue,
      canal,
    })
    setConvertError(null)
    setConvertDialogOpen(true)
  }, [])

  const handlePromoteFromDrawer = useCallback(
    (result: ProspeccionContactResult) => {
      const existing = items.find((item) => item.id === result.prospecto_id)
      if (existing) {
        handleOpenConvertDialog(existing)
        return
      }
      const pseudo: ProspectoItem = {
        id: result.prospecto_id,
        display_name: result.display_name ?? result.prospecto_id,
        actividad: null,
        phone: result.telefono ?? null,
        phone_e164: result.telefono ?? null,
        email: result.email ?? null,
        website: null,
        address: null,
        fuente: "usuario",
        fuente_busqueda: null,
        segmento: result.segmento ?? null,
        lookup_status: null,
        whatsapp_permitido: null,
        llamada_permitida: null,
        carrier_type: null,
        rating: null,
        distancia_m: null,
        metadata: result.stage ? { stage: result.stage } : {},
      }
      handleOpenConvertDialog(pseudo)
    },
    [handleOpenConvertDialog, items]
  )

  const handleConvertSubmit = useCallback(async () => {
    if (!convertProspect?.id) return
    const payload: ConvertirProspectoPayload = {}
    const assign = (value: string, key: string) => {
      const trimmed = value.trim()
      if (trimmed) {
        ;(payload as Record<string, string>)[key] = trimmed
      }
    }
    assign(convertForm.nombre, "nombre")
    assign(convertForm.correo, "correo_principal")
    assign(convertForm.correo, "correo")
    assign(convertForm.telefono, "telefono_principal_e164")
    assign(convertForm.telefono, "telefono")
    assign(convertForm.telefonoTipoLinea, "telefono_principal_tipo_linea")
    assign(convertForm.telefonoExtension, "telefono_principal_extension")
    assign(convertForm.company, "company_name")
    assign(convertForm.notas, "notas")
    assign(convertProspect.website ?? "", "website")
    assign(convertProspect.segmento ?? "", "segmento")
    assign(convertProspect.actividad ?? "", "actividad")
    if (convertForm.stage) {
      payload.stage = convertForm.stage
    }
    if (convertForm.canal) {
      payload.canal_origen = convertForm.canal
    }

    setConvertSubmitting(true)
    setConvertError(null)
    try {
      await convertirProspectoAContacto(convertProspect.id, payload)
      setBanner({
        type: "success",
        message: `${convertForm.nombre || convertProspect.display_name || "El prospecto"} fue convertido a contacto.`,
      })
      setConvertDialogOpen(false)
      await fetchProspectos(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo convertir el prospecto."
      setConvertError(message)
    } finally {
      setConvertSubmitting(false)
    }
  }, [convertForm, convertProspect, fetchProspectos, offset, refreshProspectosSummaries])

  const handleOpenCreateDialog = () => {
    setFormMode("create")
    setFormValues(initialProspectoForm)
    setMetadataBase({})
    setFormDialogOpen(true)
  }

  const handleOpenEditDialog = (prospecto: ProspectoItem) => {
    if (!prospecto.id) return
    const metadataRecord = isRecord(prospecto.metadata) ? { ...prospecto.metadata } : {}
    setFormMode("edit")
    setEditingId(prospecto.id)
    setEditingDisplayNameBase(prospecto.display_name ?? "")
    setMetadataBase(metadataRecord)
    const notaValue = metadataRecord["notas"]
    setFormValues({
      displayName: prospecto.display_name ?? "",
      nombreComercial: prospecto.nombre_comercial ?? "",
      titulo: prospecto.titulo ?? "",
      nombre: prospecto.nombre ?? "",
      primerApellido: prospecto.primer_apellido ?? "",
      segundoApellido: prospecto.segundo_apellido ?? "",
      actividad: prospecto.actividad ?? "",
      phone:
        prospecto.telefono_principal_e164 ||
        prospecto.telefono_movil_1_e164 ||
        prospecto.phone_e164 ||
        prospecto.phone ||
        "",
      email: prospecto.correo_principal || prospecto.correo_secundario || prospecto.email || "",
      website: prospecto.website ?? "",
      address: prospecto.address ?? "",
      segmento: prospecto.segmento ?? "",
      notas: typeof notaValue === "string" ? notaValue : "",
    })
    setFormDialogOpen(true)
  }

  const handleOpenDeleteDialog = (prospecto: ProspectoItem) => {
    if (!prospecto.id) return
    setDeleteTarget(prospecto)
    setDeleteDialogOpen(true)
  }

  const handleOpenHistoryDialog = async (prospecto: ProspectoItem) => {
    if (!prospecto.id) return
    setHistoryProspect(prospecto)
    setHistoryDialogOpen(true)
    setHistoryTab("timeline")
    setHistoryLoading(true)
    setHistoryError(null)
    setTimelineLoading(true)
    setTimelineError(null)
    setAuditLoading(true)
    setAuditError(null)
    const [contactResult, auditResult, timelineResult] = await Promise.allSettled([
      listContactoEnviosPorProspecto(prospecto.id, { limit: 50 }),
      listProspectoAudit(prospecto.id, { limit: 100 }),
      listContactoLogs({ prospecto_id: prospecto.id, limit: 100, order: "antiguo" }),
    ])
    if (contactResult.status === "fulfilled") {
      setHistoryEntries(contactResult.value.items ?? [])
    } else {
      const reason = contactResult.reason
      const message = reason instanceof Error ? reason.message : "No se pudo cargar el historial."
      setHistoryError(message)
      setHistoryEntries([])
    }
    if (auditResult.status === "fulfilled") {
      setAuditEntries(auditResult.value.items ?? [])
    } else {
      const reason = auditResult.reason
      const message = reason instanceof Error ? reason.message : "No se pudo obtener la bitácora."
      setAuditError(message)
      setAuditEntries([])
    }
    if (timelineResult.status === "fulfilled") {
      setTimelineEntries(timelineResult.value.items ?? [])
    } else {
      const reason = timelineResult.reason
      const message = reason instanceof Error ? reason.message : "No se pudo cargar el timeline."
      setTimelineError(message)
      setTimelineEntries([])
    }
    setHistoryLoading(false)
    setAuditLoading(false)
    setTimelineLoading(false)
  }

  const handleFormSubmit = useCallback(async () => {
    const displayName = formValues.displayName.trim()
    const nombreComercial = formValues.nombreComercial.trim()
    const nombre = formValues.nombre.trim()
    const primerApellido = formValues.primerApellido.trim()
    const segundoApellido = formValues.segundoApellido.trim()
    if (!displayName && !nombreComercial && !nombre && !primerApellido && !segundoApellido) {
      setFormError("Debes capturar al menos un nombre visible, empresa o nombre de persona.")
      return
    }
    const derivedDisplayName = composeProspectoDisplayName({
      displayName,
      nombreComercial,
      nombre,
      primerApellido,
      segundoApellido,
    })
    const payload: Record<string, unknown> = {}
    if (formMode === "create") {
      if (displayName) {
        payload.display_name = displayName
      } else if (nombreComercial) {
        payload.display_name = derivedDisplayName
      }
    } else if (displayName && displayName !== editingDisplayNameBase.trim()) {
      payload.display_name = displayName
    }
    const assignField = (value: string, key: string) => {
      const trimmed = value.trim()
      if (trimmed) {
        payload[key] = trimmed
      } else if (formMode === "edit") {
        payload[key] = null
      }
    }
    assignField(formValues.actividad, "actividad")
    assignField(formValues.phone, "phone")
    assignField(formValues.email, "email")
    assignField(formValues.website, "website")
    assignField(formValues.address, "address")
    assignField(formValues.segmento, "segmento")
    assignField(formValues.nombreComercial, "nombre_comercial")
    assignField(formValues.titulo, "titulo")
    assignField(formValues.nombre, "nombre")
    assignField(formValues.primerApellido, "primer_apellido")
    assignField(formValues.segundoApellido, "segundo_apellido")

    const notasValue = formValues.notas.trim()
    if (formMode === "create") {
      if (notasValue) {
        payload.metadata = { notas: notasValue }
      }
    } else {
      const baseMetadata: Record<string, unknown> = { ...metadataBase }
      const previousValue = baseMetadata["notas"]
      const previousNotas = typeof previousValue === "string" ? previousValue : ""
      if (notasValue !== previousNotas) {
        if (notasValue) {
          baseMetadata["notas"] = notasValue
        } else if ("notas" in baseMetadata) {
          delete baseMetadata["notas"]
        }
        payload.metadata = baseMetadata
      }
    }

    setFormSubmitting(true)
    setFormError(null)
    try {
      if (formMode === "create") {
        await crearProspectoManual(payload as ProspectoManualInput)
        setBanner({
          type: "success",
          message: "Se creó el prospecto manual.",
        })
        await refreshProspectosAndMetadata(0)
      } else {
        if (!editingId) {
          throw new Error("prospecto_missing_id")
        }
        const response = await actualizarProspecto(editingId, payload)
        if (response?.prospecto) {
          setItems((prev) => prev.map((item) => (item.id === response.prospecto.id ? response.prospecto : item)))
        }
        setBanner({
          type: "success",
          message: "Se actualizó el prospecto.",
        })
        await refreshProspectosAndMetadata(offset)
      }
      setFormDialogOpen(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo guardar el prospecto."
      setFormError(message)
    } finally {
      setFormSubmitting(false)
    }
  }, [refreshProspectosAndMetadata, formMode, formValues, metadataBase, editingId, offset, editingDisplayNameBase])

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget?.id) return
    setDeleteLoading(true)
    setDeleteError(null)
    try {
      const response = await eliminarProspecto(deleteTarget.id)
      const deletedId = response.prospecto_id ?? deleteTarget.id
      const removedCount = items.some((item) => item.id === deletedId) ? 1 : 0
      const nextItems = items.filter((item) => item.id !== deletedId)
      setItems(nextItems)
      setSelected((prev) => {
        if (!prev.has(deletedId)) return prev
        const next = new Set(prev)
        next.delete(deletedId)
        return next
      })
      const nextTotal = Math.max(0, total - removedCount)
      if (removedCount) setTotal(nextTotal)
      if (nextItems.length < limit && offset + nextItems.length < nextTotal) {
        void appendProspectos(offset + nextItems.length, limit - nextItems.length)
      }
      setBanner({
        type: "success",
        message: `${deleteTarget.display_name ?? "El prospecto"} fue eliminado.`,
      })
      setDeleteDialogOpen(false)
      await refreshProspectosAndMetadata(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo eliminar el prospecto."
      setDeleteError(message)
    } finally {
      setDeleteLoading(false)
    }
  }, [appendProspectos, deleteTarget, items, limit, offset, refreshProspectosAndMetadata, refreshProspectosSummaries, total])

  const handleBulkDeleteConfirm = useCallback(async () => {
    if (!selectedIds.length) return
    setBulkDeleteLoading(true)
    setBulkDeleteError(null)
    try {
      const response = await eliminarProspectos(selectedIds)
      const deletedIds = response.prospecto_ids ?? selectedIds
      const deletedSet = new Set(deletedIds)
      const removedCount = items.reduce((acc, item) => (item.id && deletedSet.has(item.id) ? acc + 1 : acc), 0)
      const nextItems = items.filter((item) => !item.id || !deletedSet.has(item.id))
      setItems(nextItems)
      setSelected((prev) => {
        if (!prev.size) return prev
        const next = new Set(prev)
        deletedSet.forEach((id) => next.delete(id))
        return next
      })
      const nextTotal = Math.max(0, total - removedCount)
      if (removedCount) setTotal(nextTotal)
      if (nextItems.length < limit && offset + nextItems.length < nextTotal) {
        void appendProspectos(offset + nextItems.length, limit - nextItems.length)
      }
      setBanner({
        type: "success",
        message: `Se eliminaron ${selectedIds.length} prospecto${selectedIds.length === 1 ? "" : "s"}.`,
      })
      setBulkDeleteDialogOpen(false)
      await refreshProspectosAndMetadata(offset)
      refreshProspectosSummaries()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudieron eliminar los prospectos."
      setBulkDeleteError(message)
    } finally {
      setBulkDeleteLoading(false)
    }
  }, [appendProspectos, items, limit, offset, refreshProspectosAndMetadata, refreshProspectosSummaries, selectedIds, total])

  const handleGroupDeleteConfirm = useCallback(async () => {
    if (!selectedGroupQueryValues.length) return
    setGroupDeleteLoading(true)
    setGroupDeleteError(null)
    try {
      const response = await eliminarGruposProspectos(selectedGroupQueryValues)
      const deletedTotal = typeof response.total === "number" ? response.total : 0
      setSelectedGroups(new Set())
      setOpenedQueryScope(null)
      setProspectosViewMode("grupos")
      setOffset(0)
      await refreshProspectosAndMetadata(0)
      refreshProspectosSummaries()
      setBanner({
        type: "success",
        message: `Se eliminaron ${deletedTotal.toLocaleString("es-MX")} prospecto${deletedTotal === 1 ? "" : "s"} de ${selectedGroupValues.length} grupo${selectedGroupValues.length === 1 ? "" : "s"}.`,
      })
      setGroupDeleteDialogOpen(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudieron eliminar los grupos seleccionados."
      setGroupDeleteError(message)
    } finally {
      setGroupDeleteLoading(false)
    }
  }, [refreshProspectosAndMetadata, refreshProspectosSummaries, selectedGroupQueryValues, selectedGroupValues])

  if (!mounted) {
    return null
  }

  return (
    <div className="space-y-4">
      {banner ? (
        <div
          className={cn(
            "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
            banner.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          )}
        >
          {banner.type === "success" ? (
            <IconCircleCheck className="mt-0.5 size-4 shrink-0" />
          ) : (
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="flex-1">{banner.message}</div>
          <Button variant="ghost" size="sm" onClick={() => setBanner(null)}>
            Ocultar
          </Button>
        </div>
      ) : null}

      <ProspectosValidationSummary summary={validationSummary} loading={validationSummaryLoading} />
      <ProspectosRecentBatches
        batches={recentBatches}
        loading={recentBatchLoading}
        error={recentBatchError}
        onRefresh={() => void fetchRecentBatches()}
      />

      <section className="rounded-lg border bg-muted/25 p-4 shadow-sm sm:p-6">
        <h2 className="mb-4 text-base font-semibold">Filtros</h2>
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <ProspectosSavedViews
            views={savedViews}
            selectedId={savedViewId}
            name={savedViewName}
            loading={savedViewsLoading}
            saving={savedViewsSaving}
            onSelect={handleSelectSavedView}
            onNameChange={setSavedViewName}
            onSave={() => void handleSaveCurrentView()}
            onDelete={() => void handleDeleteSavedView()}
          />
          <div className="space-y-4">
            <ProspectosFilterSection tone="primary" title="Origen y verificación" description="Define de dónde provienen los prospectos y el estado de sus datos.">
              <ProspectosSourceVerification
              fuente={filters.fuente}
              lookupStatus={filters.lookupStatus}
              emailLookupStatus={filters.emailLookupStatus}
              websiteLookupStatus={filters.websiteLookupStatus}
                onFuenteChange={(value) => setFilters((prev) => {
                  const nextFuente = value === "all" ? "" : value as FuenteFilter
                  if (nextFuente === "google_places") {
                    return { ...prev, fuente: nextFuente, estratoGroup: "", actividadFilters: [] }
                  }
                  if (nextFuente === "denue") {
                    return { ...prev, fuente: nextFuente, minRating: "", tipoNegocioFilters: [] }
                  }
                  if (nextFuente === "usuario") {
                    return { ...prev, fuente: nextFuente, minRating: "", estratoGroup: "", actividadFilters: [], tipoNegocioFilters: [] }
                  }
                  return { ...prev, fuente: nextFuente }
                })}
              onLookupStatusChange={(value) => setFilters((prev) => ({ ...prev, lookupStatus: value === "all" ? "" : value as LookupFilter }))}
              onEmailLookupStatusChange={(value) => setFilters((prev) => ({ ...prev, emailLookupStatus: value === "all" ? "" : value as EmailLookupFilter }))}
              onWebsiteLookupStatusChange={(value) => setFilters((prev) => ({ ...prev, websiteLookupStatus: value === "all" ? "" : value as WebsiteLookupFilter }))}
              />
            </ProspectosFilterSection>
            <ProspectosFilterSection tone="secondary" title="Campañas y contacto" description="Filtra por campañas, envíos realizados y tipo de línea.">
              <ProspectosCampaignFilters
              campaignId={filters.campanaId}
              templateId={filters.plantillaId}
              campaignOptions={campaignFilterOptions}
              templateOptions={templateFilterOptions}
              campaignLoading={campaignFilterLoading}
              templateLoading={templateFilterLoading}
              envioModo={filters.conEnvioModo}
              envioCanales={filters.conEnvioCanales}
              scraper={filters.conScraper}
              onCampaignChange={(value) => setFilters((prev) => ({ ...prev, campanaId: value === "all" ? "" : value, plantillaId: "" }))}
              onTemplateChange={(value) => setFilters((prev) => ({ ...prev, plantillaId: value === "all" ? "" : value }))}
              onEnvioModoChange={(value) => setFilters((prev) => ({
                ...prev,
                conEnvioModo: value === "si" || value === "no" ? value : "",
                // "Todos" debe quitar también el alcance por canal; de lo
                // contrario resolveConEnvio vuelve a activar "Con envío".
                conEnvioCanales: value === "all" ? [] : prev.conEnvioCanales,
              }))}
              onEnvioCanalesChange={(canales) => setFilters((prev) => ({ ...prev, conEnvioCanales: canales, conEnvioModo: canales.length && prev.conEnvioModo === "" ? "si" : prev.conEnvioModo }))}
              onScraperChange={(value) => setFilters((prev) => ({ ...prev, conScraper: value === "all" ? "" : value as ConScraperFilter }))}
              />
              <div className="mt-3">
                <ProspectosContactCounts
              counts={{
                correo: { min: filters.enviosCorreoMin, max: filters.enviosCorreoMax },
                whatsapp: { min: filters.enviosWhatsappMin, max: filters.enviosWhatsappMax },
                voz: { min: filters.enviosVozMin, max: filters.enviosVozMax },
              }}
              carrierType={filters.carrierType}
              channelLabels={envioCountChannelLabel}
              onCountChange={(channel, bound, value) => {
                const config = ENVIO_COUNT_FILTER_FIELDS[channel]
                setFilters((prev) => ({ ...prev, [config[bound]]: value }))
              }}
              onCarrierChange={(value) => setFilters((prev) => ({ ...prev, carrierType: value === "all" ? "" : value as "mobile" | "landline" | "voip" }))}
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label>Canal del último envío</Label>
                  <Select value={filters.ultimoEnvioCanal || "all"} onValueChange={(value) => setFilters((prev) => ({ ...prev, ultimoEnvioCanal: value === "all" ? "" : value as Filters["ultimoEnvioCanal"] }))}>
                    <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">Todos</SelectItem><SelectItem value="correo">Correo</SelectItem><SelectItem value="whatsapp">WhatsApp</SelectItem><SelectItem value="voz">Voz</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="space-y-1"><Label>Último envío desde</Label><Input type="date" value={filters.ultimoEnvioDesde} onChange={(event) => setFilters((prev) => ({ ...prev, ultimoEnvioDesde: event.target.value }))} /></div>
                <div className="space-y-1"><Label>Último envío hasta</Label><Input type="date" value={filters.ultimoEnvioHasta} onChange={(event) => setFilters((prev) => ({ ...prev, ultimoEnvioHasta: event.target.value }))} /></div>
              </div>
            </ProspectosFilterSection>
            <ProspectosFilterSection tone="accent" title="Clasificación y fecha" description="Segmento, actividad económica, tipo de negocio y atributos de la fuente.">
              <ProspectosClassificationFilters
                fuente={filters.fuente}
              emailDomainRelation={filters.emailDomainRelation}
              minRating={filters.minRating}
              estratoGroup={filters.estratoGroup}
              tipoNegocioOptions={filteredTipoNegocioOptions}
              tipoNegocioValues={filters.tipoNegocioFilters}
              tipoNegocioSearch={tipoNegocioFilterSearch}
              dateOption={filters.dateOption}
              customDateFrom={filters.customDateFrom}
              customDateTo={filters.customDateTo}
              onEmailDomainRelationChange={(value) => setFilters((prev) => ({ ...prev, emailDomainRelation: value === "all" ? "" : value as EmailDomainRelationFilter }))}
              onMinRatingChange={(value) => setFilters((prev) => ({ ...prev, minRating: value === "all" ? "" : value as MinRatingFilter }))}
              onEstratoGroupChange={(value) => setFilters((prev) => ({ ...prev, estratoGroup: value === "all" ? "" : value as EstratoGroupFilter }))}
              onTipoNegocioSearchChange={setTipoNegocioFilterSearch}
              onTipoNegocioToggle={(value, checked) => setFilters((prev) => {
                const next = new Set(prev.tipoNegocioFilters)
                if (checked) next.add(value)
                else next.delete(value)
                return { ...prev, tipoNegocioFilters: orderSelectedByOptions(next, tipoNegocioOptions) }
              })}
              onClearTipoNegocio={() => setFilters((prev) => ({ ...prev, tipoNegocioFilters: [] }))}
              onDateOptionChange={(value) => setFilters((prev) => {
                const nextOption = value === "all" ? "" : value as DateRangeOption
                return { ...prev, dateOption: nextOption, customDateFrom: nextOption === "custom" ? prev.customDateFrom : "", customDateTo: nextOption === "custom" ? prev.customDateTo : "" }
              })}
              onCustomDateChange={(bound, value) => setFilters((prev) => ({ ...prev, [bound === "from" ? "customDateFrom" : "customDateTo"]: value }))}
              />
            </ProspectosFilterSection>
            <ProspectosFilterSection tone="muted" title="Actividad, búsqueda y ubicación" description="Localiza prospectos por consulta de origen, actividad, contacto y territorio.">
              <ProspectosOperationalFilters
              fuente={filters.fuente}
              queryOptions={filteredQueryOptions}
              queryValues={effectiveMetadataQueries ?? []}
              queryLoading={queryOptionsLoading}
              querySearch={queryFilterSearch}
              openedQueryScope={Boolean(openedQueryScope)}
              activityOptions={filteredActivityOptions}
              activityValues={filters.actividadFilters}
              activityLoading={activityOptionsLoading}
              activitySearch={activityFilterSearch}
              contactOptions={CONTACT_FILTER_OPTIONS}
              contactValues={filters.contactFilters}
              whatsappOptOut={filters.whatsappOptOut}
              emailOptOut={filters.emailOptOut}
              segmentOptions={filteredSegmentoOptions}
              segmentValues={filters.segmentoFilters}
              segmentSearch={segmentoFilterSearch}
              onQuerySearchChange={setQueryFilterSearch}
              onQueryToggle={handleQueryFilterToggle}
              onActivitySearchChange={setActivityFilterSearch}
              onActivityToggle={handleActividadFilterToggle}
              onContactToggle={(value, checked) => handleContactFilterToggle(value as ContactPresenceFilter, checked)}
              onWhatsappChange={(value) => setFilters((prev) => ({ ...prev, whatsappOptOut: value === "si" || value === "no" ? value : "" }))}
              onEmailChange={(value) => setFilters((prev) => ({ ...prev, emailOptOut: value === "si" || value === "no" ? value : "" }))}
              onSegmentSearchChange={setSegmentoFilterSearch}
              onSegmentToggle={(segmento, checked) => setFilters((prev) => {
                const next = new Set(prev.segmentoFilters)
                if (checked) next.add(segmento)
                else next.delete(segmento)
                return { ...prev, segmento: next.size === 1 ? Array.from(next)[0] : "", segmentoFilters: Array.from(next) }
              })}
              onClearSegments={() => setFilters((prev) => ({ ...prev, segmento: "", segmentoFilters: [] }))}
              />
              <div className="mt-3">
                <ProspectosSearchFilters
              search={searchInput}
              geoEstado={filters.geoEstado}
              geoMunicipio={filters.geoMunicipio}
              order={filters.order}
              geoLoading={geoLoading}
              geoEstados={geoEstadoOptions}
              geoMunicipios={geoMunicipioOptions}
              onSearchChange={setSearchInput}
              onEstadoChange={(value) => setFilters((prev) => ({ ...prev, geoEstado: value === "all" ? "" : value, geoMunicipio: "" }))}
              onMunicipioChange={(value) => setFilters((prev) => ({ ...prev, geoMunicipio: value === "all" ? "" : value }))}
              onOrderChange={(value) => {
                const nextOrder = (value as OrderOption) || "creado"
                setFilters((prev) => ({ ...prev, order: nextOrder }))
                setTableSort(nextOrder === "nombre" ? { key: "prospecto", direction: "asc" } : nextOrder === "diverso" ? { key: "diverso", direction: "asc" } : { key: "creado", direction: "desc" })
              }}
              onClear={handleClearFilters}
                />
                <details className="mt-3 text-sm" onToggle={(event) => setDistribucionAbierta(event.currentTarget.open)}>
                  <summary className="cursor-pointer">Distribución geográfica · totales al corte diario</summary>
                  <p className="my-2 text-muted-foreground">Totales de la organización al corte diario, independientes de los filtros.</p>
                  {geoError ? <p>No se pudo cargar la distribución.</p> : geoLoading ? <p>Cargando…</p> : !distribucion.length ? <p>Sin prospectos en el corte.</p> : distribucionAbierta && (
                    <table className="w-full max-w-xl">
                      <thead><tr><th className="text-left">Estado y municipios</th><th className="text-right">Prospectos</th></tr></thead>
                      <tbody>{distribucion.map((estado) => (
                        <tr key={estado.value} className="border-t align-top">
                          <td className="py-1"><details>
                            <summary className="cursor-pointer">{estado.label}</summary>
                            <ul className="pl-4">{estado.municipios.map((municipio) => (
                              <li key={municipio.value} className="flex justify-between gap-3"><span>{municipio.label}</span><span>{municipio.total.toLocaleString("es-MX")}</span></li>
                            ))}</ul>
                          </details></td>
                          <td className="text-right tabular-nums">{estado.total.toLocaleString("es-MX")}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  )}
                </details>
              </div>
            </ProspectosFilterSection>
          </div>
        </form>
      </section>

      <Drawer open={plannerOpen} onOpenChange={handlePlannerOpenChange} direction="right">
        <DrawerContent className="flex flex-col data-[vaul-drawer-direction=right]:h-screen data-[vaul-drawer-direction=right]:max-h-screen data-[vaul-drawer-direction=right]:max-w-3xl data-[vaul-drawer-direction=right]:overflow-hidden">
          <DrawerHeader className="items-start space-y-2">
            <DrawerTitle>Preparar campaña</DrawerTitle>
            <DrawerDescription>
              Todo envío se ejecuta como campaña con plantillas por canal para mantener trazabilidad completa.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <div className="rounded-2xl border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <IconUsersGroup className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-medium">Audiencia base</p>
                  <p className="text-xs text-muted-foreground">
                    {selectedCount
                      ? `${selectedCount} prospecto${selectedCount === 1 ? "" : "s"} seleccionados`
                      : "Aún no seleccionas prospectos; puedes usar listas o filtros en el wizard."}
                  </p>
                </div>
              </div>
              {selectionChips.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectionChips.map((chip) => (
                    <Badge key={chip} variant="outline" className="text-xs">
                      {chip}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="mt-4 space-y-4">
              <div className="rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">1) Selecciona campaña activa</p>
                <div className="mt-2 space-y-2">
                  <Select
                    value={plannerCampaignId}
                    onValueChange={setPlannerCampaignId}
                    disabled={plannerCampaignsLoading || !plannerCampaignOptions.length}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          plannerCampaignsLoading
                            ? "Cargando campañas..."
                            : plannerCampaignOptions.length
                              ? "Selecciona campaña"
                              : "No hay campañas activas"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {plannerCampaignOptions.map((campaign) => (
                        <SelectItem key={campaign.id} value={campaign.id}>
                          {campaign.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Las plantillas se toman de la campaña seleccionada.
                  </p>
                </div>
              </div>
              <div className="rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">2) Selecciona plantilla del canal</p>
                <div className="mt-2 grid gap-3 md:grid-cols-1">
                  <div className="space-y-1">
                    <Label>{selectedPlannerCanal ? plannerCanalLabel[selectedPlannerCanal] : "Canal"}</Label>
                    <div className="rounded-md border bg-background p-2">
                      {plannerTemplatesLoading ? (
                        <p className="text-xs text-muted-foreground">Cargando plantillas...</p>
                      ) : !selectedPlannerCanal ? (
                        <p className="text-xs text-muted-foreground">Selecciona una campaña para ver plantillas.</p>
                      ) : !selectedPlannerTemplatesByCanal.length ? (
                        <p className="text-xs text-muted-foreground">
                          No hay plantillas para {plannerCanalLabel[selectedPlannerCanal]}.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedPlannerTemplatesByCanal.length > 1 ? (
                            <label className="flex cursor-pointer items-center gap-2 text-sm">
                              <Checkbox
                                checked={selectedPlannerTemplateAll}
                                onCheckedChange={(checked) => {
                                  if (!selectedPlannerCanal) return
                                  setPlannerTemplateSelection((prev) => ({
                                    ...prev,
                                    [selectedPlannerCanal]: checked ? [PLANNER_ALL_TEMPLATES_VALUE] : [],
                                  }))
                                }}
                              />
                              <span>Todas las plantillas (repartir)</span>
                            </label>
                          ) : null}
                          {selectedPlannerTemplatesByCanal.map((tpl) => {
                            const checked = selectedPlannerTemplateAll || selectedPlannerTemplateIds.includes(tpl.id)
                            return (
                              <label key={tpl.id} className="flex cursor-pointer items-center gap-2 text-sm">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(nextChecked) => {
                                    if (!selectedPlannerCanal) return
                                    setPlannerTemplateSelection((prev) => {
                                      const current = new Set(
                                        (prev[selectedPlannerCanal] ?? []).filter(
                                          (value) => value !== PLANNER_ALL_TEMPLATES_VALUE
                                        )
                                      )
                                      if (nextChecked) current.add(tpl.id)
                                      else current.delete(tpl.id)
                                      return {
                                        ...prev,
                                        [selectedPlannerCanal]: Array.from(current),
                                      }
                                    })
                                  }}
                                />
                                <span>{tpl.nombre}</span>
                              </label>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    {selectedPlannerCanal && selectedPlannerTemplateAll && selectedPlannerTemplatesByCanal.length ? (
                      <p className="text-xs text-muted-foreground">
                        Se creará un lote principal y las plantillas se repartirán de forma equilibrada, sin repetir
                        prospectos.
                      </p>
                    ) : selectedPlannerCanal && selectedPlannerTemplateIds.length > 1 ? (
                      <p className="text-xs text-muted-foreground">
                        Se creará un lote principal con distribución equilibrada entre las plantillas seleccionadas.
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">3) Configura programación y separación</p>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Programar lote (opcional)</Label>
                    <div className="space-y-2">
                      <Select
                        value={plannerScheduleMode}
                        onValueChange={(value) => setPlannerScheduleMode(value as "ahora" | "programado")}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ahora">Ejecutar ahora</SelectItem>
                          <SelectItem value="programado">Programar fecha y hora</SelectItem>
                        </SelectContent>
                      </Select>
                      {plannerScheduleMode === "programado" ? (
                        <div className="relative flex items-center gap-2">
                          <input
                            ref={plannerDateInputRef}
                            type="date"
                            value={plannerScheduleDate}
                            onChange={(event) => setPlannerScheduleDate(event.target.value)}
                            className="pointer-events-none absolute h-0 w-0 opacity-0"
                            tabIndex={-1}
                            aria-hidden="true"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={openPlannerDatePicker}
                            aria-label="Abrir calendario"
                          >
                            <IconCalendar className="size-4" />
                          </Button>
                          <Input
                            type="text"
                            className="min-w-[11rem] flex-1"
                            value={plannerScheduleDate}
                            readOnly
                            onClick={openPlannerDatePicker}
                          />
                          <Input
                            type="time"
                            className="w-32 min-w-[7.5rem] shrink-0"
                            value={plannerScheduleTime}
                            onChange={(event) => setPlannerScheduleTime(event.target.value)}
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Separación entre envíos</Label>
                    <Input
                      type="number"
                      min={5}
                      max={3600}
                      step={1}
                      className="w-32"
                      value={plannerSeparationSeconds}
                      onChange={(event) => {
                        const raw = event.target.value
                        if (!raw.trim()) {
                          setPlannerSeparationSeconds("5")
                          return
                        }
                        const parsed = Number.parseInt(raw, 10)
                        if (Number.isNaN(parsed)) return
                        setPlannerSeparationSeconds(String(Math.max(5, parsed)))
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Envíos por sublote (opcional)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={Math.max(1, selectedCount)}
                      step={1}
                      placeholder={`Todos (${selectedCount || 0})`}
                      value={plannerBatchSize}
                      onChange={(event) => setPlannerBatchSize(event.target.value.replace(/[^0-9]/g, ""))}
                    />
                    <p className="text-xs text-muted-foreground">Déjalo vacío para enviar en un solo lote.</p>
                  </div>
                  <div className="space-y-1">
                    <Label>Separación entre sublotes (minutos)</Label>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      placeholder="Ej. 10"
                      value={plannerBatchIntervalMinutes}
                      onChange={(event) => setPlannerBatchIntervalMinutes(event.target.value.replace(/[^0-9]/g, ""))}
                      disabled={!plannerBatchSize.trim()}
                    />
                    <p className="text-xs text-muted-foreground">Se mide entre el inicio de cada sublote.</p>
                  </div>
                </div>
                {plannerBatchSize.trim() && Number.parseInt(plannerBatchSize, 10) > 0 ? (
                  <div className="mt-3 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    Vista previa: {selectedCount.toLocaleString("es-MX")} prospectos en{" "}
                    {Math.ceil(selectedCount / Number.parseInt(plannerBatchSize, 10))} sublotes de hasta{" "}
                    {Number.parseInt(plannerBatchSize, 10)}. Cada sublote inicia cada{" "}
                    {plannerBatchIntervalMinutes || "0"} minutos y cada envío conserva la separación de{" "}
                    {plannerSeparationSeconds} segundos.
                  </div>
                ) : null}
              </div>
              {selectedPlannerCanal === "correo" ? <div className="rounded-lg border bg-background p-4">
                <p className="text-sm font-semibold">Capacidad de correo</p>
                <div className="mt-2">
                  {plannerEmailCapacityLoading ? (
                    <p className="text-xs text-muted-foreground">Consultando capacidad...</p>
                  ) : plannerEmailCapacity?.configured === false ? (
                    <p className="text-xs text-muted-foreground">El servicio de correo no está configurado para este tenant.</p>
                  ) : plannerEmailCapacity?.available ? (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">
                        {plannerEmailCapacity.period_kind === "monthly" ? "Periodo mensual" : "Corte diario"}: enviados{" "}
                        {plannerEmailCapacity.sent ?? 0}
                        {plannerEmailCapacity.scheduled ? ` + programados ${plannerEmailCapacity.scheduled}` : ""}
                        {plannerEmailCapacity.projected !== null && plannerEmailCapacity.projected !== undefined
                          ? ` = ${plannerEmailCapacity.projected}`
                          : ""}
                        {plannerEmailCapacity.limit !== null ? ` / ${plannerEmailCapacity.limit}` : ""}.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Restantes disponibles:
                        {" "}
                        <span className="font-semibold text-foreground">{plannerEmailRemaining ?? "N/D"}</span>
                        {plannerEmailCapacity.usage_pct !== null ? ` · Uso ${plannerEmailCapacity.usage_pct}%` : ""}
                      </p>
                      {plannerEmailCapacityBlocked ? (
                        <Badge variant="destructive" className="text-[10px]">
                          Sin capacidad para correos en este periodo
                        </Badge>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No se pudo consultar la cuota en este momento.</p>
                  )}
                </div>
              </div> : null}
              <div className="rounded-lg border bg-muted/20 p-4 text-sm">
                <p className="font-semibold">4) Ejecutar lote</p>
                <p className="mt-1 text-muted-foreground">
                  Se ejecutará sobre los prospectos seleccionados con las plantillas de la campaña.
                </p>
              </div>
            </div>
            <div className="mt-6 rounded-2xl border bg-muted/20 p-4 text-sm">
              <p className="font-semibold">¿Qué sucederá después?</p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
                <li>Se creará un lote con seguimiento en Campañas y Contactos.</li>
                <li>Podrás monitorear estados de envío en la vista de Contactos.</li>
              </ul>
            </div>
            {plannerError ? <p className="mt-4 text-sm text-destructive">{plannerError}</p> : null}
          </div>
          <DrawerFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 bg-background/80">
            <Button variant="outline" onClick={() => handlePlannerOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void handlePlannerContinue()}
              disabled={plannerExecuting || plannerCampaignsLoading || !selectionReady || !selectedCount || plannerEmailCapacityBlocked}
            >
              <>
                {plannerExecuting ? <IconLoader className="mr-2 size-4 animate-spin" /> : <IconTargetArrow className="mr-2 size-4" />}
                Ejecutar lote
              </>
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <section id="prospectos" className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <ProspectosResultsHeader
          viewMode={prospectosViewMode}
          total={effectiveTotal}
          showingFrom={showingFrom}
          showingTo={showingTo}
          currentPage={currentPage}
          pageCount={pageCount}
          groupCount={groupedQueryOptions.length}
          activeGroupLabel={activeQueryGroupLabel}
          pagination={renderProspectosPaginationControls()}
          onViewModeChange={setProspectosViewMode}
          onBackToGroups={handleBackToQueryGroups}
        >
	          {prospectosViewMode === "prospectos" && selectedCount ? (
	            <Button
	              type="button"
	              variant="outline"
	              size="sm"
	              className="border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
	              onClick={() => setSelected(new Set<string>())}
	            >
	              Limpiar selección
	            </Button>
	          ) : null}
	              <Button size="sm" onClick={handleOpenCreateDialog}>
	                <IconPlus className="mr-1.5 size-4" />
	                Agregar prospecto
	              </Button>
              <ProspectosImportador
                onImported={(summary) => {
                  setBanner({
                    type: "success",
                    message: `Importación lista: ${summary.created.toLocaleString("es-MX")} prospectos creados y ${summary.skipped.toLocaleString("es-MX")} omitidos.`,
                  })
                  void refreshProspectosAndMetadata(offset)
                }}
              />
              <Button variant="ghost" size="sm" onClick={() => void refreshProspectosAndMetadata(offset)} disabled={loading}>
                <IconRefresh className={cn("mr-1.5 size-4", loading && "animate-spin")} />
                Actualizar
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    Columnas
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {DEFAULT_TABLE_COLUMN_ORDER.map((columnId) => (
                    <DropdownMenuCheckboxItem
                      key={columnId}
                      checked={columnVisibility[columnId] !== false}
                      onCheckedChange={(checked) => toggleColumnVisibility(columnId, checked === true)}
                    >
                      {TABLE_COLUMN_META[columnId].label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="outline" size="sm" onClick={() => void handleExport("pdf")} disabled={exportAction !== null || loading}>
                {exportAction === "pdf" ? "Preparando…" : "Imprimir PDF"}
              </Button>
              <Button variant="outline" size="sm" onClick={() => void handleExport("xlsx")} disabled={exportAction !== null || loading}>
                {exportAction === "xlsx" ? "Preparando…" : "Descargar Excel"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleVerify()}
                disabled={!selectedCount || action !== null}
              >
                <IconPhoneCheck className={cn("mr-1.5 size-4", action === "lookup" && "animate-spin")} />
                Verificar teléfonos
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleVerifyEmails()}
                disabled={!selectedCount || action !== null}
              >
                <IconMail className={cn("mr-1.5 size-4", action === "email_lookup" && "animate-spin")} />
                Validar correos
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleVerifyWebsites()}
                disabled={!selectedCount || action !== null}
              >
                <IconWorldSearch className={cn("mr-1.5 size-4", action === "website_lookup" && "animate-spin")} />
                Verificar sitio web
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleVerifyFull()}
                disabled={!fullValidationIds.length || action !== null}
              >
                <IconSparkles className={cn("mr-1.5 size-4", action === "full_lookup" && "animate-spin")} />
                Validación completa{fullValidationIds.length ? ` (${fullValidationIds.length})` : ""}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleScraperSelected()}
                disabled={!selectedCount || checklistAction === "scraper"}
              >
                <IconWorldSearch
                  className={cn("mr-1.5 size-4", checklistAction === "scraper" && "animate-spin")}
                />
                Scraper seleccionados
              </Button>
            <Button size="sm" disabled={!selectionReady} onClick={handlePlannerOpen}>
              <IconSparkles className="mr-1.5 size-4" />
              Preparar envíos
              {selectedCount ? (
                <span className="ml-2 inline-flex min-w-[1.75rem] items-center justify-center rounded-full bg-primary/15 px-2 text-[11px] font-semibold text-primary">
                  {selectedCount}
                </span>
              ) : null}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteDialogOpen(true)}
              disabled={!selectedCount}
            >
              <IconTrash className="mr-1.5 size-4" />
              Eliminar seleccionados
            </Button>
            {prospectosViewMode === "grupos" ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setGroupDeleteDialogOpen(true)}
                disabled={!selectedGroupCount}
              >
                <IconTrash className="mr-1.5 size-4" />
                Eliminar grupos
              </Button>
            ) : null}
        </ProspectosResultsHeader>

          {error ? (
            <div className="flex flex-wrap items-center gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive sm:px-6">
              <IconAlertTriangle className="size-4" />
              <span className="flex-1">{error}</span>
              <Button variant="outline" size="sm" onClick={() => void fetchProspectos(offset)} disabled={loading}>
                Reintentar
              </Button>
            </div>
          ) : null}

          {prospectosViewMode === "grupos" ? (
            <div className="overflow-x-auto">
              <Table className="text-[11px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Seleccionar todos los grupos"
                        checked={allGroupsSelected ? true : someGroupsSelected ? "indeterminate" : false}
                        onCheckedChange={(value) => handleToggleAllGroups(value === true)}
                        disabled={!groupedQueryOptions.length}
                      />
                    </TableHead>
                    <TableHead className="w-[36%]">
                      <button type="button" onClick={() => toggleGroupSort("query")}>
                        Consulta {groupSort.key === "query" ? (groupSort.direction === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </TableHead>
                    <TableHead className="w-[17%]">
                      <button type="button" onClick={() => toggleGroupSort("estado")}>
                        Estado {groupSort.key === "estado" ? (groupSort.direction === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </TableHead>
                    <TableHead className="w-[17%]">
                      <button type="button" onClick={() => toggleGroupSort("municipio")}>
                        Municipio {groupSort.key === "municipio" ? (groupSort.direction === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </TableHead>
                    <TableHead className="w-[10%] text-right">
                      <button type="button" onClick={() => toggleGroupSort("count")}>
                        Prospectos {groupSort.key === "count" ? (groupSort.direction === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </TableHead>
                    <TableHead className="w-[15%] text-right">
                      <button type="button" onClick={() => toggleGroupSort("created_at")}>
                        Creado {groupSort.key === "created_at" ? (groupSort.direction === "asc" ? "↑" : "↓") : ""}
                      </button>
                    </TableHead>
                    <TableHead className="w-[5%] text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
              {queryOptionsLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        Cargando grupos de búsqueda...
                      </TableCell>
                    </TableRow>
              ) : groupedQueryOptions.length ? (
                groupedQueryOptions.map((group) => {
                  const isActive = activeQueryGroup === group.value
                  return (
                        <TableRow
                      key={group.value}
                          className={cn(isActive && "bg-primary/5")}
                        >
                          <TableCell>
                            <Checkbox
                              aria-label={`Seleccionar grupo ${group.label}`}
                              checked={selectedGroups.has(group.value)}
                              onCheckedChange={(value) => handleToggleGroup(group.value, value === true)}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="max-w-[640px] truncate font-medium" title={group.label}>
                              {group.label}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="block max-w-[220px] truncate" title={group.estado || "—"}>
                              {group.estado || "—"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="block max-w-[220px] truncate" title={group.municipio || "—"}>
                              {group.municipio || "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            {typeof group.count === "number" ? group.count.toLocaleString("es-MX") : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatDate(group.created_at || null)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="sm" onClick={() => handleOpenQueryGroup(group.values)}>
                              Abrir
                            </Button>
                          </TableCell>
                        </TableRow>
                  )
                })
              ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        No hay grupos de búsqueda para los filtros actuales.
                      </TableCell>
                    </TableRow>
              )}
                </TableBody>
              </Table>
            </div>
          ) : (
          <div className="overflow-x-auto">
            <Table className="text-[11px]">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Seleccionar todos los prospectos"
                      checked={allSelected ? true : someCurrentSelected ? "indeterminate" : false}
                      onCheckedChange={(value) => handleToggleAll(value === true)}
                      disabled={!selectionReady || !items.length}
                    />
                  </TableHead>
                  {visibleColumns.map((columnId) => {
                    const meta = TABLE_COLUMN_META[columnId]
                    const isSorted = tableSort.key === columnId
                    return (
                      <TableHead
                        key={columnId}
                        className={cn(meta.widthClass, "text-[10px] font-bold uppercase tracking-wide")}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", columnId)
                          event.dataTransfer.effectAllowed = "move"
                        }}
                        onDragOver={(event) => {
                          event.preventDefault()
                          event.dataTransfer.dropEffect = "move"
                        }}
                        onDrop={(event) => {
                          event.preventDefault()
                          const dragged = event.dataTransfer.getData("text/plain") as ProspectTableColumnId
                          if (!dragged) return
                          moveTableColumn(dragged, columnId)
                        }}
                      >
                        <button type="button" onClick={() => toggleTableSort(columnId)}>
                          {meta.label} {isSorted ? (tableSort.direction === "asc" ? "↑" : "↓") : ""}
                        </button>
                      </TableHead>
                    )
                  })}
                  <TableHead className="w-14 text-right text-[10px] font-bold uppercase tracking-wide">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={visibleColumnsCount + 2} className="py-10 text-center text-sm text-muted-foreground">
                      <IconLoader className="mr-2 inline size-4 animate-spin" />
                      Cargando prospectos...
                    </TableCell>
                  </TableRow>
                ) : null}
                {!loading && !items.length ? (
                  <TableRow>
                    <TableCell colSpan={visibleColumnsCount + 2} className="py-10 text-center text-sm text-muted-foreground">
                      No hay prospectos con los filtros actuales.
                    </TableCell>
                  </TableRow>
                ) : null}
                {!loading
                  ? sortedItems.map((prospecto) => {
                      const notas = extractProspectoNotes(prospecto.metadata)
                      const campaignName = extractProspectoCampaignName(prospecto.metadata)
                      const queryLabel = extractProspectoQueryLabel(
                        prospecto.metadata,
                        prospecto.fuente_busqueda,
                        prospecto.busqueda_ref,
                        queryLabelMap
                      )
                      const indicator = prospecto.contact_indicators ?? (prospecto.id ? contactIndicators[prospecto.id] : undefined)
                      const hasEnvios = (indicator?.total_envios ?? 0) > 0
                      return (
                        <TableRow key={prospecto.id}>
                          <TableCell>
                          <Checkbox
                            aria-label={`Seleccionar ${prospecto.display_name ?? "prospecto"}`}
                            checked={prospecto.id ? selected.has(prospecto.id) : false}
                            onCheckedChange={(value) => {
                              if (!prospecto.id) return
                              handleToggleRow(prospecto.id, value === true)
                            }}
                            disabled={!selectionReady || !prospecto.id}
                          />
                          </TableCell>
                          {visibleColumns.map((columnId) => {
                            switch (columnId) {
                              case "prospecto": {
                                const metadataLocation = extractMetadataLocation(prospecto.metadata)
                                const locationBits = [
                                  pickLocationText(prospecto.estado_nombre, prospecto.state_name, metadataLocation.estado),
                                  pickLocationText(
                                    prospecto.municipio_nombre,
                                    prospecto.municipality_name,
                                    metadataLocation.municipio
                                  ),
                                ].filter((value): value is string => Boolean(value && value.length))
                                const postalCode = prospecto.codigo_postal?.trim()
                                const countryName = pickLocationText(
                                  prospecto.country_name,
                                  prospecto.pais_nombre,
                                  metadataLocation.country
                                ) || (prospecto.fuente === "denue" ? "México" : null)
                                const locationLabel = [...locationBits, postalCode ? `CP ${postalCode}` : null, countryName]
                                  .filter((value): value is string => Boolean(value && value.length))
                                  .join(" · ")
                                const personName = composeProspectoDisplayName({
                                  nombre: prospecto.nombre ?? undefined,
                                  primerApellido: prospecto.primer_apellido ?? undefined,
                                  segundoApellido: prospecto.segundo_apellido ?? undefined,
                                })
                                return (
                                  <TableCell key={columnId}>
                                    <div className="max-w-[220px] truncate text-[11px] font-medium" title={prospecto.display_name || "Sin nombre"}>
                                      {prospecto.display_name || "Sin nombre"}
                                    </div>
                                    {personName && personName !== prospecto.display_name ? (
                                      <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-muted-foreground" title={personName}>
                                        Persona: {personName}
                                      </p>
                                    ) : null}
                                    {prospecto.nombre_comercial && prospecto.nombre_comercial !== prospecto.display_name ? (
                                      <p
                                        className="mt-0.5 max-w-[220px] truncate text-[10px] text-muted-foreground"
                                        title={prospecto.nombre_comercial}
                                      >
                                        Empresa: {prospecto.nombre_comercial}
                                      </p>
                                    ) : null}
                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                      {prospecto.actividad ? (
                                        <span className="block max-w-[200px] truncate" title={prospecto.actividad}>
                                          {prospecto.actividad}
                                        </span>
                                      ) : null}
                                      {prospecto.segmento ? (
                                        <Badge variant="outline" className="text-[10px]">
                                          {prospecto.segmento}
                                        </Badge>
                                      ) : null}
                                      {prospecto.scraper_ejecutado ? (
                                        <Badge variant="secondary" className="text-[10px]">
                                          Scraper: {formatScraperStatus(prospecto.scraper_ultimo_estado)}
                                        </Badge>
                                      ) : (
                                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                          Sin scraper
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="mt-1 space-y-0.5">
                                      {prospecto.address ? (
                                        <p className="max-w-[220px] truncate text-xs text-muted-foreground" title={prospecto.address}>
                                          {prospecto.address}
                                        </p>
                                      ) : null}
                                      {locationLabel ? (
                                        <p
                                          className="max-w-[220px] truncate text-xs text-muted-foreground"
                                          title={locationLabel}
                                        >
                                          {locationLabel}
                                        </p>
                                      ) : null}
                                    </div>
                                    {prospecto.scraper_ejecutado && prospecto.scraper_ultimo_en ? (
                                      <p
                                        className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground"
                                        title={`Último scraper: ${formatDate(prospecto.scraper_ultimo_en)}`}
                                      >
                                        Último scraper: {formatDate(prospecto.scraper_ultimo_en)}
                                      </p>
                                    ) : null}
                                    {notas ? (
                                      <p className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground" title={`Notas: ${notas}`}>
                                        Notas: {notas}
                                      </p>
                                    ) : null}
                                    {queryLabel ? (
                                      <p className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground" title={`Consulta: ${queryLabel}`}>
                                        Consulta: {queryLabel}
                                      </p>
                                    ) : null}
                                  </TableCell>
                                )
                              }
                              case "correo": {
                                const phoneLabel = (
                                  prospecto.telefono_principal_e164 ||
                                  prospecto.telefono_movil_1_e164 ||
                                  prospecto.phone_e164 ||
                                  prospecto.phone ||
                                  ""
                                ).trim()
                                const emailLabel = (
                                  prospecto.correo_principal ||
                                  prospecto.correo_secundario ||
                                  prospecto.email ||
                                  ""
                                ).trim().toLowerCase()
                                const websiteLabel = (prospecto.website || "").trim()
                                const websiteHref = buildWebsiteHref(websiteLabel)
                                return (
                                  <TableCell key={columnId}>
                                    <div className="flex flex-col gap-1">
                                      <div className="flex items-start gap-2">
                                        <span className="min-w-0 flex-1 truncate text-[11px] font-medium" title={`Teléfono: ${phoneLabel || "—"}`}>
                                          Teléfono: {phoneLabel || "—"}
                                        </span>
                                        {prospecto.lookup_status ? (
                                          <LookupStatusBadge status={prospecto.lookup_status} className="text-[10px]" />
                                        ) : null}
                                        {prospecto.lookup_status === "verificado" ? (
                                          <Badge variant="outline" className="text-[10px]">
                                            {carrierLabel(prospecto.carrier_type) || "Tipo indeterminado"}
                                          </Badge>
                                        ) : null}
                                      </div>
                                      <div className="flex items-start gap-2">
                                        <span className="min-w-0 flex-1 truncate text-[11px]" title={`Correo: ${emailLabel || "—"}`}>
                                          Correo: {emailLabel || "—"}
                                        </span>
                                        {prospecto.email_lookup_status ? (
                                          <EmailLookupStatusBadge status={prospecto.email_lookup_status} className="text-[10px]" />
                                        ) : null}
                                      </div>
                                      <div className="flex items-start gap-2">
                                        {!websiteLabel || !websiteHref ? (
                                          <span className="text-[11px] text-muted-foreground">Sitio web: —</span>
                                        ) : (
                                          <a
                                            href={websiteHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-primary hover:underline"
                                            title={websiteLabel}
                                          >
                                            <IconWorldSearch className="size-3.5" />
                                            Sitio web
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </TableCell>
                                )
                              }
                              case "sitio_web": {
                                const phoneLabel = (
                                  prospecto.telefono_principal_e164 ||
                                  prospecto.telefono_movil_1_e164 ||
                                  prospecto.phone_e164 ||
                                  prospecto.phone ||
                                  ""
                                ).trim()
                                const phoneStatus = (prospecto.lookup_status || (phoneLabel ? "pendiente" : "sin_numero")) as string
                                const carrier = prospecto.carrier_type ? carrierLabel(prospecto.carrier_type) : "Sin tipo"
                                const emailLabel = (
                                  prospecto.correo_principal ||
                                  prospecto.correo_secundario ||
                                  prospecto.email ||
                                  ""
                                ).trim().toLowerCase()
                                const emailStatus = (prospecto.email_lookup_status || (emailLabel ? "pendiente" : "sin_email")) as string
                                const score = typeof prospecto.email_risk_score === "number" ? prospecto.email_risk_score : null
                                const recommendation = (prospecto.email_recommendation || "").trim()
                                const websiteStatus = prospecto.website_lookup_status
                                const websiteHttp = typeof prospecto.website_http_status === "number" ? prospecto.website_http_status : null
                                return (
                                  <TableCell key={columnId}>
                                    <div className="flex flex-col gap-1">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Teléfono</span>
                                        <LookupStatusBadge status={phoneStatus} className="text-[10px]" />
                                        <Badge variant="outline" className="text-[10px]">
                                          {carrier}
                                        </Badge>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Correo</span>
                                        <EmailLookupStatusBadge status={emailStatus} className="text-[10px]" />
                                        {prospecto.correo_suprimido_activo || prospecto.postmark_formato_incompatible ? (
                                          <Badge variant="outline" className="text-[10px]">
                                            {prospecto.correo_suprimido_activo ? "Envío bloqueado" : "Formato incompatible con Postmark"}
                                          </Badge>
                                        ) : null}
                                        {score !== null ? (
                                          <Badge
                                            variant="outline"
                                            className="text-[10px]"
                                            title={recommendation ? `Recomendación: ${recommendation}` : "Score de riesgo"}
                                          >
                                            Score {score}
                                          </Badge>
                                        ) : null}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Sitio web</span>
                                        <WebsiteLookupStatusBadge status={websiteStatus} className="text-[10px]" />
                                        {websiteHttp !== null ? (
                                          <Badge variant="outline" className="text-[10px]">
                                            HTTP {websiteHttp}
                                          </Badge>
                                        ) : null}
                                      </div>
                                    </div>
                                  </TableCell>
                                )
                              }
                              case "telefono":
                                return (
                                  <TableCell key={columnId}>
                                    <div className="flex flex-col gap-1">
                                      <span className="text-[11px]">
                                        {prospecto.telefono_principal_e164 ||
                                          prospecto.telefono_movil_1_e164 ||
                                          prospecto.phone_e164 ||
                                          prospecto.phone ||
                                          "—"}
                                      </span>
                                      <div className="flex flex-wrap items-center gap-1">
                                        <LookupStatusBadge status={prospecto.lookup_status} className="text-[10px]" />
                                        <Badge variant="outline" className="text-[10px]">
                                          {prospecto.carrier_type ? carrierLabel(prospecto.carrier_type) : "Sin tipo"}
                                        </Badge>
                                      </div>
                                    </div>
                                  </TableCell>
                                )
                              case "fuente":
                                return (
                                  <TableCell key={columnId}>
                                    <Badge variant="outline" className="text-[10px]">
                                      {FUENTE_LABELS[prospecto.fuente] ?? prospecto.fuente}
                                    </Badge>
                                  </TableCell>
                                )
                              case "tamano_rating":
                                return (
                                  <TableCell key={columnId}>
                                    {typeof prospecto.rating === "number" ? (
                                      <Badge variant="secondary" className="text-[10px]">⭐ {prospecto.rating.toFixed(1)}</Badge>
                                    ) : prospecto.estrato ? (
                                      <Badge variant="outline" className="text-[10px]">{prospecto.estrato}</Badge>
                                    ) : (
                                      <span className="text-[11px] text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                )
                              case "campana":
                                return (
                                  <TableCell key={columnId}>
                                    <span className="text-[11px]">{campaignName || (hasEnvios ? "Sí" : "No")}</span>
                                  </TableCell>
                                )
                              case "con_envio":
                                {
                                  const canales = getProspectoEnvioCanales(indicator, filters.conEnvioCanales)
                                  const hasEnviosFiltered =
                                    filters.conEnvioCanales.length > 0 ? canales.length > 0 : hasEnvios
                                  return (
                                  <TableCell key={columnId}>
                                    {!hasEnviosFiltered ? (
                                      <span className="text-[11px]">No</span>
                                    ) : canales.length ? (
                                      <div className="flex min-w-[200px] flex-wrap gap-1 whitespace-normal">
                                        {canales.map(({ canal, total }) => (
                                          <Badge key={`${prospecto.id}-${canal}`} variant="secondary" className="text-[10px]">
                                            {envioCanalLabel[canal] ?? canal} {NUMBER_FORMATTER.format(total)}
                                          </Badge>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="text-[11px]">Sí</span>
                                    )}
                                  </TableCell>
                                )
                                }
                              case "creado":
                                return (
                                  <TableCell key={columnId} className="text-right text-xs text-muted-foreground">
                                    {formatDate(prospecto.creado_en)}
                                  </TableCell>
                                )
                              case "ultimo_envio": {
                                const latest = [prospecto.ultimo_envio_correo_en, prospecto.ultimo_envio_whatsapp_en, prospecto.ultimo_envio_voz_en].filter(Boolean).sort().at(-1)
                                return <TableCell key={columnId} className="text-xs text-muted-foreground">{formatDate(latest)}</TableCell>
                              }
                              default:
                                return null
                            }
                          })}
                          <TableCell className="text-right">
                          {prospecto.id ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="size-8" aria-label="Acciones del prospecto">
                                  <IconDotsVertical className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem onClick={() => handleOpenEditDialog(prospecto)}>
                                  <IconPencil className="size-4" />
                                  Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => void handleOpenHistoryDialog(prospecto)}>
                                  <IconHistory className="size-4" />
                                  Historial de contacto
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleOpenConvertDialog(prospecto)}>
                                  <IconTargetArrow className="size-4" />
                                  Convertir a CRM
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() => handleOpenDeleteDialog(prospecto)}
                                >
                                  <IconTrash className="size-4" />
                                  Eliminar
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  : null}
              </TableBody>
            </Table>
          </div>
          )}

          {prospectosViewMode === "prospectos" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
            <div>
              {selectedCount ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium text-foreground">{selectedCount} seleccionados.</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set<string>())}>
                    Limpiar selección
                  </Button>
                </div>
              ) : (
                <span>Sin prospectos seleccionados.</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {renderProspectosPaginationControls()}
            </div>
          </div>
          ) : null}
      </section>

      <Dialog open={convertDialogOpen} onOpenChange={setConvertDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Convertir a contacto del CRM</DialogTitle>
            <DialogDescription>
              Crea un contacto oficial y marca el prospecto como convertido para evitar duplicar seguimientos.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nombre</Label>
              <Input
                value={convertForm.nombre}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, nombre: event.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Correo principal</Label>
              <Input
                type="email"
                value={convertForm.correo}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, correo: event.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Teléfono principal</Label>
              <Input
                value={convertForm.telefono}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, telefono: event.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Tipo de línea</Label>
              <Select
                value={convertForm.telefonoTipoLinea}
                onValueChange={(value) => setConvertForm((prev) => ({ ...prev, telefonoTipoLinea: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona tipo de línea" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="movil">Móvil</SelectItem>
                  <SelectItem value="fija">Fija</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Extensión</Label>
              <Input
                value={convertForm.telefonoExtension}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, telefonoExtension: event.target.value }))}
                placeholder="Opcional"
              />
            </div>
            <div className="space-y-1">
              <Label>Empresa / nombre comercial</Label>
              <Input
                value={convertForm.company}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, company: event.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Se usa para crear o reutilizar la cuenta asociada al prospecto.
              </p>
            </div>
            <div className="space-y-1">
              <Label>Stage en prospección</Label>
              <Select
                value={convertForm.stage}
                onValueChange={(value) => setConvertForm((prev) => ({ ...prev, stage: value as ProspeccionStage }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona stage" />
                </SelectTrigger>
                <SelectContent>
                  {stageOptions.map((stage) => (
                    <SelectItem key={stage.value} value={stage.value}>
                      {stage.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Canal de origen</Label>
              <Select
                value={convertForm.canal}
                onValueChange={(value) => setConvertForm((prev) => ({ ...prev, canal: value as ProspeccionCanal }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Canal" />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(CANAL_LABELS) as Array<[ProspeccionCanal, string]>).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Notas internas</Label>
              <Textarea
                rows={3}
                value={convertForm.notas}
                onChange={(event) => setConvertForm((prev) => ({ ...prev, notas: event.target.value }))}
              />
            </div>
          </div>
          {convertError ? (
            <p className="text-sm text-destructive">{convertError}</p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConvertDialogOpen(false)} disabled={convertSubmitting}>
              Cancelar
            </Button>
            <Button onClick={() => void handleConvertSubmit()} disabled={convertSubmitting}>
              {convertSubmitting ? "Convirtiendo..." : "Convertir a contacto"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={formDialogOpen} onOpenChange={setFormDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {formMode === "create" ? "Agregar prospecto manual" : "Editar prospecto"}
            </DialogTitle>
            <DialogDescription>
              Completa los datos visibles del prospecto y, si aplica, su nombre como persona de contacto.
              Los registros creados aquí se marcan con la fuente Usuario y quedarán listos para verificación o contacto.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label>Nombre visible</Label>
              <Input
                value={formValues.displayName}
                onChange={(event) => setFormValues((prev) => ({ ...prev, displayName: event.target.value }))}
                placeholder="Ej. Hotel Centro Histórico o nombre del contacto"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Label>Empresa / nombre comercial</Label>
                <Input
                  value={formValues.nombreComercial}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, nombreComercial: event.target.value }))}
                  placeholder="Razón social, empresa o marca"
                />
              </div>
              <div className="space-y-1">
                <Label>Título</Label>
                <Input
                  value={formValues.titulo}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, titulo: event.target.value }))}
                  placeholder="Lic., Ing., Dr., Mtra."
                />
              </div>
              <div className="space-y-1">
                <Label>Nombre</Label>
                <Input
                  value={formValues.nombre}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, nombre: event.target.value }))}
                  placeholder="Nombre de la persona"
                />
              </div>
              <div className="space-y-1">
                <Label>Primer apellido</Label>
                <Input
                  value={formValues.primerApellido}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, primerApellido: event.target.value }))}
                  placeholder="Apellido paterno"
                />
              </div>
              <div className="space-y-1">
                <Label>Segundo apellido</Label>
                <Input
                  value={formValues.segundoApellido}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, segundoApellido: event.target.value }))}
                  placeholder="Apellido materno"
                />
              </div>
              <div className="space-y-1">
                <Label>Actividad</Label>
                <Input
                  value={formValues.actividad}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, actividad: event.target.value }))}
                  placeholder="Restaurante, Hotel, etc."
                />
              </div>
              <div className="space-y-1">
                <Label>Segmento</Label>
                <Input
                  value={formValues.segmento}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, segmento: event.target.value }))}
                  placeholder="Ej. Hoteles CDMX"
                />
              </div>
              <div className="space-y-1">
                <Label>Teléfono</Label>
                <Input
                  value={formValues.phone}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, phone: event.target.value }))}
                  placeholder="55 1234 5678"
                />
              </div>
              <div className="space-y-1">
                <Label>Email</Label>
                <Input
                  value={formValues.email}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, email: event.target.value }))}
                  type="email"
                  placeholder="contacto@empresa.com"
                />
              </div>
              <div className="space-y-1">
                <Label>Sitio web</Label>
                <Input
                  value={formValues.website}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, website: event.target.value }))}
                  placeholder="https://empresa.com"
                />
              </div>
              <div className="space-y-1">
                <Label>Dirección</Label>
                <Input
                  value={formValues.address}
                  onChange={(event) => setFormValues((prev) => ({ ...prev, address: event.target.value }))}
                  placeholder="Calle, ciudad, estado"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Notas</Label>
              <Textarea
                value={formValues.notas}
                onChange={(event) => setFormValues((prev) => ({ ...prev, notas: event.target.value }))}
                placeholder="Anota contexto adicional, acuerdos o restricciones."
                rows={4}
              />
            </div>
            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setFormDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleFormSubmit()} disabled={formSubmitting}>
              {formSubmitting ? (
                <>
                  <IconLoader className="mr-2 size-4 animate-spin" />
                  Guardando...
                </>
              ) : formMode === "create" ? (
                <>
                  <IconPlus className="mr-2 size-4" />
                  Crear prospecto
                </>
              ) : (
                <>
                  <IconPencil className="mr-2 size-4" />
                  Guardar cambios
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar prospecto</DialogTitle>
            <DialogDescription>
              Esta acción no se puede deshacer. Se eliminará el prospecto seleccionado y todo su historial.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            ¿Deseas eliminar{" "}
            <span className="font-semibold text-foreground">
              {deleteTarget?.display_name ?? "este prospecto"}
            </span>
            ?
          </p>
          {deleteError ? <p className="text-sm text-destructive">{deleteError}</p> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => void handleDeleteConfirm()} disabled={deleteLoading}>
              {deleteLoading ? (
                <>
                  <IconLoader className="mr-2 size-4 animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <IconTrash className="mr-2 size-4" />
                  Eliminar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar prospectos seleccionados</DialogTitle>
            <DialogDescription>
              Esta acción no se puede deshacer. Se eliminarán los prospectos seleccionados y todo su historial.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            ¿Deseas eliminar{" "}
            <span className="font-semibold text-foreground">
              {selectedCount} prospecto{selectedCount === 1 ? "" : "s"}
            </span>
            ?
          </p>
          {bulkDeleteError ? <p className="text-sm text-destructive">{bulkDeleteError}</p> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setBulkDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleBulkDeleteConfirm()}
              disabled={bulkDeleteLoading}
            >
              {bulkDeleteLoading ? (
                <>
                  <IconLoader className="mr-2 size-4 animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <IconTrash className="mr-2 size-4" />
                  Eliminar
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={groupDeleteDialogOpen} onOpenChange={setGroupDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar grupos seleccionados</DialogTitle>
            <DialogDescription>
              Se eliminarán todos los prospectos que pertenezcan a esos grupos de búsqueda.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            ¿Deseas eliminar{" "}
            <span className="font-semibold text-foreground">
              {selectedGroupCount} grupo{selectedGroupCount === 1 ? "" : "s"}
            </span>
            {" "}completo{selectedGroupCount === 1 ? "" : "s"}?
          </p>
          {groupDeleteError ? <p className="text-sm text-destructive">{groupDeleteError}</p> : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setGroupDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleGroupDeleteConfirm()}
              disabled={groupDeleteLoading}
            >
              {groupDeleteLoading ? (
                <>
                  <IconLoader className="mr-2 size-4 animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <IconTrash className="mr-2 size-4" />
                  Eliminar grupos
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Historial del prospecto</DialogTitle>
            <DialogDescription>
              {historyProspect ? historyProspect.display_name ?? "Prospecto" : "Sin prospecto seleccionado"}
            </DialogDescription>
          </DialogHeader>
          <Tabs
            value={historyTab}
            onValueChange={(value) => setHistoryTab(value as "timeline" | "envios" | "audit")}
            className="mt-4"
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="envios">Envíos</TabsTrigger>
              <TabsTrigger value="audit">Auditoría</TabsTrigger>
            </TabsList>
            <TabsContent value="timeline" className="mt-4">
              {timelineError ? (
                <p className="text-sm text-destructive">{timelineError}</p>
              ) : (
                <div className="max-h-[50vh] space-y-3 overflow-y-auto">
                  {timelineLoading ? (
                    <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                      <IconLoader className="size-4 animate-spin" />
                      Cargando timeline...
                    </p>
                  ) : null}
                  {!timelineLoading && !timelineEntries.length ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">Sin eventos registrados.</p>
                  ) : null}
                  {!timelineLoading
                    ? timelineEntries.map((entry) => (
                        <div key={entry.id} className="rounded-lg border bg-muted/30 p-3 text-sm shadow-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant={contactStatusVariant(entry.estado)}>
                              {contactStatusLabel(entry.estado)}
                            </Badge>
                            <span className="text-xs text-muted-foreground">{formatDate(entry.creado_en)}</span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {canalLabel(entry.canal)} · {formatContactLogDetail(entry)}
                          </p>
                          {entry.error ? (
                            <p className="mt-1 text-xs text-destructive">Error: {entry.error}</p>
                          ) : null}
                        </div>
                      ))
                    : null}
                </div>
              )}
            </TabsContent>
            <TabsContent value="envios" className="mt-4">
              {historyError ? (
                <p className="text-sm text-destructive">{historyError}</p>
              ) : (
                <div className="max-h-[50vh] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Canal</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Detalle</TableHead>
                        <TableHead className="text-right">Procesado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historyLoading ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                            <IconLoader className="mr-2 inline size-4 animate-spin" />
                            Cargando historial...
                          </TableCell>
                        </TableRow>
                      ) : null}
                      {!historyLoading && !historyEntries.length ? (
                        <TableRow>
                          <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                            No hay envíos registrados para este prospecto.
                          </TableCell>
                        </TableRow>
                      ) : null}
                      {!historyLoading
                        ? historyEntries.map((envio) => (
                            <TableRow key={envio.id}>
                              <TableCell>
                                <Badge variant="outline">{canalLabel(envio.canal)}</Badge>
                              </TableCell>
                              <TableCell>
                                <Badge variant={contactStatusVariant(envio.estado)}>
                                  {contactStatusLabel(envio.estado)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {contactHistoryDetail(envio)}
                              </TableCell>
                              <TableCell className="text-right text-xs text-muted-foreground">
                                {formatDate(envio.procesado_en || envio.programado_en)}
                              </TableCell>
                            </TableRow>
                          ))
                        : null}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
            <TabsContent value="audit" className="mt-4">
              {auditError ? (
                <p className="text-sm text-destructive">{auditError}</p>
              ) : (
                <div className="max-h-[50vh] space-y-3 overflow-y-auto">
                  {auditLoading ? (
                    <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                      <IconLoader className="size-4 animate-spin" />
                      Cargando timeline...
                    </p>
                  ) : null}
                  {!auditLoading && !auditEntries.length ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Aún no hay cambios registrados para este prospecto.
                    </p>
                  ) : null}
                  {!auditLoading
                    ? auditEntries.map((entry) => {
                        const changes = extractAuditChanges(entry)
                        return (
                          <div key={entry.id} className="rounded-lg border bg-muted/30 p-3 text-sm shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-medium">{auditActionLabel(entry.accion)}</div>
                              <span className="text-xs text-muted-foreground">{formatDate(entry.realizado_en)}</span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Actor: {formatAuditActor(entry.realizado_por)}
                            </p>
                            {changes.length ? (
                              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                                {changes.map((change) => (
                                  <li key={`${entry.id}-${change}`}>{change}</li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        )
                      })
                    : null}
                </div>
              )}
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setHistoryDialogOpen(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={limitErrorDialog.open}
        onOpenChange={(open) => {
          if (!open) {
            setLimitErrorDialog({ open: false, message: "" })
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Límite excedido</DialogTitle>
            <DialogDescription>
              {limitErrorDialog.message ||
                "La operación supera el límite permitido. Divide la selección en lotes más pequeños e inténtalo de nuevo."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button
              onClick={() => setLimitErrorDialog({ open: false, message: "" })}
              className="min-w-32"
            >
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={verificationDialog.open}
        onOpenChange={(open) => {
          if (verificationDialog.status === "loading") return
          if (!open) {
            setVerificationDialog((prev) => ({ ...prev, open: false }))
          }
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          onEscapeKeyDown={(event) => {
            if (verificationDialog.status === "loading") {
              event.preventDefault()
            }
          }}
          onPointerDownOutside={(event) => {
            if (verificationDialog.status === "loading") {
              event.preventDefault()
            }
          }}
        >
          <DialogHeader>
            <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full border bg-muted/40">
              {verificationDialog.status === "loading" ? (
                <IconLoader className="size-7 animate-spin text-muted-foreground" />
              ) : verificationDialog.status === "success" ? (
                <IconCircleCheck className="size-7 text-emerald-600" />
              ) : (
                <IconAlertTriangle className="size-7 text-amber-600" />
              )}
            </div>
            <DialogTitle className="text-center">{verificationDialog.title}</DialogTitle>
            <DialogDescription className="text-center">
              {verificationDialog.message || "Procesando solicitud..."}
            </DialogDescription>
          </DialogHeader>
          {verificationDialog.results?.length ? (
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead><tr><th>Prospecto</th><th>Teléfono</th><th>Correo</th></tr></thead>
                <tbody>
                  {verificationDialog.results.map((row) => (
                    <tr key={row.id} className="border-t">
                      <td className="py-2 pr-2">{row.name}</td>
                      <td className="py-2 pr-2">
                        {row.phoneStatus ? <LookupStatusBadge status={row.phoneStatus} /> : "Sin resultado"}
                        {row.phoneStatus === "verificado" ? (
                          <div className="text-xs text-muted-foreground">{carrierLabel(row.carrierType) || "Tipo indeterminado"}</div>
                        ) : null}
                      </td>
                      <td className="py-2">
                        {row.emailStatus ? <EmailLookupStatusBadge status={row.emailStatus} /> : "Sin resultado"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <DialogFooter className="sm:justify-center">
            <Button
              onClick={() => setVerificationDialog((prev) => ({ ...prev, open: false }))}
              className="min-w-32"
              disabled={verificationDialog.status === "loading"}
            >
              {verificationDialog.status === "loading" ? "Procesando..." : "Entendido"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProspeccionContactDrawer
        open={contactDrawerOpen && Boolean(contactDrawerData)}
        onOpenChange={handleContactDrawerOpenChange}
        data={contactDrawerData}
        onPromote={handlePromoteFromDrawer}
      />
    </div>
  )
}

function LookupStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) {
    return (
      <Badge variant="outline" className={cn(LOOKUP_STATUS_CLASSNAMES.pendiente, className)}>
        Pendiente
      </Badge>
    )
  }
  const normalized = status.toLowerCase()
  const label = LOOKUP_STATUS_LABELS[normalized] ?? status
  const tone = LOOKUP_STATUS_CLASSNAMES[normalized] ?? LOOKUP_STATUS_CLASSNAMES.pendiente
  return <Badge variant="outline" className={cn(tone, className)}>{label}</Badge>
}

function isFriendlyLimitError(message: string) {
  const normalized = message.toLowerCase()
  return (
    normalized.includes("máximo") ||
    normalized.includes("maximo") ||
    normalized.includes("límite") ||
    normalized.includes("limite") ||
    normalized.includes("divide el proceso en lotes") ||
    normalized.includes("maximum") ||
    normalized.includes("at most") ||
    normalized.includes("too_long") ||
    normalized.includes("too long")
  )
}

function EmailLookupStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) {
    return (
      <Badge variant="outline" className={cn(EMAIL_LOOKUP_STATUS_CLASSNAMES.pendiente, className)}>
        Pendiente
      </Badge>
    )
  }
  const normalized = status.toLowerCase()
  const label = EMAIL_LOOKUP_STATUS_LABELS[normalized] ?? status
  const tone = EMAIL_LOOKUP_STATUS_CLASSNAMES[normalized] ?? EMAIL_LOOKUP_STATUS_CLASSNAMES.pendiente
  return <Badge variant="outline" className={cn(tone, className)}>{label}</Badge>
}

function WebsiteLookupStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) {
    return (
      <Badge variant="outline" className={cn(WEBSITE_LOOKUP_STATUS_CLASSNAMES.pendiente, className)}>
        Pendiente
      </Badge>
    )
  }
  const normalized = status.toLowerCase()
  const label = WEBSITE_LOOKUP_STATUS_LABELS[normalized] ?? status
  const tone = WEBSITE_LOOKUP_STATUS_CLASSNAMES[normalized] ?? WEBSITE_LOOKUP_STATUS_CLASSNAMES.pendiente
  return <Badge variant="outline" className={cn(tone, className)}>{label}</Badge>
}

function formatDate(value?: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return DATE_TIME_FORMATTER.format(date)
}

function formatScraperStatus(value?: string | null) {
  const normalized = (value || "").toLowerCase()
  if (!normalized) return "Lanzado"
  return SCRAPER_STATUS_LABELS[normalized] ?? value ?? "Lanzado"
}

function resolveConEnvio(
  modo: ConEnvioModoFilter,
  canales: ConEnvioCanalFilter[]
): boolean | undefined {
  if (modo === "si") return true
  if (modo === "no") return false
  if (canales.length) return true
  return undefined
}

function buildEnvioCountFilters(filters: Filters) {
  const correo = normalizeMinMaxPair(
    parseCountValue(filters.enviosCorreoMin),
    parseCountValue(filters.enviosCorreoMax)
  )
  const whatsapp = normalizeMinMaxPair(
    parseCountValue(filters.enviosWhatsappMin),
    parseCountValue(filters.enviosWhatsappMax)
  )
  const voz = normalizeMinMaxPair(
    parseCountValue(filters.enviosVozMin),
    parseCountValue(filters.enviosVozMax)
  )
  return {
    enviosCorreoMin: correo.min,
    enviosCorreoMax: correo.max,
    enviosWhatsappMin: whatsapp.min,
    enviosWhatsappMax: whatsapp.max,
    enviosVozMin: voz.min,
    enviosVozMax: voz.max,
  }
}

function getProspectoEnvioCanales(
  indicator?: ProspectoContactIndicators,
  allowedCanales?: ConEnvioCanalFilter[]
) {
  if (!indicator?.canales || typeof indicator.canales !== "object") return []
  const order: Record<string, number> = { correo: 0, whatsapp: 1, llamada: 2 }
  const allowed = new Set<ConEnvioCanalFilter>(
    (allowedCanales ?? [])
      .map((value) => normalizeEnvioCanal(value))
      .filter((value): value is ConEnvioCanalFilter => value !== null)
  )
  const merged = new Map<ConEnvioCanalFilter, number>()
  for (const [canal, raw] of Object.entries(indicator.canales)) {
    const normalized = normalizeEnvioCanal(canal)
    if (!normalized) continue
    const total = Number(raw?.total ?? 0)
    merged.set(normalized, (merged.get(normalized) ?? 0) + Math.max(0, total))
  }
  return Array.from(merged.entries())
    .map(([canal, total]) => ({ canal, total }))
    .filter((row) => (allowed.size > 0 ? allowed.has(row.canal) : true))
    .filter((row) => row.total > 0)
    .sort((a, b) => {
      const ao = order[a.canal] ?? 99
      const bo = order[b.canal] ?? 99
      if (ao !== bo) return ao - bo
      return b.total - a.total
    })
}

function formatContactLogDetail(entry: ContactoLog) {
  const detail = isRecord(entry.detalle) ? entry.detalle : {}
  const parts: string[] = []
  const candidates = ["status", "reason", "email", "phone", "telefono", "action", "detail"]
  for (const key of candidates) {
    const raw = detail[key]
    if (typeof raw === "string" && raw.trim().length) {
      parts.push(raw.trim())
    }
  }
  const sid = detail["sid"]
  if (typeof sid === "string" && sid.trim().length) {
    parts.push(`SID ${sid.trim()}`)
  } else if (entry.envio_id) {
    parts.push("Envío registrado")
  }
  return parts.length ? parts.join(" · ") : "—"
}

function carrierLabel(value: string | null | undefined) {
  if (!value) return ""
  const normalized = value.toLowerCase()
  switch (normalized) {
    case "mobile":
      return "Móvil"
    case "landline":
      return "Línea fija"
    case "voip":
      return "VoIP"
    case "toll_free":
      return "Toll-free"
    case "premium_rate":
      return "Premium"
    case "shared_cost":
      return "Costo compartido"
    case "short_code":
      return "Código corto"
    case "pager":
      return "Pager"
    case "uan":
      return "UAN"
    case "voicemail":
      return "Voicemail"
    case "personal_number":
      return "Número personal"
    default:
      return normalized
  }
}

function buildWebsiteHref(value: string | null | undefined): string | null {
  const raw = (value || "").trim()
  if (!raw) return null
  try {
    const absolute = new URL(raw)
    return absolute.toString()
  } catch {
    try {
      const prefixed = new URL(`https://${raw}`)
      return prefixed.toString()
    } catch {
      return null
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function extractProspectoNotes(metadata: unknown): string | null {
  if (!isRecord(metadata)) {
    return null
  }
  const value = metadata["notas"]
  if (typeof value !== "string") {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length ? trimmed : null
}

function extractProspectoCampaignName(metadata: unknown): string | null {
  if (!isRecord(metadata)) {
    return null
  }
  for (const key of ["campana_nombre", "campaign_name", "campana", "campaign"] as const) {
    const value = metadata[key]
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed.length) {
        return trimmed
      }
    }
  }
  return null
}

function normalizeBusquedaLabel(value: string | null | undefined): string | null {
  const base = (value ?? "").trim()
  if (!base) return null
  const cleaned = base.replace(/\s*\(recuperada desde resultados\)\s*/gi, "").trim()
  return cleaned || null
}

function sanitizeQueryDisplayLabel(value: string | null | undefined): string | null {
  const normalized = normalizeBusquedaLabel(value)
  if (!normalized) return null
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)) {
    return null
  }
  return normalized
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length ? trimmed : null
}

function extractProspectoQueryValue(
  metadata: unknown,
  fuenteBusqueda?: string | null,
  busquedaRef?: string | null
): string | null {
  const fuente = normalizeBusquedaLabel(fuenteBusqueda)
  const ref = normalizeBusquedaLabel(busquedaRef)
  if (ref) {
    return ref
  }
  if (isRecord(metadata)) {
    const query = normalizeBusquedaLabel(readTrimmedString(metadata["query"]))
    if (query) {
      return query
    }
    const busquedaQuery = normalizeBusquedaLabel(readTrimmedString(metadata["busqueda_query"]))
    if (busquedaQuery) {
      return busquedaQuery
    }
    const busquedaMeta = metadata["busqueda_meta"]
    if (isRecord(busquedaMeta)) {
      const nestedQuery = normalizeBusquedaLabel(readTrimmedString(busquedaMeta["query"]))
      if (nestedQuery) {
        return nestedQuery
      }
      const advanced = busquedaMeta["advanced_filters"]
      if (isRecord(advanced)) {
        const textoBusqueda = normalizeBusquedaLabel(readTrimmedString(advanced["texto_busqueda"]))
        if (textoBusqueda) {
          return textoBusqueda
        }
      }
    }
    const busquedaId = normalizeBusquedaLabel(readTrimmedString(metadata["busqueda_id"]))
    if (busquedaId) {
      return busquedaId
    }
  }
  return fuente
}

function extractProspectoQueryLabel(
  metadata: unknown,
  fuenteBusqueda: string | null | undefined,
  busquedaRef: string | null | undefined,
  queryLabelMap: ReadonlyMap<string, string>
): string | null {
  const rawValue = extractProspectoQueryValue(metadata, fuenteBusqueda, busquedaRef)
  if (!rawValue) {
    return null
  }
  const mappedValue = normalizeBusquedaLabel(queryLabelMap.get(rawValue) ?? rawValue)
  if (mappedValue && !sanitizeQueryDisplayLabel(mappedValue) && sanitizeQueryDisplayLabel(rawValue)) {
    return sanitizeQueryDisplayLabel(rawValue)
  }
  return sanitizeQueryDisplayLabel(mappedValue)
}

function auditActionLabel(action: string): string {
  switch (action) {
    case "insert":
      return "Prospecto creado"
    case "delete":
      return "Prospecto eliminado"
    default:
      return "Campos actualizados"
  }
}

function formatAuditActor(value?: string | null): string {
  if (!value) {
    return "Sistema"
  }
  return value
}

function extractAuditChanges(entry: ProspectoAuditEntry): string[] {
  if (entry.accion !== "update") {
    return []
  }
  const before = isRecord(entry.cambios?.before) ? (entry.cambios.before as Record<string, unknown>) : null
  const after = isRecord(entry.cambios?.after) ? (entry.cambios.after as Record<string, unknown>) : null
  if (!before || !after) {
    return []
  }
  const trackedFields: Array<{
    key: string
    label: string
    formatter?: (value: unknown) => string
  }> = [
    { key: "display_name", label: "Nombre" },
    { key: "phone", label: "Teléfono" },
    { key: "email", label: "Correo" },
    { key: "segmento", label: "Segmento" },
    {
      key: "lookup_status",
      label: "Estado telefónico",
      formatter: formatLookupStatusValue,
    },
  ]
  const changes: string[] = []
  trackedFields.forEach(({ key, label, formatter }) => {
    const prevValue = formatter ? formatter(before[key]) : formatAuditValue(before[key])
    const nextValue = formatter ? formatter(after[key]) : formatAuditValue(after[key])
    if (prevValue !== nextValue) {
      changes.push(`${label}: ${prevValue} → ${nextValue}`)
    }
  })
  const prevStage = readStageFromRow(before)
  const nextStage = readStageFromRow(after)
  if (prevStage !== nextStage) {
    changes.push(`Etapa: ${formatStageLabel(prevStage)} → ${formatStageLabel(nextStage)}`)
  }
  const prevNotas = readNotesFromRow(before)
  const nextNotas = readNotesFromRow(after)
  if (prevNotas !== nextNotas) {
    changes.push(`Notas: ${prevNotas ?? "—"} → ${nextNotas ?? "—"}`)
  }
  return changes.slice(0, 5)
}

function formatAuditValue(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim()
    return trimmed.length ? trimmed : "—"
  }
  if (typeof value === "number") {
    return value.toString()
  }
  if (typeof value === "boolean") {
    return value ? "Sí" : "No"
  }
  if (value === null || value === undefined) {
    return "—"
  }
  return String(value)
}

function pickLocationText(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value !== "string") continue
    const trimmed = value.trim()
    if (trimmed.length) return trimmed
  }
  return null
}

function extractMetadataLocation(
  metadata: Record<string, unknown> | null | undefined
): { estado: string | null; municipio: string | null; country: string | null } {
  if (!metadata || typeof metadata !== "object") {
    return { estado: null, municipio: null, country: null }
  }
  const root = metadata as Record<string, unknown>
  const ubicacion = isRecord(root["ubicacion"]) ? (root["ubicacion"] as Record<string, unknown>) : null
  const geo = isRecord(root["geo"]) ? (root["geo"] as Record<string, unknown>) : null
  const location = isRecord(root["location"]) ? (root["location"] as Record<string, unknown>) : null
  const sources = [root, ubicacion, geo, location].filter((value): value is Record<string, unknown> => Boolean(value))
  const read = (...keys: string[]) => {
    for (const source of sources) {
      for (const key of keys) {
        const value = source[key]
        if (typeof value !== "string") continue
        const trimmed = value.trim()
        if (trimmed.length) return trimmed
      }
    }
    return null
  }
  return {
    estado: read("estado_nombre", "state_name", "nom_ent", "entidad", "state", "estado"),
    municipio: read("municipio_nombre", "municipality_name", "nom_mun", "municipio", "city", "localidad"),
    country: read("country_name", "pais_nombre", "pais", "country", "country_name"),
  }
}

function readStageFromRow(row: Record<string, unknown> | null): string | null {
  if (!row) {
    return null
  }
  const metadata = row["metadata"]
  if (!isRecord(metadata)) {
    return null
  }
  const stage = metadata["stage"]
  if (typeof stage === "string" && stage.trim().length) {
    return stage.trim()
  }
  return null
}

function formatStageLabel(stage: string | null | undefined): string {
  if (!stage) {
    return "Sin etapa"
  }
  const normalized = stage.toLowerCase() as ProspeccionStage
  return STAGE_LABELS[normalized] ?? stage
}

function formatLookupStatusValue(value: unknown): string {
  if (typeof value !== "string") {
    return formatAuditValue(value)
  }
  const normalized = value.toLowerCase()
  return LOOKUP_STATUS_LABELS[normalized] ?? value
}

function readNotesFromRow(row: Record<string, unknown> | null): string | null {
  if (!row) {
    return null
  }
  return extractProspectoNotes(row["metadata"])
}
