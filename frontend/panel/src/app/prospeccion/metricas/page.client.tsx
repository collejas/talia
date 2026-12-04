"use client"

import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import {
  IconDownload,
  IconFileSpreadsheet,
  IconLoader,
} from "@tabler/icons-react"
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  getProspeccionMetricas,
  getContactoBatchResumen,
  listContactoBatches,
  listContactoEnvios,
  listProspeccionListas,
  listContactoTemplates,
  downloadProspeccionMetricasXlsx,
  type ContactoBatch,
  type ContactoBatchResumen,
  type ContactoEnvio,
  type ProspeccionLista,
  type ContactoTemplate,
  type ProspeccionMetricasResponse,
  type ProspeccionCampanaAtribucionItem,
} from "@/lib/prospeccion/prospectos-client"

const RECIPIENTS_PAGE_SIZE = 100
const RECIPIENTS_MAX_OFFSET = 10_000

const moneyPrecise = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 4, maximumFractionDigits: 4 })
const number = new Intl.NumberFormat("es-MX")
const shortDate = new Intl.DateTimeFormat("es-MX", { month: "short", day: "2-digit" })

function stripHtmlToText(value: string) {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
}

function getTemplateText(template: ContactoTemplate) {
  const raw = template.cuerpo_texto?.trim() || template.cuerpo_html?.trim() || ""
  if (!raw) return ""
  const normalized = stripHtmlToText(raw)
  return normalized.length > 600 ? `${normalized.slice(0, 600)}...` : normalized
}

function formatContactStatus(status: string | null | undefined) {
  const normalized = (status || "").trim().toLowerCase()
  const labels: Record<string, string> = {
    en_cola: "En cola",
    verificando_envio: "Verificando envío",
    pendiente: "Pendiente",
    procesando: "Preparando",
    en_proceso: "Preparando",
    enviado: "Enviado",
    entregado: "Entregado",
    leido: "Leído",
    respondido: "Respondió",
    completado: "Completado",
    fallido: "Fallido",
    error: "Fallido",
    omitido: "No contactado",
    suprimido: "No contactado",
    cancelado: "Cancelado",
  }
  return labels[normalized] || status || "Sin estado"
}

function getRecipientLabel(envio: ContactoEnvio, index: number) {
  const detail = envio.detalle && typeof envio.detalle === "object" ? envio.detalle : null
  if (detail) {
    const candidate = ["display_name", "nombre", "nombre_comercial", "empresa", "email", "phone"]
      .map((key) => detail[key])
      .find((value) => typeof value === "string" && value.trim())
    if (typeof candidate === "string") return candidate.trim()
  }
  return `Destinatario ${index + 1}`
}

function getRecipientContact(envio: ContactoEnvio, field: "phone" | "email") {
  const value = envio.detalle?.[field]
  return typeof value === "string" && value.trim() ? value.trim() : "—"
}

function getEnvioFailureReason(envio: ContactoEnvio) {
  const detail = envio.detalle && typeof envio.detalle === "object" ? envio.detalle : null
  const providerCode = detail
    ? [detail.meta_error_code, detail.error_code]
        .find((value) => typeof value === "string" && value.trim())
    : null
  const candidate = detail
    ? [
        detail.meta_error_message,
        detail.meta_error_details,
        detail.error,
        detail.motivo,
        detail.message,
      ].find((value) => typeof value === "string" && value.trim())
    : null
  const reason = typeof candidate === "string" ? candidate.trim() : ""
  const fallbackCode = typeof envio.error === "string" && envio.error.trim() ? envio.error.trim() : ""
  const code = typeof providerCode === "string" && providerCode.trim() ? providerCode.trim() : fallbackCode
  if (reason && code && !reason.startsWith(code)) return `${code}: ${reason}`
  return reason || code || null
}

function getBatchContentLabel(batch: ContactoBatch) {
  const metadata = batch.metadata && typeof batch.metadata === "object" ? batch.metadata : {}
  const programacion = batch.programacion && typeof batch.programacion === "object" ? batch.programacion : {}
  const channelConfig = metadata.canales_config
  if (channelConfig && typeof channelConfig === "object") {
    const labels = Object.values(channelConfig).flatMap((config) => {
      if (!config || typeof config !== "object") return []
      const label = config.template_label
      return typeof label === "string" && label.trim() ? [label.trim()] : []
    })
    if (labels.length) return [...new Set(labels)].join(" · ")
  }
  const candidate = [
    metadata.template_nombre,
    metadata.template_name,
    metadata.template_label,
    metadata.whatsapp_template_name_snapshot,
    metadata.correo_asunto,
    metadata.whatsapp_mensaje,
    metadata.llamada_notas,
    programacion.template_nombre,
    programacion.template_name,
  ].find((value) => typeof value === "string" && value.trim())
  return typeof candidate === "string" ? candidate.trim() : "Contenido no identificado"
}

function escapeCsvValue(value: string | number | null | undefined) {
  if (value === null || value === undefined) return ""
  const normalized = String(value).replace(/"/g, '""')
  return /[",\n]/.test(normalized) ? `"${normalized}"` : normalized
}

function buildCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [headers.map((header) => escapeCsvValue(header)).join(",")]
  for (const row of rows) {
    lines.push(row.map((value) => escapeCsvValue(value)).join(","))
  }
  return lines.join("\n")
}

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
  downloadBlob(filename, blob)
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.setAttribute("download", filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

type PeriodPreset = "actual" | "7" | "30" | "90" | "mes" | "personalizado"
const DEFAULT_PERIOD = "7"

function formatDateInput(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function getPeriodDates(preset: Exclude<PeriodPreset, "personalizado">) {
  const today = new Date()
  const to = formatDateInput(today)
  if (preset === "actual") return { from: to, to }
  const fromDate = new Date(today)
  if (preset === "mes") {
    fromDate.setDate(1)
  } else {
    fromDate.setDate(today.getDate() - (Number(preset) - 1))
  }
  return { from: formatDateInput(fromDate), to }
}

export default function ProspeccionMetricasPageClient() {
  const [activeTab, setActiveTab] = useState<"campanas" | "campanas_whatsapp" | "campanas_voz" | "frases">("campanas")
  const [isSummaryView, setIsSummaryView] = useState(true)
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>(DEFAULT_PERIOD)
  const [hydrated, setHydrated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshRequest, setRefreshRequest] = useState(0)
  const [refreshPaused, setRefreshPaused] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<ProspeccionMetricasResponse | null>(null)
  const [campaignTimeseries, setCampaignTimeseries] = useState<ProspeccionMetricasResponse["campanas_correo"]["timeseries"]>([])
  const [campaignTimeseriesLoading, setCampaignTimeseriesLoading] = useState(false)
  const [campaignTimeseriesError, setCampaignTimeseriesError] = useState<string | null>(null)

  const [templates, setTemplates] = useState<ContactoTemplate[]>([])

  const [dateFrom, setDateFrom] = useState(() => getPeriodDates(DEFAULT_PERIOD).from)
  const [dateTo, setDateTo] = useState(() => getPeriodDates(DEFAULT_PERIOD).to)
  const [canal, setCanal] = useState<"todos" | "correo" | "whatsapp" | "llamada">("todos")
  const [tableSort, setTableSort] = useState<{ key: string; dir: "asc" | "desc" }>({
    key: "envios_totales",
    dir: "desc",
  })
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null)
  const [selectedCampaignName, setSelectedCampaignName] = useState<string | null>(null)
  const [campaignBatches, setCampaignBatches] = useState<ContactoBatch[]>([])
  const [campaignBatchesLoading, setCampaignBatchesLoading] = useState(false)
  const [contactListsById, setContactListsById] = useState<Record<string, ProspeccionLista>>({})
  const [selectedBatch, setSelectedBatch] = useState<ContactoBatch | null>(null)
  const [selectedBatchSummary, setSelectedBatchSummary] = useState<ContactoBatchResumen | null>(null)
  const [batchEnvios, setBatchEnvios] = useState<ContactoEnvio[]>([])
  const [batchEnviosLoading, setBatchEnviosLoading] = useState(false)
  const [batchEnviosTotal, setBatchEnviosTotal] = useState(0)
  const [batchEnviosOffset, setBatchEnviosOffset] = useState(0)
  const [batchEnviosError, setBatchEnviosError] = useState<string | null>(null)
  const selectedBatchId = selectedBatch?.id
  useEffect(() => {
    setHydrated(true)
  }, [])

  useEffect(() => {
    let cancelled = false
    const loadFilters = async () => {
      try {
        const templatesResponse = await listContactoTemplates()
        if (cancelled) return
        setTemplates(Array.isArray(templatesResponse.items) ? templatesResponse.items : [])
      } catch {
        if (!cancelled) {
          setTemplates([])
        }
      }
    }
    void loadFilters()
    return () => {
      cancelled = true
    }
  }, [])

  const templateTextByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const template of templates) {
      const text = getTemplateText(template)
      if (!text) continue
      if (template.id) map.set(`id:${template.id}`, text)
      if (template.slug) map.set(`slug:${template.slug.toLowerCase()}`, text)
      if (template.nombre) map.set(`name:${template.nombre.toLowerCase()}`, text)
    }
    return map
  }, [templates])

  const resolveTemplateTooltip = useCallback(
    (item: ProspeccionCampanaAtribucionItem) => {
      const byId = item.template_id ? templateTextByKey.get(`id:${item.template_id}`) : null
      const bySlug = item.template_slug ? templateTextByKey.get(`slug:${item.template_slug.toLowerCase()}`) : null
      const byName = item.template_nombre ? templateTextByKey.get(`name:${item.template_nombre.toLowerCase()}`) : null
      return byId || bySlug || byName || "Sin texto de plantilla disponible."
    },
    [templateTextByKey],
  )

  useEffect(() => {
    const controller = new AbortController()
    let retryTimer: number | undefined

    const loadMetrics = async (attempt: number) => {
      try {
        const response = await getProspeccionMetricas({
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          canal,
          limit: 500,
          include_campaign_timeseries: false,
          include_whatsapp_timeseries: false,
          include_whatsapp_channels: canal === "todos" || canal === "whatsapp",
          lite: false,
        }, controller.signal)
        if (controller.signal.aborted) return
        setData(response)
        if (response.warnings?.includes("email_attribution_pending")) {
          if (attempt < 12) {
            retryTimer = window.setTimeout(() => void loadMetrics(attempt + 1), 5000)
          } else {
            setRefreshPaused(true)
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : "No se pudieron cargar las métricas.")
        setData(null)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    setLoading(true)
    setData(null)
    setError(null)
    setRefreshPaused(false)
    void loadMetrics(0)
    return () => {
      controller.abort()
      window.clearTimeout(retryTimer)
    }
  }, [dateFrom, dateTo, canal, refreshRequest])

  const campaignMetricsPending = data?.warnings?.includes("email_attribution_pending") ?? false
  const emailResultsPending = campaignMetricsPending && (canal === "todos" || canal === "correo")
  const metricWarnings = data?.warnings?.filter((warning) => warning !== "email_attribution_pending")
  const showEmptyEmailPeriod =
    !loading && !error && (canal === "todos" || canal === "correo") &&
    data?.campanas_correo?.items.length === 0 &&
    !data.warnings?.some((warning) => warning.startsWith("email_attribution_"))

  const loadCampaignTimeseries = useCallback(async (signal: AbortSignal) => {
    setCampaignTimeseriesLoading(true)
    setCampaignTimeseriesError(null)
    try {
      const response = await getProspeccionMetricas({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        canal: "correo",
        limit: 500,
        include_campaign_timeseries: true,
        include_whatsapp_timeseries: false,
        include_whatsapp_channels: false,
        lite: false,
      }, signal)
      if (signal.aborted) return
      setCampaignTimeseries(response.campanas_correo?.timeseries ?? response.campanas.timeseries ?? [])
    } catch (err) {
      if (signal.aborted) return
      setCampaignTimeseries([])
      setCampaignTimeseriesError(err instanceof Error ? err.message : "No se pudo cargar la serie temporal.")
    } finally {
      if (!signal.aborted) setCampaignTimeseriesLoading(false)
    }
  }, [dateFrom, dateTo])

  useEffect(() => {
    setCampaignTimeseries([])
    setCampaignTimeseriesError(null)
    setCampaignTimeseriesLoading(false)
    if (!data || campaignMetricsPending || loading) return
    const controller = new AbortController()

    // La serie diaria es secundaria: esperar a que el resumen principal
    // termine evita ejecutar dos RPC pesadas de métricas al mismo tiempo.
    const timeoutId = window.setTimeout(() => {
      void loadCampaignTimeseries(controller.signal)
    }, 500)
    return () => {
      controller.abort()
      window.clearTimeout(timeoutId)
    }
  }, [data, campaignMetricsPending, loading, loadCampaignTimeseries])

  const campaignItems = useMemo(
    () => data?.campanas_correo?.items ?? data?.campanas.items ?? [],
    [data?.campanas_correo?.items, data?.campanas.items],
  )
  const voiceItems = useMemo(
    () => (data?.campanas?.items ?? []).filter((item) => (item.canal || "").trim().toLowerCase() === "llamada"),
    [data?.campanas?.items],
  )
  const voiceSummary = useMemo(
    () => voiceItems.reduce(
      (summary, item) => ({
        intentados: summary.intentados + (item.envios_totales || 0),
        realizadas: summary.realizadas + (item.envios_entregados || 0),
        respondieron: summary.respondieron + (item.envios_respondidos || 0),
        fallidos: summary.fallidos + (item.envios_fallidos || 0),
      }),
      { intentados: 0, realizadas: 0, respondieron: 0, fallidos: 0 },
    ),
    [voiceItems],
  )
  const summaryCampaign = data?.campanas_correo?.summary ?? data?.campanas.summary
  const whatsappSummary = data?.campanas_whatsapp?.summary
  const commercialSummary = data?.resultado_comercial_whatsapp?.summary
  const commercialOpportunityRate = commercialSummary?.conversaciones
    ? (commercialSummary.oportunidades / commercialSummary.conversaciones) * 100
    : 0
  const commercialItems = useMemo(
    () => data?.resultado_comercial_whatsapp?.items ?? [],
    [data?.resultado_comercial_whatsapp?.items],
  )
  const commercialDisplayItems = useMemo(() => {
    if (commercialItems.length) return commercialItems

    // El resultado comercial puede estar vacío aunque sí existan envíos.
    // En ese caso mostramos la campaña operativa para no ocultar la actividad
    // solo porque todavía no hubo conversaciones u oportunidades CRM.
    return (data?.campanas_whatsapp?.items ?? []).map((item) => ({
      campana_id: item.campana_id,
      campana_nombre: item.campana_nombre,
      canal: item.canal,
      envios: item.mensajes_salientes,
      entregados: item.mensajes_entregados,
      conversaciones: item.conversaciones_total,
      respondieron: item.conversaciones_respondidas,
      oportunidades: item.oportunidades_total,
      clientes: 0,
      costo_total: 0,
      costo_por_conversacion: null,
      costo_por_oportunidad: null,
      costo_adquisicion: null,
      pendientes_cobro: 0,
      costo_estado: "sin_datos",
      tasa_entrega_pct: item.mensajes_salientes > 0
        ? (item.mensajes_entregados / item.mensajes_salientes) * 100
        : 0,
      tasa_respuesta_pct: item.mensajes_salientes > 0
        ? (item.conversaciones_respondidas / item.mensajes_salientes) * 100
        : 0,
      tasa_cierre_pct: 0,
    }))
  }, [commercialItems, data?.campanas_whatsapp?.items])
  const summaryPhrases = data?.frases_whatsapp.summary
  const phraseCampaignGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        campana: string
        canal: string
        conversaciones: number
        oportunidades: number
        clientes: number
        gasto: number
        frases: NonNullable<ProspeccionMetricasResponse["frases_whatsapp"]["by_rule"]>
      }
    >()

    for (const item of data?.frases_whatsapp.by_rule ?? []) {
      const campana = item.campana_publicitaria?.trim() || "Sin campaña publicitaria"
      const current = groups.get(campana) ?? {
        campana,
        canal: item.canal_publicitario || "Sin canal",
        conversaciones: 0,
        oportunidades: 0,
        clientes: 0,
        gasto: 0,
        frases: [],
      }
      current.conversaciones += item.conversaciones_atribuidas
      current.oportunidades += item.oportunidades_creadas
      current.clientes += item.clientes
      current.gasto += item.gasto_publicitario
      current.frases.push(item)
      groups.set(campana, current)
    }

    return Array.from(groups.values()).sort((left, right) => right.oportunidades - left.oportunidades)
  }, [data?.frases_whatsapp.by_rule])
  const phraseSpendValue = summaryPhrases?.gasto_estado === "conciliado"
    ? moneyPrecise.format(summaryPhrases.gasto_publicitario)
    : summaryPhrases?.gasto_estado === "estimado"
    ? "Estimado"
    : "—"
  const phraseCpoValue = summaryPhrases?.cpo != null ? moneyPrecise.format(summaryPhrases.cpo) : "—"
  const phraseCacValue = summaryPhrases?.cac != null ? moneyPrecise.format(summaryPhrases.cac) : "—"
  const activeViewMeta: Record<
    "campanas" | "campanas_whatsapp" | "campanas_voz" | "frases",
    { title: string; description: string; badge: string }
  > = {
    campanas: {
      title: "Campañas correo",
      description: "Rendimiento de envíos de correo: entrega, aperturas, clics y sesiones atribuidas.",
      badge: number.format(summaryCampaign?.envios_totales ?? 0),
    },
    campanas_whatsapp: {
      title: "Campañas WhatsApp",
      description: "Enviados, entregados, respuestas y resultados comerciales atribuidos a campañas WhatsApp.",
      badge: number.format(whatsappSummary?.mensajes_salientes ?? 0),
    },
    campanas_voz: {
      title: "Resultados de Voz",
      description: "Llamadas realizadas, contestadas, no contestadas e interesados según los estados disponibles.",
      badge: number.format(voiceSummary.realizadas),
    },
    frases: {
      title: "Frases WhatsApp",
      description: "Atribución por regla, canal publicitario y oportunidades generadas.",
      badge: number.format(summaryPhrases?.conversaciones_atribuidas ?? 0),
    },
  }
  const campaignChartData = useMemo(
    () =>
      (campaignTimeseries ?? []).map((item) => ({
        ...item,
        fecha_label: shortDate.format(new Date(`${item.fecha}T00:00:00`)),
      })),
    [campaignTimeseries],
  )
  const topCards = useMemo(() => {
    const cards: Array<{ title: string; value: string; hint: string }> = []
    const isWhatsappFilter = canal === "whatsapp"
    const isVoiceFilter = canal === "llamada"
    if (isWhatsappFilter) {
      return cards
    } else if (isVoiceFilter) {
      return [
        { title: "Llamadas realizadas", value: number.format(voiceSummary.realizadas), hint: `${number.format(voiceSummary.intentados)} intentadas` },
        { title: "Respondieron", value: number.format(voiceSummary.respondieron), hint: "Interacciones registradas" },
        { title: "Fallidas", value: number.format(voiceSummary.fallidos), hint: "No completadas" },
      ]
    } else if (canal === "todos") {
      const totalEnvios = (summaryCampaign?.envios_totales ?? 0) + (whatsappSummary?.mensajes_salientes ?? 0)
      const totalRespondidos = (summaryCampaign?.envios_respondidos ?? 0) + (whatsappSummary?.conversaciones_respondidas ?? 0)
      cards.push(
        {
          title: "Envíos totales",
          value: number.format(totalEnvios),
          hint: `Correo ${number.format(summaryCampaign?.envios_totales ?? 0)} · WhatsApp ${number.format(whatsappSummary?.mensajes_salientes ?? 0)}`,
        },
        {
          title: "Entregados",
          value: number.format((summaryCampaign?.envios_entregados ?? 0) + (whatsappSummary?.mensajes_entregados ?? 0)),
          hint: `Correo ${number.format(summaryCampaign?.envios_entregados ?? 0)} · WhatsApp ${number.format(whatsappSummary?.mensajes_entregados ?? 0)}`,
        },
        {
          title: "Respuestas de campaña",
          value: number.format(totalRespondidos),
          hint: `Correo ${number.format(summaryCampaign?.envios_respondidos ?? 0)} · WhatsApp ${number.format(whatsappSummary?.conversaciones_respondidas ?? 0)}`,
        },
        {
          title: "Conversaciones atribuidas",
          value: number.format(commercialSummary?.conversaciones ?? 0),
          hint: "Conversaciones atribuidas a campañas WhatsApp",
        },
        {
          title: "Oportunidades atribuidas",
          value: number.format(commercialSummary?.oportunidades ?? 0),
          hint: "Oportunidades atribuidas a campañas",
        },
      )
    } else {
      const items = campaignItems
      const byChannel = items.reduce(
        (acc, item) => {
          const channel = (item.canal || "").trim().toLowerCase()
          if (channel === "whatsapp") acc.whatsapp += item.envios_totales || 0
          else if (channel === "correo") acc.correo += item.envios_totales || 0
          else if (channel === "llamada") acc.llamada += item.envios_totales || 0
          return acc
        },
        { whatsapp: 0, correo: 0, llamada: 0 },
      )
      const totalHint = `WA ${number.format(byChannel.whatsapp)} · Correo ${number.format(byChannel.correo)} · Voz ${number.format(byChannel.llamada)}`
      const deliveredByChannel = items.reduce(
        (acc, item) => {
          const channel = (item.canal || "").trim().toLowerCase()
          if (channel === "whatsapp") acc.whatsapp += item.envios_entregados || 0
          else if (channel === "correo") acc.correo += item.envios_entregados || 0
          else if (channel === "llamada") acc.llamada += item.envios_entregados || 0
          return acc
        },
        { whatsapp: 0, correo: 0, llamada: 0 },
      )
      const responsesByChannel = items.reduce(
        (acc, item) => {
          const channel = (item.canal || "").trim().toLowerCase()
          if (channel === "whatsapp") acc.whatsapp += item.envios_respondidos || 0
          else if (channel === "correo") acc.correo += item.envios_respondidos || 0
          else if (channel === "llamada") acc.llamada += item.envios_respondidos || 0
          return acc
        },
        { whatsapp: 0, correo: 0, llamada: 0 },
      )
      const deliveredHint = `WA ${number.format(deliveredByChannel.whatsapp)} · Correo ${number.format(deliveredByChannel.correo)} · Voz ${number.format(deliveredByChannel.llamada)}`
      const responsesHint = `WA ${number.format(responsesByChannel.whatsapp)} · Correo ${number.format(responsesByChannel.correo)} · Voz ${number.format(responsesByChannel.llamada)}`

      cards.push({
        title: "Envíos totales",
        value: number.format(summaryCampaign?.envios_totales ?? 0),
        hint: totalHint,
      })
      cards.push({
        title: "Entregados",
        value: number.format(summaryCampaign?.envios_entregados ?? 0),
        hint: deliveredHint,
      })
      cards.push({
        title: "Respuestas de campaña",
        value: number.format(summaryCampaign?.envios_respondidos ?? 0),
        hint: responsesHint,
      })
      cards.push({
        title: "Conversaciones atribuidas",
        value: number.format(summaryPhrases?.conversaciones_atribuidas ?? 0),
        hint: "Bloque frases WhatsApp",
      })
      cards.push({
        title: "Oportunidades atribuidas",
        value: number.format(summaryPhrases?.oportunidades_creadas ?? 0),
        hint: `${summaryPhrases?.tasa_conversacion_oportunidad_pct ?? 0}% conv→opp`,
      })
    }
    return cards
  }, [summaryCampaign, whatsappSummary, commercialSummary, summaryPhrases, campaignItems, canal, voiceSummary])

  const channelSummary = useMemo(() => {
    const items = campaignItems
    const normalize = (value: string | null | undefined) => (value || "").trim().toLowerCase()
    const channels: Array<"correo" | "whatsapp" | "llamada"> = ["correo", "whatsapp", "llamada"]
    const labelMap: Record<typeof channels[number], string> = {
      correo: "Correo",
      whatsapp: "WhatsApp",
      llamada: "Voz",
    }
    type ChannelSummaryRow = {
      canal: "correo" | "whatsapp" | "llamada"
      canal_label: string
      envios_totales: number
      envios_totales_stack: number
      envios_enviados: number
      envios_entregados: number
      envios_respondidos: number
      envios_fallidos: number
      envios_omitidos: number
      envios_sin_respuesta: number
      envios_otros_estados: number
      entrega_pct: number
      respuesta_pct: number
      open_rate: number
      click_rate: number
    }
    const rows: ChannelSummaryRow[] = channels.map((ch) => {
      const channelRows = items.filter((item) => normalize(item.canal) === ch)
      const envios_totales = channelRows.reduce((sum, r) => sum + (r.envios_totales || 0), 0)
      const envios_entregados = channelRows.reduce((sum, r) => sum + (r.envios_entregados || 0), 0)
      const envios_respondidos = channelRows.reduce((sum, r) => sum + (r.envios_respondidos || 0), 0)
      const envios_fallidos = channelRows.reduce((sum, r) => sum + (r.envios_fallidos || 0), 0)
      const envios_omitidos = channelRows.reduce((sum, r) => sum + (r.envios_omitidos || 0), 0)
      const envios_sin_respuesta = Math.max(0, envios_entregados - envios_respondidos)
      const envios_enviados = channelRows.reduce((sum, r) => sum + (r.envios_enviados || 0), 0)
      const envios_otros_estados = Math.max(
        0,
        envios_totales - (envios_enviados + envios_fallidos + envios_omitidos),
      )
      const envios_totales_stack = envios_totales
      const brevo_aperturas = channelRows.reduce((sum, r) => sum + (r.brevo_aperturas || 0), 0)
      const brevo_clicks = channelRows.reduce((sum, r) => sum + (r.brevo_clicks || 0), 0)
      const entrega_pct = envios_totales_stack > 0 ? Math.round((envios_entregados / envios_totales_stack) * 100) : 0
      const respuesta_pct = envios_totales_stack > 0 ? Math.round((envios_respondidos / envios_totales_stack) * 100) : 0
      const click_rate = envios_entregados > 0 ? Math.round((brevo_clicks / envios_entregados) * 100) : 0
      const open_rate = envios_entregados > 0 ? Math.round((brevo_aperturas / envios_entregados) * 100) : 0
      return {
        canal: ch,
        canal_label: labelMap[ch],
        envios_totales,
        envios_totales_stack,
        envios_enviados,
        envios_entregados,
        envios_respondidos,
        envios_fallidos,
        envios_omitidos,
        envios_sin_respuesta,
        envios_otros_estados,
        entrega_pct,
        respuesta_pct,
        open_rate,
        click_rate,
      }
    })

    if (whatsappSummary) {
      const whatsappTotal = whatsappSummary.mensajes_salientes ?? 0
      const whatsappRespondidos = whatsappSummary.conversaciones_respondidas ?? 0
      const whatsappEntregados = whatsappSummary.mensajes_entregados ?? 0
      const whatsappFallidos = whatsappSummary.mensajes_fallidos ?? 0
      const existingIndex = rows.findIndex((row) => row.canal === "whatsapp")
      const whatsappRow: ChannelSummaryRow = {
        canal: "whatsapp",
        canal_label: "WhatsApp",
        envios_totales: whatsappTotal,
        envios_totales_stack: whatsappTotal,
        envios_enviados: whatsappTotal,
        envios_entregados: whatsappEntregados,
        envios_respondidos: whatsappRespondidos,
        envios_fallidos: whatsappFallidos,
        envios_omitidos: 0,
        envios_sin_respuesta: Math.max(0, whatsappEntregados - whatsappRespondidos),
        envios_otros_estados: 0,
        entrega_pct: whatsappTotal > 0 ? Math.round((whatsappEntregados / whatsappTotal) * 100) : 0,
        respuesta_pct: whatsappTotal > 0 ? Math.round((whatsappRespondidos / whatsappTotal) * 100) : 0,
        open_rate: 0,
        click_rate: 0,
      }
      if (existingIndex >= 0) {
        rows[existingIndex] = whatsappRow
      } else {
        rows.push(whatsappRow)
      }
    }

    const channelOrder: Record<string, number> = { correo: 0, whatsapp: 1, llamada: 2 }
    return rows
      .filter((row) => row.envios_totales_stack > 0 || row.canal !== "whatsapp")
      .sort((a, b) => (channelOrder[a.canal] ?? 99) - (channelOrder[b.canal] ?? 99))
  }, [campaignItems, whatsappSummary])

  const sortedCampaignItems = useMemo(() => {
    const items = [...campaignItems]
    const dir = tableSort.dir === "asc" ? 1 : -1
    const key = tableSort.key
    const getVal = (item: typeof items[number]) => {
      switch (key) {
        case "campana_nombre":
          return item.campana_nombre ?? ""
        case "canal":
          return item.canal ?? ""
        case "template_nombre":
          return item.template_nombre ?? item.template_slug ?? ""
        case "envios_totales":
          return item.envios_totales || 0
        case "envios_omitidos":
          return item.envios_omitidos || 0
        case "envios_entregados":
          return item.envios_entregados || 0
        case "envios_respondidos":
          return item.envios_respondidos || 0
        case "entregados_sin_resp":
          return Math.max(0, (item.envios_entregados || 0) - (item.envios_respondidos || 0))
        case "tasa_entrega_pct":
          return item.tasa_entrega_pct || 0
        case "tasa_respuesta_pct": {
          if (item.envios_entregados > 0) {
            return (item.envios_respondidos / item.envios_entregados) * 100
          }
          return 0
        }
        case "tasa_respuesta_total_pct": {
          if (item.envios_totales > 0) {
            return (item.envios_respondidos / item.envios_totales) * 100
          }
          return 0
        }
        case "tasa_sin_respuesta_pct": {
          if (item.envios_entregados > 0) {
            return ((item.envios_entregados - item.envios_respondidos) / item.envios_entregados) * 100
          }
          return 0
        }
        case "brevo_aperturas":
          return item.brevo_aperturas || 0
        case "open_rate":
          return item.envios_entregados > 0 ? (item.brevo_aperturas / item.envios_entregados) * 100 : 0
        case "brevo_clicks":
          return item.brevo_clicks || 0
        case "click_rate":
          return item.envios_entregados > 0 ? (item.brevo_clicks / item.envios_entregados) * 100 : 0
        case "sesiones_utm":
          return item.sesiones_utm || 0
        default:
          return item.envios_totales || 0
      }
    }
    return items.sort((a, b) => {
      const av = getVal(a)
      const bv = getVal(b)
      if (typeof av === "string" || typeof bv === "string") {
        return String(av).localeCompare(String(bv)) * dir
      }
      return (Number(av) - Number(bv)) * dir
    })
  }, [campaignItems, tableSort])

  const campaignTotals = useMemo(() => {
    const items = campaignItems
    const totals = items.reduce(
      (acc, item) => {
        acc.envios_totales += item.envios_totales || 0
        acc.envios_omitidos += item.envios_omitidos || 0
        acc.envios_entregados += item.envios_entregados || 0
        acc.envios_respondidos += item.envios_respondidos || 0
        acc.brevo_aperturas += item.brevo_aperturas || 0
        acc.brevo_clicks += item.brevo_clicks || 0
        acc.sesiones_utm += item.sesiones_utm || 0
        return acc
      },
      {
        envios_totales: 0,
        envios_omitidos: 0,
        envios_entregados: 0,
        envios_respondidos: 0,
        brevo_aperturas: 0,
        brevo_clicks: 0,
        sesiones_utm: 0,
      },
    )
    return totals
  }, [campaignItems])

  const toggleSort = useCallback((key: string) => {
    setTableSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === "asc" ? "desc" : "asc" }
      }
      return { key, dir: "desc" }
    })
  }, [])

  const exportActiveCsv = useCallback(() => {
    if (!data) return
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
    if (activeTab === "campanas" || activeTab === "campanas_voz") {
      const exportItems = activeTab === "campanas_voz" ? voiceItems : campaignItems
      const csv = buildCsv(
        [
          "campana_id",
          "campana_nombre",
          "canal",
          "template_id",
          "template_slug",
          "template_nombre",
          "twilio_content_sid",
          "envios_totales",
          "envios_enviados",
          "envios_entregados",
          "envios_fallidos",
          "envios_omitidos",
          "envios_respondidos",
          "brevo_aperturas",
          "brevo_clicks",
          "sesiones_utm",
          "tasa_entrega_pct",
          "tasa_respuesta_pct",
          "click_to_session_pct",
        ],
        exportItems.map((item) => [
          item.campana_id,
          item.campana_nombre,
          item.canal,
          item.template_id,
          item.template_slug,
          item.template_nombre,
          item.twilio_content_sid,
          item.envios_totales,
          item.envios_enviados,
          item.envios_entregados,
          item.envios_fallidos,
          item.envios_omitidos,
          item.envios_respondidos,
          item.brevo_aperturas,
          item.brevo_clicks,
          item.sesiones_utm,
          item.tasa_entrega_pct,
          item.tasa_respuesta_pct,
          item.click_to_session_pct,
        ]),
      )
      downloadCsv(`prospeccion_metricas_${activeTab === "campanas_voz" ? "voz" : "campanas"}_${timestamp}.csv`, csv)
      return
    }
    if (activeTab === "campanas_whatsapp") {
      const rows = (data.campanas_whatsapp?.items ?? []).map((item) => [
        item.campana_id,
        item.campana_nombre,
        item.canal,
        item.mensajes_salientes,
        item.mensajes_con_evento_entrega,
        item.mensajes_entregados,
        item.mensajes_leidos,
        item.mensajes_fallidos,
        item.mensajes_sin_evento_entrega,
        item.mensajes_entrantes,
        item.conversaciones_respondidas,
        item.oportunidades_total,
        item.oportunidades_ganadas,
      ])
      const csv = buildCsv(
        ["campana_id", "campana_nombre", "canal", "mensajes_salientes", "mensajes_con_evento_entrega", "mensajes_entregados", "mensajes_leidos", "mensajes_fallidos", "mensajes_sin_evento_entrega", "mensajes_entrantes", "conversaciones_respondidas", "oportunidades_total", "oportunidades_ganadas"],
        rows,
      )
      downloadCsv(`prospeccion_metricas_whatsapp_${timestamp}.csv`, csv)
      return
    }
    const phraseRows = phraseCampaignGroups.flatMap((group) => [
      ["campana", group.campana, "", group.canal, group.oportunidades, group.clientes, group.gasto, group.oportunidades ? group.gasto / group.oportunidades : "", group.clientes ? group.gasto / group.clientes : ""],
      ...group.frases.map((item) => [
        "frase",
        group.campana,
        item.frase_objetivo || item.regla_nombre,
        item.canal_publicitario,
        item.oportunidades_creadas,
        item.clientes,
        item.gasto_publicitario,
        item.cpo ?? "",
        item.cac ?? "",
      ]),
    ])
    const csv = buildCsv(
      [
        "nivel",
        "campana_publicitaria",
        "frase_cta",
        "canal_publicitario",
        "oportunidades_creadas",
        "clientes",
        "gasto_publicitario",
        "cpo",
        "cac",
      ],
      phraseRows,
    )
    downloadCsv(`prospeccion_metricas_frases_${timestamp}.csv`, csv)
  }, [activeTab, data, campaignItems, voiceItems, phraseCampaignGroups])

  const exportXlsx = useCallback(async () => {
    try {
      const result = await downloadProspeccionMetricasXlsx({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        canal,
        limit: 2000,
      })
      downloadBlob(result.filename, result.blob)
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo exportar el XLSX."
      setError(message)
    }
  }, [dateFrom, dateTo, canal])

  const summaryChannelRows = useMemo(
    () =>
      channelSummary.map((row) => ({
        ...row,
        resultLabel: row.canal === "llamada" ? "Contestadas" : "Entregados",
        resultValue: row.envios_entregados,
        responseLabel: row.canal === "correo" ? "Aperturas" : "Respuestas",
        responseValue: row.canal === "correo" ? Math.round((row.open_rate / 100) * row.envios_entregados) : row.envios_respondidos,
      })),
    [channelSummary],
  )

  const openChannel = (channel: "correo" | "whatsapp" | "llamada") => {
    setIsSummaryView(false)
    setCanal(channel)
    setSelectedCampaignId(null)
    setSelectedCampaignName(null)
    setSelectedBatch(null)
    setActiveTab(channel === "whatsapp" ? "campanas_whatsapp" : channel === "llamada" ? "campanas_voz" : "campanas")
  }

  const openCampaignDetails = useCallback(async (campaignId: string | null | undefined, campaignName?: string | null) => {
    if (!campaignId) return
    setSelectedCampaignId(campaignId)
    setSelectedCampaignName(campaignName || "Campaña")
    setSelectedBatch(null)
    setSelectedBatchSummary(null)
    setBatchEnvios([])
    setCampaignBatchesLoading(true)
    try {
      const [response, listsResponse] = await Promise.all([
        listContactoBatches({
          campana_id: campaignId,
          limit: 100,
          include_resumen: true,
          include_total: false,
          order: "reciente",
        }),
        listProspeccionListas({ limit: 200, offset: 0 }),
      ])
      setCampaignBatches(Array.isArray(response.items) ? response.items : [])
      if (Array.isArray(listsResponse.items)) {
        const remainingOffsets = []
        for (let offset = listsResponse.items.length; offset < listsResponse.total; offset += 200) {
          remainingOffsets.push(offset)
        }
        const remainingPages = await Promise.all(
          remainingOffsets.map((offset) => listProspeccionListas({ limit: 200, offset })),
        )
        const allLists = [listsResponse, ...remainingPages].flatMap((page) => page.items || [])
        setContactListsById((previous) => ({
          ...previous,
          ...Object.fromEntries(allLists.map((list) => [list.id, list])),
        }))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los envíos de la campaña.")
      setCampaignBatches([])
    } finally {
      setCampaignBatchesLoading(false)
    }
  }, [])

  const openBatchDetails = (batch: ContactoBatch) => {
    setSelectedBatch(batch)
    setSelectedBatchSummary(null)
    setBatchEnvios([])
    setBatchEnviosOffset(0)
    setBatchEnviosTotal(0)
    setBatchEnviosError(null)
    setBatchEnviosLoading(true)
  }

  useEffect(() => {
    if (!selectedBatchId) return
    let cancelled = false
    void getContactoBatchResumen(selectedBatchId)
      .then((summary) => {
        if (!cancelled) setSelectedBatchSummary(summary)
      })
      .catch(() => {
        if (!cancelled) setSelectedBatchSummary(null)
      })
    return () => {
      cancelled = true
    }
  }, [selectedBatchId])

  useEffect(() => {
    if (!selectedBatchId) return
    const controller = new AbortController()
    setBatchEnviosLoading(true)
    setBatchEnviosError(null)
    void listContactoEnvios({
      batch_id: selectedBatchId,
      limit: RECIPIENTS_PAGE_SIZE,
      offset: batchEnviosOffset,
      include_sesiones_utm: false,
      order: "antiguo",
    }, controller.signal)
      .then(({ items, total }) => {
        if (controller.signal.aborted) return
        setBatchEnvios(items)
        setBatchEnviosTotal(total)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setBatchEnviosError(err instanceof Error ? err.message : "No se pudieron cargar los destinatarios del envío.")
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBatchEnviosLoading(false)
      })
    return () => controller.abort()
  }, [selectedBatchId, batchEnviosOffset])

  const closeCampaignDetails = useCallback(() => {
    setSelectedCampaignId(null)
    setSelectedCampaignName(null)
    setSelectedBatch(null)
    setSelectedBatchSummary(null)
    setBatchEnvios([])
  }, [])

  const closeBatchDetails = useCallback(() => {
    setSelectedBatch(null)
    setSelectedBatchSummary(null)
    setBatchEnvios([])
  }, [])

  const handlePeriodChange = (value: PeriodPreset) => {
    setPeriodPreset(value)
    if (value === "personalizado") return
    const dates = getPeriodDates(value)
    setDateFrom(dates.from)
    setDateTo(dates.to)
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-card px-5 py-6 text-foreground shadow-sm md:px-7">
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_180px] lg:items-center">
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Prospección</p>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Resultados</h1>
          </div>
          <div className="grid w-full min-w-0 max-w-[520px] grid-cols-4 justify-self-center gap-2">
            <button
              type="button"
              onClick={() => { setIsSummaryView(true); setCanal("todos") }}
              className={`flex h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-medium transition ${isSummaryView ? "bg-primary text-primary-foreground shadow-sm" : "border border-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              Resumen general
            </button>
            {([
              ["correo", "Correo"],
              ["whatsapp", "WhatsApp"],
              ["llamada", "Voz"],
            ] as const).map(([value, label]) => {
              const active = !isSummaryView && canal === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => openChannel(value)}
                  className={`flex h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-medium transition ${active ? "bg-primary text-primary-foreground shadow-sm" : "border border-border bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={periodPreset} onValueChange={(value) => handlePeriodChange(value as PeriodPreset)}>
            <SelectTrigger className="h-10 w-[172px] border-border bg-background text-xs text-foreground hover:bg-muted">
                <SelectValue placeholder="Periodo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="actual">Hoy</SelectItem>
                <SelectItem value="7">Últimos 7 días</SelectItem>
                <SelectItem value="30">Últimos 30 días</SelectItem>
                <SelectItem value="90">Últimos 90 días</SelectItem>
                <SelectItem value="mes">Este mes</SelectItem>
                <SelectItem value="personalizado">Personalizado</SelectItem>
              </SelectContent>
            </Select>
            {periodPreset === "personalizado" ? (
              <div className="flex items-center gap-1">
                <Input
                  aria-label="Fecha inicial"
                  className="h-10 w-[132px] border-border bg-background text-xs text-foreground [color-scheme:dark]"
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                />
                <span className="text-xs text-muted-foreground">→</span>
                <Input
                  aria-label="Fecha final"
                  className="h-10 w-[132px] border-border bg-background text-xs text-foreground [color-scheme:dark]"
                  type="date"
                  min={dateFrom || undefined}
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                />
              </div>
            ) : null}
          </div>

        </div>
      </section>

      {showEmptyEmailPeriod ? (
        <Card>
          <CardContent role="status" className="py-3 text-sm text-muted-foreground">
            No hay envíos de correo en el periodo seleccionado.
          </CardContent>
        </Card>
      ) : null}

      {isSummaryView && !loading && !emailResultsPending && data ? (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[
              { label: "Contactos realizados", value: summaryChannelRows.reduce((sum, row) => sum + row.envios_totales, 0), hint: "Correos, mensajes y llamadas" },
              { label: "Contactos efectivos", value: summaryChannelRows.reduce((sum, row) => sum + row.resultValue, 0), hint: "Entregas o conversaciones" },
              { label: "Respuestas", value: summaryChannelRows.reduce((sum, row) => sum + row.envios_respondidos, 0), hint: "Interacciones atribuidas" },
              { label: "Oportunidades", value: commercialSummary?.oportunidades ?? summaryPhrases?.oportunidades_creadas ?? 0, hint: "Atribuidas a campañas" },
              { label: "Ventas", value: commercialSummary?.clientes ?? summaryPhrases?.clientes ?? 0, hint: "Conversiones atribuidas" },
            ].map((item) => (
              <Card key={item.label} className="border-border shadow-none">
                <CardContent className="p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{number.format(item.value)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-border shadow-none">
            <CardHeader className="border-b border-border/60 pb-4">
              <CardTitle className="text-base">Rendimiento por canal</CardTitle>
              <p className="text-sm text-muted-foreground">Selecciona un canal para consultar su detalle.</p>
            </CardHeader>
            <CardContent className="p-0">
              <div className="hidden grid-cols-[1.2fr_repeat(4,1fr)_auto] gap-3 border-b border-border/60 px-6 py-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:grid">
                <span>Canal</span>
                <span>Resultado</span>
                <span>Respuestas</span>
                <span>Entrega</span>
                <span>Respuesta</span>
                <span />
              </div>
              <div className="divide-y divide-border/60">
                {summaryChannelRows.map((row) => (
                  <button
                    key={row.canal}
                    type="button"
                    onClick={() => openChannel(row.canal)}
                    className="grid w-full gap-3 px-5 py-4 text-left transition hover:bg-muted/50 md:grid-cols-[1.2fr_repeat(4,1fr)_auto] md:items-center md:px-6"
                  >
                    <span>
                      <span className="block font-medium text-foreground">{row.canal_label}</span>
                      <span className="text-xs text-muted-foreground">{number.format(row.envios_totales)} de actividad</span>
                    </span>
                    <span><span className="block text-xs text-muted-foreground">{row.resultLabel}</span><span className="font-semibold">{number.format(row.resultValue)}</span></span>
                    <span><span className="block text-xs text-muted-foreground">{row.responseLabel}</span><span className="font-semibold">{number.format(row.responseValue)}</span></span>
                    <span><span className="block text-xs text-muted-foreground">Entrega</span><span className="font-semibold">{row.envios_totales ? `${row.entrega_pct}%` : "—"}</span></span>
                    <span><span className="block text-xs text-muted-foreground">Respuesta</span><span className="font-semibold">{row.envios_totales ? `${row.respuesta_pct}%` : "—"}</span></span>
                    <span className="text-sm font-medium text-muted-foreground">Ver detalle →</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-3">
            {(
              [
                {
                  key: "correo",
                  title: "Salud del correo",
                  total: data?.salud_canales?.correo.intentados ?? 0,
                  tone: "bg-sky-500",
                  primary: [
                    ["Entregados", data?.salud_canales?.correo.entregados],
                    ["Abiertos", data?.salud_canales?.correo.abiertos],
                    ["Clics", data?.salud_canales?.correo.clics],
                    ["Respondieron", data?.salud_canales?.correo.respondieron],
                  ],
                  secondary: [
                    ["Fallidos", data?.salud_canales?.correo.fallidos],
                    ["Rebote temporal", data?.salud_canales?.correo.rebotes_temporales],
                    ["Rebote permanente", data?.salud_canales?.correo.rebotes_permanentes],
                    ["Bajas", data?.salud_canales?.correo.bajas],
                    ["Quejas", data?.salud_canales?.correo.quejas],
                  ],
                  pending: data?.salud_canales?.correo.datos_pendientes.length
                    ? "Algunos eventos de correo todavía no están disponibles en el periodo seleccionado."
                    : null,
                },
                {
                  key: "whatsapp",
                  title: "Salud de WhatsApp",
                  total: data?.salud_canales?.whatsapp.intentados ?? 0,
                  tone: "bg-emerald-500",
                  primary: [
                    ["Entregados", data?.salud_canales?.whatsapp.entregados],
                    ["Leídos", data?.salud_canales?.whatsapp.leidos],
                    ["Respondieron", data?.salud_canales?.whatsapp.respondieron],
                    ["Fallidos", data?.salud_canales?.whatsapp.fallidos],
                  ],
                  secondary: [
                    ["No entregados", data?.salud_canales?.whatsapp.no_entregados],
                    ["Bajas activas", data?.salud_canales?.whatsapp.bajas],
                    ["Bloqueados activos", data?.salud_canales?.whatsapp.bloqueados],
                  ],
                  pending: data?.salud_canales?.whatsapp.datos_pendientes.length
                    ? "Las exclusiones activas del canal todavía no están disponibles."
                    : null,
                },
                {
                  key: "llamada",
                  title: "Resultados de Voz",
                  total: data?.salud_canales?.llamada.intentados ?? 0,
                  tone: "bg-violet-500",
                  primary: [
                    ["Llamadas realizadas", data?.salud_canales?.llamada.realizadas],
                    ["Respondieron", data?.salud_canales?.llamada.respondieron],
                    ["Fallidos", data?.salud_canales?.llamada.fallidos],
                  ],
                  secondary: [],
                  pending: "Se mostrarán más estados cuando estén disponibles en el proveedor de llamadas.",
                },
              ] as const
            ).map((channel) => (
              <Card key={channel.key} className="border-border shadow-none">
                <CardHeader className="border-b border-border/60 pb-3">
                  <CardTitle className="text-base">{channel.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">Resultados disponibles en el periodo seleccionado.</p>
                </CardHeader>
                <CardContent className="space-y-4 p-5">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                    {channel.primary.map(([label, value]) => (
                      <div key={label}>
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xs text-muted-foreground">{label}</p>
                          <p className="text-lg font-semibold text-foreground">{value == null ? "—" : number.format(value)}</p>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full ${channel.tone}`}
                            style={{ width: channel.total > 0 && value != null ? `${Math.min(100, Math.round((value / channel.total) * 100))}%` : "0%" }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  {channel.secondary.length > 0 ? (
                    <div className="border-t border-border/60 pt-3">
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Incidencias y permisos</p>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {channel.secondary.map(([label, value]) => (
                          <div key={label} className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">{label}</span>
                            <span className="font-medium text-foreground">{value == null ? "Sin datos" : number.format(value)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {channel.pending ? <p className="text-xs leading-5 text-muted-foreground">{channel.pending}</p> : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {!isSummaryView ? (
        <>
      <Card className="border-border shadow-none">
        <CardHeader className="gap-1 py-1">
          <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Detalle del canal</p>
              <CardTitle className="text-lg">{activeViewMeta[activeTab].title}</CardTitle>
              <p className="max-w-2xl text-sm text-muted-foreground">{activeViewMeta[activeTab].description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              {activeTab === "campanas_whatsapp" ? (
                <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("campanas_whatsapp")}
                    className="rounded-md bg-background px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm"
                  >
                    Campañas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("frases")}
                    className="rounded-md px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Atribución
                  </button>
                </div>
              ) : activeTab === "frases" ? (
                <div className="flex rounded-lg border border-border bg-muted/30 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("campanas_whatsapp")}
                    className="rounded-md px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    Campañas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("frases")}
                    className="rounded-md bg-background px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm"
                  >
                    Atribución
                  </button>
                </div>
              ) : null}
              <Button
                variant="outline"
                className="h-8 px-2 text-xs"
                onClick={exportActiveCsv}
                disabled={Boolean(!hydrated || loading || !data || emailResultsPending)}
              >
                <IconDownload className="mr-1.5 h-3.5 w-3.5" />
                Exportar CSV
              </Button>
              <Button className="h-8 px-2 text-xs" variant="outline" onClick={() => void exportXlsx()} disabled={Boolean(!hydrated || loading || !data || emailResultsPending)}>
                <IconFileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Exportar XLSX
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {data && !emailResultsPending && topCards.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {topCards.map((card) => (
            <Card key={card.title}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">{card.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {error ? (
        <Card>
          <CardContent className="py-4 text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : null}

      {loading || emailResultsPending ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 py-3 text-sm">
            {!refreshPaused && <IconLoader className="size-4 animate-spin" aria-hidden="true" />}
            <div role="status">
              <p className="font-medium">{emailResultsPending ? "Calculando resultados de correo" : "Cargando métricas"}</p>
              {emailResultsPending && !refreshPaused && (
                <p className="text-muted-foreground">Los resultados del periodo se actualizarán automáticamente.</p>
              )}
            </div>
            {emailResultsPending && refreshPaused && (
              <Button variant="outline" size="sm" onClick={() => setRefreshRequest((value) => value + 1)}>
                Consultar de nuevo
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      {(metricWarnings?.length || campaignTimeseriesError) ? (
        <Card className="border-amber-500/30 bg-amber-500/5 shadow-none">
          <CardContent className="space-y-1 py-3 text-sm text-amber-900 dark:text-amber-200">
            {metricWarnings?.map((warning) => (
              <p key={warning}>
                {warning === "email_attribution_cache_stale" || warning === "email_attribution_cache_empty"
                  ? "La atribución de correo todavía no está conciliada para este periodo; los envíos y estados operativos siguen siendo consultables por lote."
                  : warning === "email_attribution_cache_unavailable"
                  ? "No se pudieron obtener las métricas históricas de correo en este momento."
                  : warning}
              </p>
            ))}
            {campaignTimeseriesError ? <p>La serie temporal no pudo cargarse: {campaignTimeseriesError}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {loading || (emailResultsPending && !selectedBatch && !selectedCampaignId) ? null : selectedBatch ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <button type="button" onClick={closeBatchDetails} className="text-sm font-medium text-primary hover:underline">
                ← Volver a los envíos de la campaña
              </button>
              <h2 className="mt-2 text-xl font-semibold">Destinatarios del envío</h2>
              <p className="text-sm text-muted-foreground">
                {selectedBatch.titulo || selectedCampaignName || "Envío"} · {selectedBatch.creado_en ? new Date(selectedBatch.creado_en).toLocaleString("es-MX") : "Fecha no disponible"}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                <span><strong className="font-medium text-foreground">Contenido:</strong> {getBatchContentLabel(selectedBatch)}</span>
                <span><strong className="font-medium text-foreground">Lista:</strong> {selectedBatch.lista_id ? contactListsById[selectedBatch.lista_id]?.nombre || "Lista para contactar" : "Reglas directas"}</span>
              </div>
            </div>
            <Badge variant="outline">{formatContactStatus(selectedBatch.estado)}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Personas en el envío", selectedBatchSummary?.total_envios ?? selectedBatch.total_prospectos ?? 0],
              ["Entregados / realizados", (selectedBatchSummary?.totales?.entregado ?? 0) + (selectedBatchSummary?.totales?.completado ?? 0)],
              ["Respondieron", selectedBatchSummary?.totales?.respondido ?? 0],
              ["Fallidos", (selectedBatchSummary?.totales?.fallido ?? 0) + (selectedBatchSummary?.totales?.error ?? 0)],
            ].map(([label, value]) => (
              <Card key={label as string} className="border-border shadow-none">
                <CardContent className="p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
                  <p className="mt-2 text-2xl font-semibold">{number.format(Number(value) || 0)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="border-border shadow-none">
            <CardHeader>
              <CardTitle>Personas contactadas</CardTitle>
              <p className="text-sm text-muted-foreground">Estado individual de cada persona en este envío.</p>
            </CardHeader>
            <CardContent>
              {batchEnviosLoading ? (
                <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><IconLoader className="h-4 w-4 animate-spin" /> Cargando destinatarios...</div>
              ) : batchEnviosError ? (
                <p role="alert" className="py-6 text-center text-sm text-destructive">{batchEnviosError}</p>
              ) : batchEnvios.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-2 py-2">Persona</th>
                        <th scope="col" className="px-2 py-2">Teléfono</th>
                        <th scope="col" className="px-2 py-2">Correo</th>
                        <th className="px-2 py-2">Canal</th>
                        <th className="px-2 py-2">Estado</th>
                        <th className="px-2 py-2">Procesado</th>
                        <th className="px-2 py-2">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchEnvios.map((envio, index) => {
                        const detailText = getEnvioFailureReason(envio)
                        return (
                          <tr key={envio.id} className="border-b last:border-0">
                            <td className="px-2 py-2 font-medium">{getRecipientLabel(envio, batchEnviosOffset + index)}</td>
                            <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{getRecipientContact(envio, "phone")}</td>
                            <td className="px-2 py-2">{getRecipientContact(envio, "email")}</td>
                            <td className="px-2 py-2">{envio.canal === "llamada" ? "Voz" : envio.canal === "whatsapp" ? "WhatsApp" : "Correo"}</td>
                            <td className="px-2 py-2">{formatContactStatus(envio.estado)}</td>
                            <td className="px-2 py-2 text-muted-foreground">{envio.procesado_en ? new Date(envio.procesado_en).toLocaleString("es-MX") : "Pendiente"}</td>
                            <td className="max-w-[260px] truncate px-2 py-2 text-muted-foreground" title={typeof detailText === "string" ? detailText : undefined}>{typeof detailText === "string" ? detailText : "—"}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">Este envío todavía no tiene destinatarios registrados.</p>
              )}
              {(batchEnviosOffset > 0 || batchEnviosTotal > RECIPIENTS_PAGE_SIZE) && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-4">
                  {!batchEnviosLoading && !batchEnviosError && batchEnvios.length > 0 && (
                    <span className="mr-2 text-sm text-muted-foreground">
                      {batchEnviosOffset + 1}–{batchEnviosOffset + batchEnvios.length} de {batchEnviosTotal}
                    </span>
                  )}
                  <Button variant="outline" size="sm" disabled={batchEnviosLoading || batchEnviosOffset === 0} onClick={() => setBatchEnviosOffset(batchEnviosOffset - RECIPIENTS_PAGE_SIZE)}>
                    Anterior
                  </Button>
                  <Button variant="outline" size="sm" disabled={batchEnviosLoading || batchEnviosOffset >= RECIPIENTS_MAX_OFFSET || batchEnviosOffset + RECIPIENTS_PAGE_SIZE >= batchEnviosTotal} onClick={() => setBatchEnviosOffset(batchEnviosOffset + RECIPIENTS_PAGE_SIZE)}>
                    Siguiente
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : selectedCampaignId ? (
        <div className="space-y-4">
          <div>
            <button type="button" onClick={closeCampaignDetails} className="text-sm font-medium text-primary hover:underline">← Volver a campañas</button>
            <h2 className="mt-2 text-xl font-semibold">Envíos de {selectedCampaignName || "la campaña"}</h2>
            <p className="text-sm text-muted-foreground">Selecciona un envío para consultar sus destinatarios y estados.</p>
          </div>
          <Card className="border-border shadow-none">
            <CardContent className="p-0">
              {campaignBatchesLoading ? (
                <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><IconLoader className="h-4 w-4 animate-spin" /> Cargando envíos...</div>
              ) : campaignBatches.length ? (
                <div className="divide-y divide-border/60">
                  {campaignBatches.map((batch) => {
                    const total = batch.total_envios ?? batch.total_prospectos ?? 0
                    const completed = Object.entries(batch.totales || {}).filter(([status]) => ["entregado", "completado", "respondido", "enviado"].includes(status)).reduce((sum, [, value]) => sum + Number(value || 0), 0)
                    return (
                      <button key={batch.id} type="button" onClick={() => openBatchDetails(batch)} className="grid w-full gap-3 px-5 py-4 text-left transition hover:bg-muted/50 md:grid-cols-[1.25fr_1.15fr_1.1fr_0.7fr_0.7fr_auto] md:items-center">
                        <span><span className="block font-medium">{batch.titulo || "Envío sin título"}</span><span className="text-xs text-muted-foreground">{batch.creado_en ? new Date(batch.creado_en).toLocaleString("es-MX") : "Fecha no disponible"}</span></span>
                        <span><span className="block text-xs text-muted-foreground">Contenido</span><span className="truncate text-sm text-muted-foreground">{getBatchContentLabel(batch)}</span></span>
                        <span><span className="block text-xs text-muted-foreground">Lista</span><span className="truncate text-sm text-muted-foreground">{batch.lista_id ? contactListsById[batch.lista_id]?.nombre || "Lista para contactar" : "Reglas directas"}</span></span>
                        <span><span className="block text-xs text-muted-foreground">Personas</span><span className="font-semibold">{number.format(total)}</span></span>
                        <span><span className="block text-xs text-muted-foreground">Procesadas</span><span className="font-semibold">{number.format(completed)}</span></span>
                        <span className="text-sm font-medium text-primary">Ver detalle →</span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="p-6 text-center text-sm text-muted-foreground">No hay envíos registrados para esta campaña.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
      activeTab === "campanas" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Tendencia diaria de campañas
                {campaignTimeseriesLoading ? (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">cargando...</span>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={campaignChartData}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="fecha_label" tickMargin={8} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={{ stroke: "var(--border)" }} tickLine={{ stroke: "var(--border)" }} />
                    <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={{ stroke: "var(--border)" }} tickLine={{ stroke: "var(--border)" }} />
                    <Tooltip
                      formatter={(value) => number.format(Number(value) || 0)}
                      contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "0.5rem", color: "var(--foreground)" }}
                      labelStyle={{ color: "var(--foreground)" }}
                      itemStyle={{ color: "var(--foreground)" }}
                      cursor={{ fill: "var(--muted)" }}
                    />
                    <Legend wrapperStyle={{ color: "var(--muted-foreground)" }} />
                    <Line type="monotone" dataKey="envios_totales" stroke="var(--chart-1)" strokeWidth={2} dot={false} name="Envíos totales" />
                    <Line type="monotone" dataKey="envios_entregados" stroke="var(--chart-2)" strokeWidth={2} dot={false} name="Entregados" />
                    <Line type="monotone" dataKey="envios_respondidos" stroke="var(--chart-3)" strokeWidth={2} dot={false} name="Respondidos" />
                    <Line type="monotone" dataKey="envios_fallidos" stroke="var(--chart-4)" strokeWidth={2} dot={false} name="Fallidos" />
                    <Line type="monotone" dataKey="envios_omitidos" stroke="var(--chart-5)" strokeWidth={2} dot={false} name="Omitidos" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Detalle de campañas</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-sm" suppressHydrationWarning>
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-2 py-2">
                        <button type="button" title="Nombre de la campaña de prospección." onClick={() => toggleSort("campana_nombre")}>Campaña</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Plantilla o contenido usado en el envío." onClick={() => toggleSort("template_nombre")}>Plantilla</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Total de envíos generados para esa fila." onClick={() => toggleSort("envios_totales")}>Totales</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Envíos con confirmación de entrega." onClick={() => toggleSort("envios_entregados")}>Entregados</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Envíos que recibieron respuesta del prospecto." onClick={() => toggleSort("envios_respondidos")}>Respondidos</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Porcentaje de entrega sobre envíos totales." onClick={() => toggleSort("tasa_entrega_pct")}>% Entrega</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="% Respuesta = Respondidos / Entregados." onClick={() => toggleSort("tasa_respuesta_pct")}>% Respuesta</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Aperturas registradas (solo correo)." onClick={() => toggleSort("brevo_aperturas")}>Aperturas</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="% Open = Aperturas / Entregados (solo correo)." onClick={() => toggleSort("open_rate")}>% Open</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="Clics registrados (solo correo)." onClick={() => toggleSort("brevo_clicks")}>Clics</button>
                      </th>
                      <th className="px-2 py-2">
                        <button type="button" title="% Click = Clics / Entregados (solo correo)." onClick={() => toggleSort("click_rate")}>% Click</button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedCampaignItems.map((item, idx) => (
                      <tr
                        key={`${item.campana_id ?? "camp"}-${item.template_id ?? item.template_slug ?? item.twilio_content_sid ?? "tpl"}-${idx}`}
                        className={`${item.campana_id ? "cursor-pointer transition hover:bg-muted/50" : ""} border-b`}
                        onClick={() => void openCampaignDetails(item.campana_id, item.campana_nombre)}
                        title={item.campana_id ? "Ver los envíos de esta campaña" : undefined}
                      >
                        <td className="px-2 py-2">{item.campana_nombre ?? "-"}</td>
                        <td className="max-w-[320px] truncate px-2 py-2" title={resolveTemplateTooltip(item)}>
                          {item.template_nombre ?? item.template_slug ?? "-"}
                        </td>
                        {(() => {
                          const effectiveTotal = item.envios_totales || 0
                          return (
                            <>
                              <td className="px-2 py-2">{number.format(effectiveTotal)}</td>
                            </>
                          )
                        })()}
                        <td className="px-2 py-2">{number.format(item.envios_entregados)}</td>
                        <td className="px-2 py-2">{number.format(item.envios_respondidos)}</td>
                        <td className="px-2 py-2">
                          {(() => {
                            const total = item.envios_totales || 0
                            return total > 0
                              ? `${Math.round((item.envios_entregados / total) * 100)}%`
                              : "—"
                          })()}
                        </td>
                        <td className="px-2 py-2">
                          {item.envios_entregados > 0
                            ? `${Math.round((item.envios_respondidos / item.envios_entregados) * 100)}%`
                            : "—"}
                        </td>
                        <td className="px-2 py-2">{number.format(item.brevo_aperturas)}</td>
                        <td className="px-2 py-2">
                          {item.canal === "correo" && item.envios_entregados > 0
                            ? `${Math.round((item.brevo_aperturas / item.envios_entregados) * 100)}%`
                            : "—"}
                        </td>
                        <td className="px-2 py-2">{number.format(item.brevo_clicks)}</td>
                        <td className="px-2 py-2">
                          {item.canal === "correo" && item.envios_entregados > 0
                            ? `${Math.round((item.brevo_clicks / item.envios_entregados) * 100)}%`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t bg-muted/30 font-semibold">
                      <td className="px-2 py-2" colSpan={2}>Totales</td>
                      <td className="px-2 py-2">{number.format(campaignTotals.envios_totales)}</td>
                      <td className="px-2 py-2">{number.format(campaignTotals.envios_entregados)}</td>
                      <td className="px-2 py-2">{number.format(campaignTotals.envios_respondidos)}</td>
                      <td className="px-2 py-2">
                        {campaignTotals.envios_totales > 0
                          ? `${Math.round((campaignTotals.envios_entregados / campaignTotals.envios_totales) * 100)}%`
                          : "—"}
                      </td>
                      <td className="px-2 py-2">
                        {campaignTotals.envios_entregados > 0
                          ? `${Math.round((campaignTotals.envios_respondidos / campaignTotals.envios_entregados) * 100)}%`
                          : "—"}
                      </td>
                      <td className="px-2 py-2">{number.format(campaignTotals.brevo_aperturas)}</td>
                      <td className="px-2 py-2">
                        {campaignTotals.envios_entregados > 0
                          ? `${Math.round((campaignTotals.brevo_aperturas / campaignTotals.envios_entregados) * 100)}%`
                          : "—"}
                      </td>
                      <td className="px-2 py-2">{number.format(campaignTotals.brevo_clicks)}</td>
                      <td className="px-2 py-2">
                        {campaignTotals.envios_entregados > 0
                          ? `${Math.round((campaignTotals.brevo_clicks / campaignTotals.envios_entregados) * 100)}%`
                          : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : activeTab === "campanas_whatsapp" ? (
        <div className="space-y-4">
          <Card className="border-primary/20 bg-primary/5 shadow-none">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <CardTitle className="text-base">Resultado de envíos</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Actividad operativa de los envíos WhatsApp, independiente de conversaciones CRM.
                  </p>
                </div>
                <Badge variant="outline" className="w-fit border-border bg-muted text-muted-foreground">
                  {number.format(whatsappSummary?.batches_total ?? 0)} lotes
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
              {[
                { title: "Enviados", value: number.format(whatsappSummary?.mensajes_salientes ?? 0), hint: "Mensajes generados" },
                {
                  title: "Entregados",
                  value: number.format(whatsappSummary?.mensajes_entregados ?? 0),
                  hint: `${(whatsappSummary?.tasa_entrega_pct ?? 0).toFixed(2)}% de los enviados`,
                },
                {
                  title: "Leídos",
                  value: number.format(whatsappSummary?.mensajes_leidos ?? 0),
                  hint: `${(whatsappSummary?.tasa_lectura_pct ?? 0).toFixed(2)}% de los enviados`,
                },
                {
                  title: "Fallidos",
                  value: number.format(whatsappSummary?.mensajes_fallidos ?? 0),
                  hint: `${(whatsappSummary?.tasa_fallo_pct ?? 0).toFixed(2)}% de los enviados`,
                },
                {
                  title: "Sin evento",
                  value: number.format(whatsappSummary?.mensajes_sin_evento_entrega ?? 0),
                  hint: `${(100 - (whatsappSummary?.tasa_trazabilidad_pct ?? 0)).toFixed(2)}% sin trazabilidad`,
                },
                {
                  title: "Respuestas",
                  value: number.format(whatsappSummary?.conversaciones_respondidas ?? 0),
                  hint: `${number.format(whatsappSummary?.mensajes_entrantes ?? 0)} mensajes entrantes`,
                },
                {
                  title: "Oportunidades",
                  value: number.format(whatsappSummary?.oportunidades_total ?? 0),
                  hint: `${commercialOpportunityRate.toFixed(2)}% de las conversaciones`,
                },
              ].map((card) => (
                <div key={card.title} className="rounded-xl border border-border bg-background/80 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{card.title}</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{card.value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Envíos por campaña</CardTitle>
              <p className="text-xs text-muted-foreground">Estado operativo de cada lote y sus eventos recibidos desde Meta.</p>
            </CardHeader>
            <CardContent>
              {(data?.campanas_whatsapp?.items ?? []).length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-2 py-2">Campaña</th>
                        <th className="px-2 py-2">Lotes</th>
                        <th className="px-2 py-2">Enviados</th>
                        <th className="px-2 py-2">Entregados</th>
                        <th className="px-2 py-2">Leídos</th>
                        <th className="px-2 py-2">Fallidos</th>
                        <th className="px-2 py-2">Sin evento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.campanas_whatsapp?.items ?? []).map((item) => (
                        <tr
                          key={item.campana_id ?? item.campana_nombre ?? "campana-whatsapp"}
                          className={`${item.campana_id ? "cursor-pointer transition hover:bg-muted/50" : ""} border-b last:border-0`}
                          onClick={() => void openCampaignDetails(item.campana_id, item.campana_nombre)}
                          title={item.campana_id ? "Ver los envíos de esta campaña" : undefined}
                        >
                          <td className="px-2 py-2 font-medium">{item.campana_nombre ?? "Sin campaña"}</td>
                          <td className="px-2 py-2">{number.format(item.batches_total)}</td>
                          <td className="px-2 py-2">{number.format(item.mensajes_salientes)}</td>
                          <td className="px-2 py-2">{number.format(item.mensajes_entregados)}</td>
                          <td className="px-2 py-2">{number.format(item.mensajes_leidos)}</td>
                          <td className="px-2 py-2">{number.format(item.mensajes_fallidos)}</td>
                          <td className="px-2 py-2">{number.format(item.mensajes_sin_evento_entrega)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No hay envíos WhatsApp para este periodo.</p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border shadow-none">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <CardTitle className="text-base">Resultado comercial</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Oportunidades, clientes y costo atribuidos a campañas WhatsApp.
                  </p>
                </div>
                {commercialSummary?.costo_estado === "pendiente_conciliacion" ? (
                  <Badge variant="outline" className="w-fit border-border bg-muted text-muted-foreground">
                    {number.format(commercialSummary.pendientes_cobro)} pendientes de conciliación
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { title: "Oportunidades", value: number.format(commercialSummary?.oportunidades ?? 0), hint: `${commercialOpportunityRate.toFixed(2)}% de las conversaciones` },
                { title: "Clientes ganados", value: number.format(commercialSummary?.clientes ?? 0), hint: "Oportunidades ganadas" },
                {
                  title: "Costo total",
                  value: commercialSummary?.costo_estado === "conciliado"
                    ? moneyPrecise.format(commercialSummary.costo_total)
                    : commercialSummary?.costo_estado === "sin_datos" ? "—" : "Pendiente",
                  hint: commercialSummary?.costo_estado === "conciliado" ? "Costo conciliado" : commercialSummary?.costo_estado === "sin_datos" ? "Sin datos" : "Requiere conciliación",
                },
                {
                  title: "CPO",
                  value: commercialSummary?.costo_estado === "sin_datos"
                    ? "—"
                    : commercialSummary?.costo_por_oportunidad !== null && commercialSummary?.costo_por_oportunidad !== undefined
                    ? moneyPrecise.format(commercialSummary.costo_por_oportunidad)
                    : "Pendiente",
                  hint: "Costo por oportunidad",
                },
                {
                  title: "CAC",
                  value: commercialSummary?.costo_estado === "sin_datos"
                    ? "—"
                    : commercialSummary?.costo_adquisicion !== null && commercialSummary?.costo_adquisicion !== undefined
                    ? moneyPrecise.format(commercialSummary.costo_adquisicion)
                    : "Pendiente",
                  hint: "Costo por cliente ganado",
                },
              ].map((card) => (
                <div key={card.title} className="rounded-xl border border-border bg-background/80 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{card.title}</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{card.value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Resultado por campaña</CardTitle>
              <p className="text-xs text-muted-foreground">El mismo embudo comercial que muestra el mapa de conversión.</p>
              <p className="text-xs text-muted-foreground">Los envíos aparecen aunque todavía no existan conversaciones u oportunidades.</p>
            </CardHeader>
            <CardContent>
              {commercialDisplayItems.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-2 py-2">Campaña</th>
                        <th className="px-2 py-2">Enviados</th>
                        <th className="px-2 py-2">Entregados</th>
                        <th className="px-2 py-2">Oportunidades</th>
                        <th className="px-2 py-2">Clientes</th>
                        <th className="px-2 py-2">Costo</th>
                        <th className="px-2 py-2">CPO</th>
                        <th className="px-2 py-2">CAC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {commercialDisplayItems.map((item) => {
                        const costsPending = (item.pendientes_cobro ?? 0) > 0
                        return (
                          <tr
                            key={item.campana_id ?? item.campana_nombre ?? "sin-campana"}
                            className={`${item.campana_id ? "cursor-pointer transition hover:bg-muted/50" : ""} border-b last:border-0`}
                            onClick={() => void openCampaignDetails(item.campana_id, item.campana_nombre)}
                            title={item.campana_id ? "Ver los envíos de esta campaña" : undefined}
                          >
                            <td className="px-2 py-2 font-medium">{item.campana_nombre ?? "Sin campaña"}</td>
                            <td className="px-2 py-2">{number.format(item.envios)}</td>
                            <td className="px-2 py-2">{number.format(item.entregados)}</td>
                            <td className="px-2 py-2">{number.format(item.oportunidades)}</td>
                            <td className="px-2 py-2">{number.format(item.clientes)}</td>
                            <td className="px-2 py-2">{costsPending ? "Pendiente" : moneyPrecise.format(item.costo_total)}</td>
                            <td className="px-2 py-2">{costsPending ? "Pendiente" : moneyPrecise.format(item.costo_por_oportunidad ?? 0)}</td>
                            <td className="px-2 py-2">{costsPending ? "Pendiente" : moneyPrecise.format(item.costo_adquisicion ?? 0)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No hay resultado comercial para este periodo.</p>
              )}
            </CardContent>
          </Card>

        </div>
      ) : activeTab === "campanas_voz" ? (
        <div className="space-y-4">
          <Card className="border-violet-500/20 bg-violet-500/5 shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Resultado de llamadas</CardTitle>
              <p className="text-xs text-muted-foreground">Estados disponibles para las llamadas del periodo seleccionado.</p>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Intentadas", voiceSummary.intentados],
                ["Realizadas", voiceSummary.realizadas],
                ["Respondieron", voiceSummary.respondieron],
                ["Fallidas", voiceSummary.fallidos],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-border bg-background/80 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                  <p className="mt-2 text-2xl font-semibold text-foreground">{number.format(Number(value) || 0)}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border shadow-none">
            <CardHeader>
              <CardTitle>Campañas de Voz</CardTitle>
              <p className="text-sm text-muted-foreground">Guiones y resultados de llamadas por campaña.</p>
            </CardHeader>
            <CardContent>
              {voiceItems.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-2 py-2">Campaña</th>
                        <th className="px-2 py-2">Guion</th>
                        <th className="px-2 py-2">Intentadas</th>
                        <th className="px-2 py-2">Realizadas</th>
                        <th className="px-2 py-2">Respondieron</th>
                        <th className="px-2 py-2">Fallidas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {voiceItems.map((item, index) => (
                        <tr
                          key={`${item.campana_id ?? "campana"}-${item.template_id ?? item.template_slug ?? index}`}
                          className={`${item.campana_id ? "cursor-pointer transition hover:bg-muted/50" : ""} border-b last:border-0`}
                          onClick={() => void openCampaignDetails(item.campana_id, item.campana_nombre)}
                          title={item.campana_id ? "Ver los envíos de esta campaña" : undefined}
                        >
                          <td className="px-2 py-2 font-medium">{item.campana_nombre ?? "Sin campaña"}</td>
                          <td className="px-2 py-2">{item.template_nombre ?? item.template_slug ?? "Sin guion"}</td>
                          <td className="px-2 py-2">{number.format(item.envios_totales || 0)}</td>
                          <td className="px-2 py-2">{number.format(item.envios_entregados || 0)}</td>
                          <td className="px-2 py-2">{number.format(item.envios_respondidos || 0)}</td>
                          <td className="px-2 py-2">{number.format(item.envios_fallidos || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No hay llamadas registradas para este periodo.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Resultado comercial</CardTitle>
              <p className="text-sm text-muted-foreground">
                Oportunidades atribuidas a frases y CTA de campañas publicitarias.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Conversaciones</p>
                  <p className="mt-1 text-xl font-semibold">{number.format(summaryPhrases?.conversaciones_atribuidas ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Atribuidas por frase</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Oportunidades</p>
                  <p className="mt-1 text-xl font-semibold">{number.format(summaryPhrases?.oportunidades_creadas ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Resultado atribuido</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Clientes</p>
                  <p className="mt-1 text-xl font-semibold">{number.format(summaryPhrases?.clientes ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Oportunidades ganadas</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Gasto publicitario</p>
                  <p className="mt-1 text-xl font-semibold">{phraseSpendValue}</p>
                  <p className="text-xs text-muted-foreground">{summaryPhrases?.moneda_gasto || "MXN"} · plataforma</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">CPO / CAC</p>
                  <p className="mt-1 text-sm font-semibold">{phraseCpoValue} / {phraseCacValue}</p>
                  <p className="text-xs text-muted-foreground">Costo por oportunidad / cliente</p>
                </div>
              </div>
              <div className="rounded-md border border-dashed bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                Esta sección solo mide la atribución de conversaciones y oportunidades. No mezcla el costo de mensajes enviados por la empresa.
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Resultado por campaña/frase</CardTitle>
              <p className="text-sm text-muted-foreground">
                Desglose de la campaña publicitaria y la regla o frase que originó la atribución.
              </p>
            </CardHeader>
            <CardContent>
              {phraseCampaignGroups.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-2 py-2">Campaña / frase CTA</th>
                        <th className="px-2 py-2">Canal</th>
                        <th className="px-2 py-2">Oportunidades</th>
                        <th className="px-2 py-2">Clientes</th>
                        <th className="px-2 py-2">Gasto</th>
                        <th className="px-2 py-2">CPO</th>
                        <th className="px-2 py-2">CAC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {phraseCampaignGroups.map((group) => (
                        <Fragment key={group.campana}>
                          <tr className="border-b bg-muted/30 font-medium">
                            <td className="px-2 py-2">{group.campana}</td>
                            <td className="px-2 py-2">{group.canal}</td>
                            <td className="px-2 py-2">{number.format(group.oportunidades)}</td>
                            <td className="px-2 py-2">{number.format(group.clientes)}</td>
                            <td className="px-2 py-2">{group.gasto ? moneyPrecise.format(group.gasto) : "—"}</td>
                            <td className="px-2 py-2">{group.gasto && group.oportunidades ? moneyPrecise.format(group.gasto / group.oportunidades) : "—"}</td>
                            <td className="px-2 py-2">{group.gasto && group.clientes ? moneyPrecise.format(group.gasto / group.clientes) : "—"}</td>
                          </tr>
                          {group.frases.map((item, index) => (
                            <tr key={`${item.regla_id ?? item.regla_nombre}-${index}`} className="border-b last:border-0">
                              <td className="px-2 py-2 pl-6 text-muted-foreground">↳ {item.frase_objetivo || item.regla_nombre}</td>
                              <td className="px-2 py-2">{item.canal_publicitario}</td>
                              <td className="px-2 py-2">{number.format(item.oportunidades_creadas)}</td>
                              <td className="px-2 py-2">{number.format(item.clientes)}</td>
                              <td className="px-2 py-2">{item.gasto_publicitario ? moneyPrecise.format(item.gasto_publicitario) : "—"}</td>
                              <td className="px-2 py-2">{item.cpo != null ? moneyPrecise.format(item.cpo) : "—"}</td>
                              <td className="px-2 py-2">{item.cac != null ? moneyPrecise.format(item.cac) : "—"}</td>
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">No hay frases atribuidas en este periodo.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ))}
      </>
      ) : null}
    </div>
  )
}
