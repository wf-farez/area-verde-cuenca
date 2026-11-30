// Genera public/data/areas-verdes.geojson y public/data/resumen.json
//   node scripts/build_areas.mjs            usa raw/osm.json si existe; si no, lo descarga de Overpass
//   node scripts/build_areas.mjs --descargar  fuerza una descarga nueva de OpenStreetMap
//
// 1. Descarga de OpenStreetMap (Overpass) los polígonos verdes del área urbana de Cuenca.
// 2. Les asigna una categoría y quita los solapes (un juego infantil dentro de un parque cuenta una sola vez).
// 3. Los recorta con las 15 parroquias urbanas y calcula su superficie (m², geodésica).
// 4. Calcula la cobertura a 300 m de un área verde de 0,5 ha o más (criterio de accesibilidad de la OMS Europa).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as turf from "@turf/turf";
import osmtogeojson from "osmtogeojson";

const aqui = (p) => new URL(p, import.meta.url);
const RAW = aqui("../raw/osm.json");
const OUT = aqui("../public/data/");

// [sur, oeste, norte, este] — área urbana con un margen
const BBOX = [-2.945, -79.08, -2.815, -78.88];

// Orden = prioridad cuando dos polígonos se solapan (gana el primero)
export const CATEGORIAS = [
  ["deporte", (t) => t.leisure === "pitch" || t.leisure === "sports_centre" || t.leisure === "track"],
  ["juegos", (t) => t.leisure === "playground"],
  ["jardin", (t) => t.leisure === "garden"],
  ["parque", (t) => t.leisure === "park" || t.landuse === "village_green" || t.leisure === "recreation_ground" || t.landuse === "recreation_ground"],
  ["bosque", (t) => t.landuse === "forest" || t.natural === "wood" || t.natural === "scrub"],
  ["cesped", (t) => t.landuse === "grass" || t.landuse === "meadow" || t.natural === "grassland"],
];

const QUERY = `[out:json][timeout:180];
(
  nwr["leisure"~"^(park|garden|playground|recreation_ground|pitch|sports_centre|track)$"](${BBOX});
  nwr["landuse"~"^(grass|village_green|recreation_ground|forest|meadow)$"](${BBOX});
  nwr["natural"~"^(wood|scrub|grassland)$"](${BBOX});
);
out body; >; out skel qt;`;

async function descargar() {
  const servidores = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
  for (let intento = 0; intento < 2; intento++) {
    for (const url of servidores) {
      console.log(`Descargando OpenStreetMap de ${url}…`);
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "visor-area-verde/1.0" },
          body: "data=" + encodeURIComponent(QUERY),
        });
        if (!r.ok) { console.log(`  respondió ${r.status}`); continue; }
        const txt = await r.text();
        const json = JSON.parse(txt);
        writeFileSync(RAW, txt);
        return json;
      } catch (e) { console.log(`  falló: ${e.message}`); }
    }
    await new Promise((r) => setTimeout(r, 10000));
  }
  throw new Error("Ningún servidor Overpass respondió; vuelve a intentarlo más tarde.");
}

const clave = (s) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)/g, "").trim().toUpperCase();
const redondear = (g) => JSON.parse(JSON.stringify(g, (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v)));
const solape = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const poligonal = (f) => f?.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon");

const osm = existsSync(RAW) && !process.argv.includes("--descargar") ? JSON.parse(readFileSync(RAW, "utf8")) : await descargar();
console.log(`OSM: ${osm.elements.length} elementos (${osm.osm3s?.timestamp_osm_base ?? "fecha desconocida"})`);
const gj = osmtogeojson(osm);

// --- 1. polígonos verdes con categoría
const verdes = [];
for (const f of gj.features) {
  if (!poligonal(f)) continue;
  const t = f.properties.tags ?? f.properties;
  const cat = CATEGORIAS.find(([, test]) => test(t));
  if (!cat) continue;
  verdes.push({ type: "Feature", geometry: f.geometry, properties: { cat: cat[0], nombre: t.name ?? null, osm: f.properties.id ?? f.id } });
}
verdes.sort((a, b) => CATEGORIAS.findIndex(([c]) => c === a.properties.cat) - CATEGORIAS.findIndex(([c]) => c === b.properties.cat));
console.log(`Polígonos verdes: ${verdes.length}`);

// --- 2. quitar solapes (en orden de prioridad)
const hechos = [];
const unicos = [];
for (const f of verdes) {
  let pieza = f;
  const bb = turf.bbox(f);
  for (const h of hechos) {
    if (!pieza) break;
    if (!solape(bb, h.bb)) continue;
    try {
      pieza = turf.difference(turf.featureCollection([pieza, h.f]));
    } catch { /* geometría inválida: se deja como está */ }
  }
  hechos.push({ f, bb });
  if (pieza && poligonal(pieza)) unicos.push({ ...pieza, properties: f.properties });
}

// --- 3. recorte por parroquia urbana
const territorios = JSON.parse(readFileSync(aqui("../public/data/territorios-poblacion-cuenca.geojson"), "utf8"));
const zonas = territorios.features
  .filter((f) => f.properties.nivel === "parroquia" && f.properties.area === "urbana")
  .map((f) => ({ id: clave(f.properties.nombre), nombre: f.properties.nombre, f, bb: turf.bbox(f), m2: turf.area(f) }));

const salida = [];
for (const v of unicos) {
  const bb = turf.bbox(v);
  for (const z of zonas) {
    if (!solape(bb, z.bb)) continue;
    let r = null;
    try { r = turf.intersect(turf.featureCollection([v, z.f])); } catch { r = null; }
    if (!r || !poligonal(r)) continue;
    const m2 = turf.area(r);
    if (m2 < 5) continue;
    salida.push({ type: "Feature", geometry: redondear(r.geometry), properties: { ...v.properties, z: z.id, m2: Math.round(m2) } });
  }
}
console.log(`Piezas dentro de las parroquias urbanas: ${salida.length}`);

// --- 4. accesibilidad: 300 m a un área verde pública ≥ 0,5 ha (parques, jardines, juegos, bosque)
const PUBLICAS = new Set(["parque", "jardin", "juegos", "bosque"]);
const grandes = salida.filter((f) => PUBLICAS.has(f.properties.cat) && f.properties.m2 >= 5000);
let cobertura = null;
for (const g of grandes) {
  const b = turf.buffer(g, 300, { units: "meters", steps: 6 });
  cobertura = cobertura ? turf.union(turf.featureCollection([cobertura, b])) : b;
}
const acceso = {};
for (const z of zonas) {
  let m2 = 0;
  if (cobertura) {
    try { const r = turf.intersect(turf.featureCollection([cobertura, z.f])); m2 = r ? turf.area(r) : 0; } catch { m2 = 0; }
  }
  acceso[z.id] = Math.round(m2);
}
console.log(`Áreas verdes ≥ 0,5 ha: ${grandes.length}`);

// --- población 2022 por parroquia urbana y tasa del área urbana (2010–2022)
const pob = JSON.parse(readFileSync(aqui("poblacion.json"), "utf8"));
const urbana = pob.parroquias.find((p) => p.id === "010150");
const tasa = Math.log(urbana.censos["2022"].t / urbana.censos["2010"].t) / 12;
const pobDe = new Map(pob.parroquias.filter((p) => p.grupo === "010150").map((p) => [clave(p.nombre), p.censos["2022"].t]));

const resumen = {
  generado: new Date().toISOString().slice(0, 10),
  fuenteOSM: osm.osm3s?.timestamp_osm_base ?? null,
  tasaUrbana: tasa,
  anioPoblacion: 2022,
  zonas: zonas.map((z) => ({ id: z.id, nombre: z.nombre, m2: Math.round(z.m2), poblacion: pobDe.get(z.id) ?? null, acceso300: acceso[z.id] })),
};
const faltan = resumen.zonas.filter((z) => z.poblacion == null).map((z) => z.nombre);
if (faltan.length) throw new Error("Sin población para: " + faltan.join(", "));

writeFileSync(new URL("areas-verdes.geojson", OUT), JSON.stringify({ type: "FeatureCollection", features: salida }));
writeFileSync(new URL("cobertura-300m.geojson", OUT), JSON.stringify({ type: "FeatureCollection", features: cobertura ? [{ ...cobertura, geometry: redondear(cobertura.geometry), properties: {} }] : [] }));
writeFileSync(new URL("resumen.json", OUT), JSON.stringify(resumen, null, 1));
const total = salida.reduce((t, f) => t + f.properties.m2, 0);
console.log(`Listo: ${(total / 10000).toFixed(1)} ha de área verde en el área urbana.`);
