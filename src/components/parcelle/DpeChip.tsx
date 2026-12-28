import { DPE_COLORS } from "@/config/layers";

export function DpeChip({ label }: { label: string }) {
  const c = DPE_COLORS[label as keyof typeof DPE_COLORS] ?? "#98a2b3";
  return <span className="inline-grid size-6 place-items-center rounded text-xs font-bold text-black" style={{ background: c }}>{label}</span>;
}
