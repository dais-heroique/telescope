import { Document, G, Link, Page, Polygon, Polyline, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { planMasse, volumes, type Dessin } from "@/lib/faisabilite/dessin";
import { AVERTISSEMENT, AVIS, lignes, m2, origineRegle, REFERENCES, source, valeurRegle, zonesTexte } from "@/lib/faisabilite/textes";
import { MESURES, PROGRAMMES, type Faisabilite, type Mesure } from "@/lib/faisabilite/types";
import type { AgencySettings } from "../letters";

const st = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: "Helvetica", fontSize: 9.5, color: "#111", lineHeight: 1.35 },
  h1: { fontSize: 20, lineHeight: 1.2, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  sub: { color: "#555", marginBottom: 12 },
  h2: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6, color: "#0f3d2e" },
  b: { fontFamily: "Helvetica-Bold" },
  gris: { color: "#555" },
  ligne: { flexDirection: "row", borderBottom: "0.5pt solid #dde2ea", paddingVertical: 4, gap: 10 },
  foot: { position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 7.5, color: "#777" },
});

/** Helvetica du PDF n'a pas tous les caractères : espaces fines, puces, flèches et guillemets spéciaux sont remplacés. */
const net = (s: string) => s.replace(/[\u202f\u2009\u2002-\u2008]/g, "\u00a0").replace(/≥/g, "au moins ").replace(/≤/g, "au plus ").replace(/→/g, ":").replace(/²/g, "²").replace(/[^\u0009\u000a\u0020-\u00ff\u0152\u0153\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20ac]/g, "");

function Dessine({ d, w, h }: { d: Dessin; w: number; h: number }) {
  // Tout est mis à l'échelle ici : le moteur PDF gère mal les très petits textes dans une vue agrandie
  const k = Math.min(w / d.vue[2], h / d.vue[3]);
  const p = (q: [number, number]) => `${((q[0] - d.vue[0]) * k).toFixed(2)},${((q[1] - d.vue[1]) * k).toFixed(2)}`;
  return (
    <Svg width={d.vue[2] * k} height={d.vue[3] * k} viewBox={`0 0 ${d.vue[2] * k} ${d.vue[3] * k}`}>
      <G>
        {d.formes.map((f, i) => {
          const a = { points: f.pts.map(p).join(" "), fill: f.fond ?? "none", stroke: f.trait ?? "none", strokeWidth: (f.epaisseur ?? 0) * k };
          return f.ouvert ? <Polyline key={i} {...a} /> : <Polygon key={i} {...a} {...(f.tirets ? { strokeDasharray: f.tirets.split(" ").map((v) => (Number(v) * k).toFixed(2)).join(" ") } : {})} />;
        })}
        {d.textes.map((t, i) => <Text key={i} x={(t.p[0] - d.vue[0]) * k} y={(t.p[1] - d.vue[1]) * k + t.taille * k * 0.35} style={{ fontSize: t.taille * k, fontFamily: t.gras ? "Helvetica-Bold" : "Helvetica" }} fill={t.couleur} textAnchor="middle">{net(t.t)}</Text>)}
      </G>
    </Svg>
  );
}

export async function renderFaisabilitePdf(e: Faisabilite, s: AgencySettings): Promise<Buffer> {
  const r = e.resultat!, d = e.donnees!;
  const Pied = () => <Text style={st.foot} fixed>{net(`${AVERTISSEMENT} Sources : cadastre, Géoportail de l'urbanisme et IGN, DVF (Etalab), BDNB (CSTB), Géorisques.`)}</Text>;
  return renderToBuffer(
    <Document title={`Étude de faisabilité : ${e.titre}`} author={s.agence || "Conforva"}>
      <Page size="A4" style={st.page}>
        <Text style={st.h1}>{net(e.titre)}</Text>
        <Text style={st.sub}>{net(`Étude de faisabilité, ${PROGRAMMES[e.programme].toLowerCase()}${s.agence ? `, par ${s.agence}` : ""}, le ${new Date(e.creeLe * 1000).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`)}</Text>
        <Text>{net(`Terrain de ${m2(d.terrain.surface)}, parcelle${d.terrain.parcelles.length > 1 ? "s" : ""} ${d.terrain.parcelles.map((p) => p.idu).join(", ")}. Zone : ${zonesTexte(d)}.`)}</Text>
        <Text style={st.h2}>{AVIS[r.constructible]}</Text>
        <Text>{net(r.avis)}</Text>
        {!d.reglement && <Text style={{ marginTop: 6, color: "#b3261e" }}>Le règlement d&apos;urbanisme n&apos;a pas pu être lu : les chiffres reposent sur des hypothèses prudentes.</Text>}
        {r.scenarios.length > 0 && (
          <View wrap={false}>
            <Text style={st.h2}>Les projets comparés</Text>
            {r.scenarios.map((x, i) => (
              <View key={i} style={st.ligne}>
                <Text style={{ ...st.b, width: 150 }}>{net(x.nom)}</Text>
                <Text style={{ flex: 1 }}>{net(lignes(x).filter(([k]) => ["Hauteur", "Surface de plancher", "Logements", "Parking"].includes(k)).map(([k, v]) => `${k} : ${v}`).join(". "))}</Text>
              </View>
            ))}
          </View>
        )}
        <View wrap={false}>
          <Text style={st.h2}>Les règles utilisées pour le calcul</Text>
          {(Object.keys(MESURES) as Mesure[]).map((m) => (
            <View key={m} style={st.ligne}><Text style={{ flex: 1 }}>{MESURES[m].nom}</Text><Text style={{ ...st.b, width: 120 }}>{net(valeurRegle(r.retenues, m))}</Text><Text style={{ ...st.gris, width: 110 }}>{origineRegle(r, m)}</Text></View>
          ))}
        </View>
        <Pied />
      </Page>

      {r.scenarios.map((x, i) => (
        <Page key={i} size="A4" style={st.page}>
          <Text style={st.h1}>{net(x.nom)}</Text>
          <Text style={{ marginBottom: 10 }}>{net(x.idee)}</Text>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <View style={{ width: 252 }}><Dessine d={planMasse(d.terrain, x, e.demolir)} w={252} h={270} /><Text style={st.gris}>Plan de masse (rouge : côté rue)</Text></View>
            <View style={{ width: 252 }}><Dessine d={volumes(d.terrain, x, e.demolir)} w={252} h={270} /><Text style={st.gris}>Volumes</Text></View>
          </View>
          <View style={{ marginTop: 12 }}>{lignes(x).map(([k, v]) => <View key={k} style={st.ligne}><Text style={{ flex: 1 }}>{k}</Text><Text style={st.b}>{net(v)}</Text></View>)}</View>
          {x.alertes.map((a) => <Text key={a} style={{ marginTop: 6, color: "#b3261e" }}>{net(a)}</Text>)}
          <View style={{ flexDirection: "row", gap: 16, marginTop: 12 }}>
            {([["Atouts", x.atouts], ["Limites", x.limites]] as const).map(([t, l]) => <View key={t} style={{ flex: 1 }}><Text style={st.b}>{t}</Text>{l.map((y) => <Text key={y} style={{ marginTop: 2 }}>- {net(y)}</Text>)}</View>)}
          </View>
          <Pied />
        </Page>
      ))}

      <Page size="A4" style={st.page}>
        {r.regles.length > 0 && <Text style={{ ...st.h2, marginTop: 0 }}>Ce que dit le règlement</Text>}
        {d.reglement && r.regles.length > 0 && <Text style={{ ...st.gris, marginBottom: 4 }}>Source : {d.reglement.url ? <Link src={d.reglement.url}>{net(d.reglement.nom)}</Link> : net(d.reglement.nom)}</Text>}
        {r.regles.map((x, i) => (
          <View key={i} style={st.ligne} wrap={false}>
            <Text style={{ ...st.b, width: 95 }}>{net(x.theme)}</Text>
            <View style={{ flex: 1 }}><Text>{net(x.regle)}</Text>{x.citation && <Text style={st.gris}>« {net(x.citation)} »</Text>}</View>
            <Text style={{ ...st.gris, width: 90, textAlign: "right" }}>{net(source(x))}{"\n"}{x.verifiee ? "citation retrouvée" : "à vérifier"}</Text>
          </View>
        ))}
        {r.contraintes.length > 0 && <Text style={st.h2}>Les contraintes du terrain</Text>}
        {r.contraintes.map((c, i) => <View key={i} style={st.ligne} wrap={false}><Text style={{ ...st.b, width: 95 }}>{net(c.sujet)}</Text><Text style={{ flex: 1 }}>{net(c.effet)}</Text><Text style={{ ...st.gris, width: 90, textAlign: "right" }}>{c.importance}</Text></View>)}
        {r.a_verifier.length > 0 && <Text style={st.h2}>À vérifier avant d&apos;aller plus loin</Text>}
        {r.a_verifier.map((v, i) => <View key={i} style={st.ligne} wrap={false}><Text style={{ flex: 1 }}>{net(v.point)}</Text><Text style={{ ...st.gris, width: 150, textAlign: "right" }}>{net(v.aupres_de)}</Text></View>)}
        <Text style={{ ...st.gris, marginTop: 14 }}>{net(REFERENCES)}</Text>
        <Pied />
      </Page>
    </Document>,
  );
}
