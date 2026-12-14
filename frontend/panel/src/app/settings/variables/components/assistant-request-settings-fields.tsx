"use client"

import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useState } from "react"

export type AssistantRequestSettings = {
  promptId?: string | null
  promptVersion?: number | null
  instructions: string
  model: string
  models: string[]
  reasoningEffort?: string | null
  verbosity?: string | null
  responseFormat?: string | null
  store: boolean
  tools: string[]
  enabledTools: string[]
  fileSearchVectorStores?: string[]
}

export function AssistantRequestSettingsFields({
  prefix,
  title,
  settings,
}: {
  prefix: string
  title: string
  settings: AssistantRequestSettings
}) {
  const [selectedModel, setSelectedModel] = useState(settings.model)
  const reasoningOptions = selectedModel.startsWith("gpt-5.6-luna")
    ? ["none", "low", "medium", "high", "xhigh", "max"]
    : selectedModel.startsWith("gpt-5.4-mini")
      ? ["none", "low", "medium", "high", "xhigh"]
      : selectedModel.startsWith("gpt-5.1")
        ? ["none", "low", "medium", "high"]
        : []
  const supportsVerbosity = selectedModel.startsWith("gpt-5.") || selectedModel.startsWith("gpt-6")
  if (!settings.models.length) {
    return <section className="rounded-lg border border-border/60 p-4 text-sm text-muted-foreground">No hay un perfil de asistente asignado. Solicita al administrador inicializar la configuración del tenant.</section>
  }
  return (
    <section className="space-y-4 rounded-lg border border-border/60 p-4 md:col-span-2">
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">Esta configuración se guarda para el tenant y se envía en cada solicitud de Responses API. Cada guardado publica una nueva versión y conserva la anterior.</p>
        {settings.promptId ? <p className="text-xs text-muted-foreground">{settings.promptId.startsWith("pmpt_") ? "ID heredado de OpenAI" : "ID interno de Talia"}: <code>{settings.promptId}</code> · versión {settings.promptVersion ?? "—"}</p> : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${prefix}_assistant_model`}>Modelo</Label>
          <Select name={`${prefix}_assistant_model`} defaultValue={settings.model || undefined} onValueChange={setSelectedModel} disabled={!settings.models.length}>
            <SelectTrigger id={`${prefix}_assistant_model`}><SelectValue placeholder="Selecciona un modelo" /></SelectTrigger>
            <SelectContent>{settings.models.map((model) => <SelectItem key={model} value={model}>{model}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${prefix}_assistant_response_format`}>Formato de respuesta</Label>
          <Select name={`${prefix}_assistant_response_format`} defaultValue={settings.responseFormat ?? "text"}>
            <SelectTrigger id={`${prefix}_assistant_response_format`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="text">Texto</SelectItem>
              <SelectItem value="json_object">JSON</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {reasoningOptions.length ? <div className="space-y-2">
          <Label htmlFor={`${prefix}_assistant_reasoning_effort`}>Esfuerzo de razonamiento</Label>
          <Select name={`${prefix}_assistant_reasoning_effort`} defaultValue={settings.reasoningEffort ?? "none"}>
            <SelectTrigger id={`${prefix}_assistant_reasoning_effort`}><SelectValue /></SelectTrigger>
            <SelectContent>{reasoningOptions.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
          </Select>
        </div> : <input type="hidden" name={`${prefix}_assistant_reasoning_effort`} value="" />}
        <div className="space-y-2">
          <Label htmlFor={`${prefix}_assistant_verbosity`}>Verbosidad</Label>
          <Select name={`${prefix}_assistant_verbosity`} defaultValue={settings.verbosity ?? "medium"} disabled={!supportsVerbosity}>
            <SelectTrigger id={`${prefix}_assistant_verbosity`}><SelectValue /></SelectTrigger>
            <SelectContent>{supportsVerbosity ? ["low", "medium", "high"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>) : <SelectItem value="medium">No disponible para este modelo</SelectItem>}</SelectContent>
          </Select>
        </div>
        <div className="flex items-start gap-3 md:col-span-2">
          <input type="checkbox" id={`${prefix}_assistant_store`} name={`${prefix}_assistant_store`} defaultChecked={settings.store} className="mt-1 size-4" />
          <div className="space-y-1">
            <Label htmlFor={`${prefix}_assistant_store`}>Guardar respuestas en OpenAI</Label>
            <p className="text-xs text-muted-foreground">Controla la recuperación posterior de respuestas desde la API; no desactiva los registros de uso de Talia.</p>
          </div>
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor={`${prefix}_assistant_instructions`}>Instrucciones</Label>
          <Textarea id={`${prefix}_assistant_instructions`} name={`${prefix}_assistant_instructions`} defaultValue={settings.instructions} className="min-h-[280px] font-mono text-xs" />
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label>Herramientas y funciones disponibles</Label>
          <input type="hidden" name={`${prefix}_assistant_tools_configured`} value="1" />
          <div className="grid gap-2 sm:grid-cols-2">
            {settings.tools.map((tool) => <label key={tool} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={`${prefix}_assistant_tools`} value={tool} defaultChecked={settings.enabledTools.includes(tool)} className="size-4" />
              <span>{tool === "file_search" ? "Búsqueda en archivos" : tool}</span>
            </label>)}
          </div>
          <p className="text-xs text-muted-foreground">Puedes activar o desactivar funciones que Talia ya implementa. Sus esquemas y acciones los valida el backend.</p>
          {settings.fileSearchVectorStores?.length ? <p className="text-xs text-muted-foreground">Vector store del perfil: {settings.fileSearchVectorStores.join(", ")}</p> : null}
        </div>
      </div>
    </section>
  )
}
