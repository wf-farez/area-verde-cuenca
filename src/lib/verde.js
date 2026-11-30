// Cálculos de área verde (puros, sin dependencias).

export const CATEGORIAS = {
  parque: { label: "Parques y plazas verdes", color: [46, 139, 62], def: true, ayuda: "leisure=park, village_green, recreation_ground" },
  jardin: { label: "Jardines", color: [140, 200, 90], def: true, ayuda: "leisure=garden" },
  juegos: { label: "Juegos infantiles", color: [240, 170, 0], def: true, ayuda: "leisure=playground" },
  bosque: { label: "Bosque y vegetación urbana", color: [16, 84, 44], def: true, ayuda: "landuse=forest, natural=wood, natural=scrub" },
  cesped: { label: "Césped, parterres y prados", color: [190, 222, 140], def: true, ayuda: "landuse=grass, landuse=meadow, natural=grassland" },
  deporte: { label: "Canchas y centros deportivos", color: [140, 110, 200], def: false, ayuda: "leisure=pitch, sports_centre, track (muchas son de cemento o césped sintético)" },
};

export const ESTANDARES = [
  { v: 9, label: "9 m²/hab · OMS" },
  { v: 10, label: "10 m²/hab" },
  { v: 12, label: "12 m²/hab" },
  { v: 15, label: "15 m²/hab" },
];

export const ANIO_BASE = 2022;
export const ANIO_MAX = 2050;

export const num = (n, d = 0) =>
  n == null || !isFinite(n) ? "—" : n.toLocaleString("es-EC", { maximumFractionDigits: d, minimumFractionDigits: d });
export const ha = (m2, d = 1) => num(m2 / 10000, d);

/** Proyección exponencial: P·e^(r·t) */
export const proyectar = (p0, tasa, anio) => p0 * Math.exp(tasa * (anio - ANIO_BASE));

/** Indicadores de una zona (o del total) para un año y un estándar. */
export function calcular({ m2Verde, m2Zona, poblacion, acceso300 }, { tasa, anio, estandar }) {
  const pob = proyectar(poblacion, tasa, anio);
  const requerido = pob * estandar;
  return {
    m2Verde, m2Zona, poblacion: pob, acceso300,
    porHab: pob > 0 ? m2Verde / pob : null,
    pctVerde: m2Zona > 0 ? (m2Verde / m2Zona) * 100 : null,
    requerido,
    deficit: requerido - m2Verde, // > 0 falta, < 0 sobra
    cumple: m2Verde >= requerido,
    pctAcceso: m2Zona > 0 && acceso300 != null ? (acceso300 / m2Zona) * 100 : null,
  };
}

/** Año en que deja de cumplirse el estándar (con el área verde actual), o null. */
export function anioLimite(m2Verde, poblacion, tasa, estandar) {
  if (tasa <= 0) return m2Verde >= poblacion * estandar ? null : ANIO_BASE;
  const t = Math.log(m2Verde / (poblacion * estandar)) / tasa;
  return t < 0 ? ANIO_BASE : ANIO_BASE + t;
}

export const METRICAS = {
  porHab: { label: "Área verde por habitante (m²/hab)", fmt: (x) => num(x, 1), unidad: "m²/hab" },
  deficit: { label: "Déficit (+) o superávit (−) frente al estándar (ha)", fmt: (x) => num(x / 10000, 1), unidad: "ha" },
  pctVerde: { label: "% del territorio con área verde", fmt: (x) => num(x, 1) + " %", unidad: "%" },
  pctAcceso: { label: "% del territorio a ≤ 300 m de un área verde ≥ 0,5 ha", fmt: (x) => num(x, 0) + " %", unidad: "%" },
  m2Verde: { label: "Área verde (ha)", fmt: (x) => num(x / 10000, 1), unidad: "ha" },
};

// Paletas de 4 clases: rojo = no cumple, azul = cumple (no se confunden con los polígonos verdes)
const ROJO_AZUL = [[202, 0, 32], [244, 165, 130], [146, 197, 222], [5, 113, 176]];
export const TOMATE = [250, 128, 100];
export const VERDE = [120, 190, 100];
// 4 tonos del mismo verde (de claro a oscuro) para los indicadores sin cumple / no cumple
const VERDES = [[214, 236, 205], [170, 215, 150], [120, 190, 100], [70, 145, 60]];

/** Clases del relleno: 4 intervalos de igual tamaño. */
export function crearClases(metrica, valores, estandar) {
  const f = METRICAS[metrica].fmt;
  // m²/hab y déficit: solo dos colores claros: tomate = no cumple, verde = cumple
  if (metrica === "porHab" || metrica === "deficit") {
    const clases = [
      { color: TOMATE, etiqueta: "No cumple" },
      { color: VERDE, etiqueta: "Cumple" },
    ];
    // porHab: cumple si x ≥ estándar; déficit: cumple si x ≤ 0 (no falta nada)
    const claseDe = (x) => (x == null || !isFinite(x) ? -1 : (metrica === "porHab" ? x >= estandar : x <= 0) ? 1 : 0);
    return { clases, claseDe };
  }
  let cortes, colores;
  if (metrica === "porHab") {
    // tramos de medio estándar: 0–½, ½–1, 1–1½, más de 1½ (el estándar queda en el límite rojo/azul)
    cortes = [0.5, 1, 1.5].map((k) => k * estandar);
    colores = ROJO_AZUL;
  } else if (metrica === "deficit") {
    // simétrico alrededor de 0: positivo = falta (rojo); negativo = sobra (azul)
    const m = Math.max(1, ...valores.map((v) => Math.abs(v ?? 0)));
    const paso = Math.ceil(m / 2 / 10000) * 10000; // en hectáreas redondas
    cortes = [-paso, 0, paso];
    colores = [...ROJO_AZUL].reverse();
  } else {
    // de 0 al máximo, en 4 tramos iguales con números redondos
    const v = valores.filter((x) => x != null && isFinite(x));
    const max = Math.max(...v, 0);
    const bruto = max / 4 || 1;
    const mag = 10 ** Math.floor(Math.log10(bruto));
    const paso = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((p) => p >= bruto);
    cortes = [1, 2, 3].map((i) => i * paso);
    colores = VERDES;
  }
  const clases = [...cortes, Infinity].map((hasta, i) => ({
    hasta,
    color: colores[Math.min(i, colores.length - 1)],
    etiqueta: metrica === "deficit"
      ? [`Sobran más de ${f(-cortes[0])} ha`, `Sobran hasta ${f(-cortes[0])} ha`, `Faltan hasta ${f(cortes[2])} ha`, `Faltan más de ${f(cortes[2])} ha`][i]
      : i === 0 ? `Hasta ${f(cortes[0])}` : hasta === Infinity ? `Más de ${f(cortes[i - 1])}` : `${f(cortes[i - 1])} a ${f(hasta)}`,
  }));
  const claseDe = (x) => {
    if (x == null || !isFinite(x)) return -1;
    const i = clases.findIndex((c) => x <= c.hasta);
    return i === -1 ? clases.length - 1 : i;
  };
  return { clases, claseDe };
}

export const colorTexto = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b < 120 ? [255, 255, 255] : [18, 25, 35]);

export const clave = (s) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)/g, "").trim().toUpperCase();

/** Centro del polígono mayor (para rótulos). */
export function rotuloDe(geom) {
  const ps = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  const area = (r) => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0));
  const anillo = ps.map((p) => p[0]).reduce((a, b) => (area(b) > area(a) ? b : a));
  let cx = 0, cy = 0, a = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const f = anillo[j][0] * anillo[i][1] - anillo[i][0] * anillo[j][1];
    a += f; cx += (anillo[j][0] + anillo[i][0]) * f; cy += (anillo[j][1] + anillo[i][1]) * f;
  }
  const xs = anillo.map((p) => p[0]);
  return { position: [cx / (3 * a), cy / (3 * a)], ancho: Math.max(...xs) - Math.min(...xs) };
}
