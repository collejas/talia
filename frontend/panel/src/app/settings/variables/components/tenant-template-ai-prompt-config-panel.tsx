"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export type TemplateAiPromptConfig = {
  organizacion_id: string
  canal: "whatsapp" | "correo"
  instrucciones: string
  modelo: string
  version_app: number
  activo: boolean
  actualizado_en?: string | null
}

type Props = { initialItems: TemplateAiPromptConfig[] }

function errorMessage(payload: unknown) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const value = (payload as { error?: unknown }).error
    if (typeof value === "string" && value.trim()) return value
  }
  return "No se pudo guardar la configuración."
}

export function TenantTemplateAiPromptConfigPanel({ initialItems }: Props) {
  const [items, setItems] = useState(initialItems)
  const [saving, setSaving] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const update = (canal: TemplateAiPromptConfig["canal"], field: "instrucciones" | "modelo" | "activo", value: string | boolean) => {
    setItems((current) => current.map((item) => (item.canal === canal ? { ...item, [field]: value } : item)))
  }

  const save = async (item: TemplateAiPromptConfig) => {
    setSaving(item.canal)
    setMessage(null)
    try {
      const response = await fetch("/api/settings/variables/prospeccion-template-ai-prompts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(errorMessage(payload))
      setItems((current) => current.map((currentItem) => (currentItem.canal === item.canal ? payload : currentItem)))
      setMessage({ type: "success", text: `Prompt de ${item.canal === "whatsapp" ? "WhatsApp" : "correo"} guardado.` })
    } catch (error) {
      setMessage({ type: "error", text: error instanceof Error ? error.message : errorMessage(null) })
    } finally {
      setSaving(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Asistente IA para plantillas</CardTitle>
        <CardDescription>
          Administra en Talia las instrucciones y el modelo que utilizarán todas las organizaciones al crear borradores de plantillas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {message ? <p className={message.type === "error" ? "text-sm text-destructive" : "text-sm text-emerald-600"}>{message.text}</p> : null}
        <div className="grid gap-5 md:grid-cols-2">
          {(["whatsapp", "correo"] as const).map((canal) => {
            const item = items.find((candidate) => candidate.canal === canal)
            if (!item) return null
            const label = canal === "whatsapp" ? "WhatsApp" : "Correo"
            return (
              <div key={canal} className="space-y-4 rounded-lg border p-4">
                <div>
                  <h3 className="font-medium">Plantillas de {label}</h3>
                  <p className="text-sm text-muted-foreground">Versión local {item.version_app}. Los cambios quedan registrados en Talia.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`template-ai-${canal}-model`}>Modelo</Label>
                  <Input
                    id={`template-ai-${canal}-model`}
                    value={item.modelo}
                    onChange={(event) => update(canal, "modelo", event.target.value)}
                    maxLength={100}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`template-ai-${canal}-instructions`}>Instrucciones</Label>
                  <Textarea
                    id={`template-ai-${canal}-instructions`}
                    value={item.instrucciones}
                    onChange={(event) => update(canal, "instrucciones", event.target.value)}
                    rows={18}
                    maxLength={30_000}
                    className="max-h-[28rem] min-h-64 resize-y font-mono text-xs leading-5"
                    placeholder="Escribe las instrucciones para generar este tipo de plantilla. Usa {{instruccion_usuario}}, {{contexto_empresa}} y las demás variables disponibles."
                  />
                  <p className="text-xs text-muted-foreground">Las variables entre llaves dobles se sustituyen con datos validados por Talia.</p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={item.activo} onChange={(event) => update(canal, "activo", event.target.checked)} />
                  Prompt activo
                </label>
                <Button type="button" onClick={() => void save(item)} disabled={saving !== null}>
                  {saving === canal ? "Guardando…" : "Guardar prompt"}
                </Button>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
