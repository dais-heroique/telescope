import type { Dessin } from "@/lib/faisabilite/dessin";

export function DessinSvg({ d, titre, className = "" }: { d: Dessin; titre: string; className?: string }) {
  return (
    <svg viewBox={d.vue.map((v) => v.toFixed(2)).join(" ")} role="img" aria-label={titre} className={`block w-full rounded-lg border bg-white ${className}`}>
      {d.formes.map((f, i) => {
        const pts = f.pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
        const p = { points: pts, fill: f.fond ?? "none", stroke: f.trait, strokeWidth: f.epaisseur, strokeDasharray: f.tirets, strokeLinejoin: "round" as const };
        return f.ouvert ? <polyline key={i} {...p} strokeLinecap="round" /> : <polygon key={i} {...p} />;
      })}
      {d.textes.map((t, i) => <text key={i} x={t.p[0]} y={t.p[1]} fontSize={t.taille} fill={t.couleur} fontWeight={t.gras ? 700 : 400} textAnchor="middle" dominantBaseline="central">{t.t}</text>)}
    </svg>
  );
}
