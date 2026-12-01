import type { HouseholdDiner } from "@/lib/domain";
import { dinerColor, dinerTextColor } from "@/lib/diner-colors";

export function dinerBadgeCodes(diners: HouseholdDiner[]) {
  const names = diners.map(row => row.name.trim() || "?");
  return names.map((name, i) => {
    for (const length of [1, 2]) {
      const prefix = name.slice(0, length);
      if (!names.some((other, j) => i !== j && other.toLowerCase().startsWith(prefix.toLowerCase()))) return prefix;
    }
    return String(i + 1);
  });
}

export function DinerBadge({ diner, index, code, legend = false }: { diner: HouseholdDiner; index: number; code?: string; legend?: boolean }) {
  const color = dinerColor(diner, index);
  return <span className="diner-badge" style={{ backgroundColor: color, color: dinerTextColor(color) }} title={diner.name || "Unnamed diner"}>{code && <span aria-hidden="true" className="diner-badge-code">{code}{legend ? " · " : ""}</span>}<span className="diner-badge-name">{diner.name || "Unnamed diner"}</span></span>;
}

export function DinerSwatch({ diner, index }: { diner: HouseholdDiner; index: number }) {
  return <span className="diner-swatch" aria-hidden="true" style={{ backgroundColor: dinerColor(diner, index) }} />;
}
