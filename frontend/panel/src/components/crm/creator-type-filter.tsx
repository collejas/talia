"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type CreatorTypeFilterValue =
  | "all"
  | "talia"
  | "usuario_humano"
  | "humano_externo"
  | "desconocido";

const CREATOR_TYPE_OPTIONS: Array<{ value: Exclude<CreatorTypeFilterValue, "all">; label: string }> = [
  { value: "talia", label: "Tal-IA" },
  { value: "usuario_humano", label: "Usuario humano" },
  { value: "humano_externo", label: "Humano externo" },
  { value: "desconocido", label: "Desconocido" },
];

export function CreatorTypeFilter({
  value,
  onChange,
  id = "creator-type-filter",
}: {
  value: CreatorTypeFilterValue;
  onChange: (value: CreatorTypeFilterValue) => void;
  id?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Creado por</Label>
      <Select value={value} onValueChange={(next) => onChange(next as CreatorTypeFilterValue)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Todos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos</SelectItem>
          {CREATOR_TYPE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function matchesCreatorTypeFilter(
  actualType: unknown,
  filter: CreatorTypeFilterValue,
): boolean {
  return filter === "all" || actualType === filter;
}
