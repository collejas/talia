"use server";

import { callCrmApi } from "@/lib/api/crm";
import type { ContactCards, ContactTableRow } from "@/lib/contactos/types";

type CrmContactSummary = {
  total?: number;
  completos?: number;
  incompletos?: number;
  activos?: number;
  leads?: number;
  propietarios?: number;
  topPropietarioNombre?: string | null;
  topPropietarioTotal?: number;
  ultimo?: string | null;
};

type CrmContactListRow = {
  persona_id?: string | null;
  contacto_id: string;
  codigo_contacto: string | null;
  codigo_cuenta: string | null;
  nombre: string | null;
  correo: string | null;
  telefono: string | null;
  estado: string | null;
  captura_estado: string | null;
  origen: string | null;
  creado_en: string;
  actualizado_en: string | null;
  company_name: string | null;
  propietario_id: string | null;
  propietario_nombre: string | null;
  creado_por_tipo: "usuario_humano" | "humano_externo" | "talia" | "desconocido" | null;
  creado_por_usuario_id: string | null;
  creado_por_nombre: string | null;
  ultimo_contacto_en: string | null;
  conversaciones: number | null;
  notes: string | null;
  rfc: string | null;
  puesto: string | null;
  area: string | null;
  rol_decision: string | null;
  codigo_postal: string | null;
  entidad: string | null;
  municipio: string | null;
  pais: string | null;
  website: string | null;
  tipo_establecimiento: string | null;
  fecha_incorporacion: string | null;
  cuenta_tipo?: string | null;
  tamano?: string | null;
  total_rows: number;
  can_view_sensitive_fields?: boolean | null;
};

export type ContactosPayload = {
  cards: ContactCards;
  table: ContactTableRow[];
  totalRows: number;
  errors: string[];
};

const DEFAULT_LIMIT = 200;

export async function loadContactosData(): Promise<ContactosPayload> {
  const [resumen, listado] = await Promise.all([
    callCrmApi<CrmContactSummary>("/crm/contacts/summary"),
    callCrmApi<CrmContactListRow[]>("/crm/contacts/list", {
      searchParams: {
        limit: String(DEFAULT_LIMIT),
      },
    }),
  ]);

  const errors: string[] = [];
  if (!resumen.ok) errors.push(resumen.error);
  if (!listado.ok) errors.push(listado.error);

  const listRows = listado.ok ? listado.data : undefined;
  const cards = shouldUseSummary(resumen.ok ? resumen.data : undefined, listRows)
    ? mergeCardsWithTopOwner(
        mapCardsFromSummary(resumen.ok ? resumen.data : undefined),
        mapCardsFromList(listRows),
      )
    : mapCardsFromList(listRows);
  const table = mapTable(listRows);
  const totalRows =
    Array.isArray(listRows) && listRows.length
      ? listRows[0].total_rows ?? listRows.length
      : 0;

  return {
    cards,
    table,
    totalRows,
    errors: Array.from(new Set(errors)),
  };
}

function shouldUseSummary(payload: CrmContactSummary | undefined, rows: CrmContactListRow[] | undefined): boolean {
  if (!payload) return false;
  const hasSummaryValue =
    Number(payload.total ?? 0) > 0 ||
    Number(payload.completos ?? 0) > 0 ||
    Number(payload.incompletos ?? 0) > 0 ||
    Number(payload.activos ?? 0) > 0 ||
    Number(payload.leads ?? 0) > 0 ||
    Number(payload.propietarios ?? 0) > 0 ||
    Number(payload.topPropietarioTotal ?? 0) > 0 ||
    Boolean(payload.topPropietarioNombre) ||
    Boolean(payload.ultimo);
  if (hasSummaryValue) return true;
  return !rows || rows.length === 0;
}

function mapCardsFromSummary(payload?: CrmContactSummary): ContactCards {
  return {
    total: payload?.total ?? 0,
    completos: payload?.completos ?? 0,
    incompletos: payload?.incompletos ?? 0,
    activos: payload?.activos ?? 0,
    leads: payload?.leads ?? 0,
    propietarios: payload?.propietarios ?? 0,
    topPropietarioNombre: payload?.topPropietarioNombre ?? null,
    topPropietarioTotal: payload?.topPropietarioTotal ?? 0,
    ultimo: payload?.ultimo ?? null,
  };
}

function mapCardsFromList(payload?: CrmContactListRow[] | null): ContactCards {
  if (!payload || !payload.length) {
    return {
      total: 0,
      completos: 0,
      incompletos: 0,
      activos: 0,
      leads: 0,
      propietarios: 0,
      topPropietarioNombre: null,
      topPropietarioTotal: 0,
      ultimo: null,
    };
  }

  const ownerCounts = new Map<string, { label: string; count: number }>();
  const counts = payload.reduce(
    (acc, row) => {
      const estado = normalizeLabel(row.estado).trim().toLowerCase();
      if (isCaptureComplete(row)) acc.completos += 1;
      else acc.incompletos += 1;
      if (estado === "activo") acc.activos += 1;
      if (estado === "lead") acc.leads += 1;
      const ownerId = (row.propietario_id || "").trim();
      const ownerName = (row.propietario_nombre || "").trim();
      if (ownerId) {
        acc.propietarios.add(ownerId);
        const current = ownerCounts.get(ownerId);
        ownerCounts.set(ownerId, {
          label: ownerName || ownerId,
          count: (current?.count ?? 0) + 1,
        });
      }
      const createdAt = row.creado_en && !Number.isNaN(Date.parse(row.creado_en)) ? new Date(row.creado_en).getTime() : null;
      if (createdAt !== null && (acc.ultimo === null || createdAt > acc.ultimo)) {
        acc.ultimo = createdAt;
      }
      return acc;
    },
    {
      completos: 0,
      incompletos: 0,
      activos: 0,
      leads: 0,
      propietarios: new Set<string>(),
      ultimo: null as number | null,
    },
  );

  const topOwner = Array.from(ownerCounts.values()).sort((left, right) => {
    if (right.count !== left.count) return right.count - left.count;
    return left.label.localeCompare(right.label, "es");
  })[0];

  return {
    total: payload.length,
    completos: counts.completos,
    incompletos: counts.incompletos,
    activos: counts.activos,
    leads: counts.leads,
    propietarios: counts.propietarios.size,
    topPropietarioNombre: topOwner?.label ?? null,
    topPropietarioTotal: topOwner?.count ?? 0,
    ultimo: counts.ultimo ? new Date(counts.ultimo).toISOString() : null,
  };
}

function mergeCardsWithTopOwner(base: ContactCards, topOwner: ContactCards): ContactCards {
  return {
    ...base,
    topPropietarioNombre: topOwner.topPropietarioNombre,
    topPropietarioTotal: topOwner.topPropietarioTotal,
  };
}

function mapTable(payload?: CrmContactListRow[] | null): ContactTableRow[] {
  if (!payload || !payload.length) return [];
  return payload.map((row, index) => {
    const captureDone = isCaptureComplete(row);
    const status = captureDone ? "Done" : "In Process";
    const conversations = Number.isFinite(row.conversaciones) ? Number(row.conversaciones) : 0;
    const lastContact =
      row.ultimo_contacto_en && !Number.isNaN(Date.parse(row.ultimo_contacto_en))
        ? new Date(row.ultimo_contacto_en).toISOString()
        : "";

    return {
      id: index + 1,
      header: row.nombre?.trim() || row.company_name?.trim() || "Contacto sin nombre",
      type: normalizeLabel(row.estado) || "Desconocido",
      status,
      target: conversations.toString(),
      limit: lastContact,
      reviewer: row.propietario_nombre || "Sin asignar",
      personaId: row.persona_id ?? row.contacto_id,
      raw: {
        persona_id: row.persona_id ?? row.contacto_id,
        contacto_id: row.contacto_id,
        codigo_contacto: row.codigo_contacto,
        codigo_cuenta: row.codigo_cuenta,
        correo: row.correo,
        telefono: row.telefono,
        estado: row.estado,
        captura_estado: row.captura_estado,
        origen: row.origen,
        creado_en: row.creado_en,
        actualizado_en: row.actualizado_en,
        company_name: row.company_name,
        propietario_id: row.propietario_id,
        propietario_nombre: row.propietario_nombre,
        creado_por_tipo: row.creado_por_tipo,
        creado_por_usuario_id: row.creado_por_usuario_id,
        creado_por_nombre: row.creado_por_nombre,
        ultimo_contacto_en: row.ultimo_contacto_en,
        conversaciones: conversations,
        notes: row.notes,
        rfc: row.rfc,
        puesto: row.puesto,
        area: row.area,
        rol_decision: row.rol_decision,
        codigo_postal: row.codigo_postal,
        entidad: row.entidad,
        municipio: row.municipio,
        pais: row.pais,
        website: row.website,
        tipo_establecimiento: row.tipo_establecimiento,
        fecha_incorporacion: row.fecha_incorporacion,
        cuenta_tipo: row.cuenta_tipo,
        tamano: row.tamano,
        can_view_sensitive_fields: row.can_view_sensitive_fields,
        status_meta: {
          label: captureDone ? "Completo" : "Incompleto",
          variant: captureDone ? "default" : "outline",
        },
        metric_meta: {
          value: conversations,
          formatted: conversations.toLocaleString("es-MX"),
        },
      },
    };
  });
}

function isCaptureComplete(row: CrmContactListRow | undefined | null): boolean {
  if (!row) return false;
  return [
    (row.cuenta_tipo || row.codigo_cuenta || "").trim(),
    (row.tamano || "").trim(),
    (row.tipo_establecimiento || "").trim(),
    (row.estado || "").trim(),
    (row.origen || "").trim(),
    (row.puesto || "").trim(),
    (row.rol_decision || "").trim(),
    (row.area || "").trim(),
  ].every((value) => value.length > 0);
}

function normalizeLabel(value: string | null | undefined): string {
  if (!value) return "Desconocido";
  const trimmed = value.trim();
  return trimmed.length ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : "Desconocido";
}
