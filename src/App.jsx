import { useEffect, useMemo, useState } from "react";
import MapView, { bboxDe } from "./MapView.jsx";
import { CajaEstandar, CajaParroquias, Campo } from "./Campos.jsx";
import { ResultadosPlanifica, usePlanifica } from "./Planifica.jsx";
import {
  ANIO_BASE, ANIO_MAX, CATEGORIAS, METRICAS,
  calcular, clave, colorTexto, crearClases, ha, num, rotuloDe,
} from "./lib/verde.js";

const TITULO = "Área verde urbana de Cuenca";
const BASE = import.meta.env.BASE_URL;
const SIN_DATO = [240, 239, 236];
const TODAS = Object.keys(CATEGORIAS);
const INDICADOR_CORTO = {
  porHab: "m² por habitante",
  pctVerde: "% del territorio verde",
  pctAcceso: "% a ≤ 300 m de área verde",
  m2Verde: "Área verde (ha)",
};

const cargar = (f) => fetch(`${BASE}data/${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });

export default function App() {
  const [crudo, setCrudo] = useState(null);
  const [error, setError] = useState(null);

  const [seccion, setSeccion] = useState("mapa"); // "mapa" | "verificar"
  const plan = usePlanifica(9);
  const [cats, setCats] = useState(() => new Set(TODAS.filter((c) => CATEGORIAS[c].def)));
  const [sel, setSel] = useState([]); // parroquias elegidas (vacío = toda el área urbana)
  const esSel = (id) => sel.length === 0 || sel.includes(id);
  const alternarZona = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const [metrica, setMetrica] = useState("porHab");
  const [estandar, setEstandar] = useState(9);
  const [anio, setAnio] = useState(ANIO_BASE);
  const [verRelleno, setVerRelleno] = useState(true);
  const [verVerdes, setVerVerdes] = useState(true);
  const [verCobertura, setVerCobertura] = useState(false);
  const [orden, setOrden] = useState({ k: "porHab", d: 1 });
  const [panel, setPanel] = useState(null);
  const [encuadre, setEncuadre] = useState(null);

  useEffect(() => {
    Promise.all(["territorios-poblacion-cuenca.geojson", "limite-cantonal-cuenca.geojson", "areas-verdes.geojson", "cobertura-300m.geojson", "resumen.json"].map(cargar))
      .then(([territorios, canton, verdes, cobertura, resumen]) => setCrudo({ territorios, canton, verdes, cobertura, resumen }))
      .catch((e) => setError(String(e)));
  }, []);

  const base = useMemo(() => {
    if (!crudo) return null;
    const res = new Map(crudo.resumen.zonas.map((z) => [z.id, z]));
    const tf = crudo.territorios.features;
    const zonasGeo = { type: "FeatureCollection", features: [] };
    const zonas = [];
    for (const f of tf) {
      if (f.properties.nivel !== "parroquia" || f.properties.area !== "urbana") continue;
      const id = clave(f.properties.nombre);
      const r = res.get(id);
      if (!r) continue;
      zonasGeo.features.push({ type: "Feature", geometry: f.geometry, properties: { id } });
      zonas.push({ ...r, nombre: f.properties.nombre, geom: f.geometry, rotulo: rotuloDe(f.geometry) });
    }
    const contexto = { areaUrbana: tf.filter((f) => f.properties.nivel === "area" && f.properties.area === "urbana"), canton: crudo.canton };
    return { zonas, zonaPorId: new Map(zonas.map((z) => [z.id, z])), zonasGeo, contexto, resumen: crudo.resumen };
  }, [crudo]);

  const tasa = base?.resumen.tasaUrbana ?? 0;
  const opc = useMemo(() => ({ tasa, anio, estandar }), [tasa, anio, estandar]);

  // Área verde por zona y categoría (con las categorías elegidas)
  const verdesVis = useMemo(
    () => (crudo ? { type: "FeatureCollection", features: crudo.verdes.features.filter((f) => cats.has(f.properties.cat) && (sel.length === 0 || sel.includes(f.properties.z))) } : null),
    [crudo, cats, sel],
  );
  const verdePorZona = useMemo(() => {
    const m = new Map();
    if (!crudo) return m;
    for (const f of crudo.verdes.features) {
      const p = f.properties;
      let z = m.get(p.z);
      if (!z) m.set(p.z, (z = Object.fromEntries(TODAS.map((c) => [c, 0]))));
      z[p.cat] += p.m2;
    }
    return m;
  }, [crudo]);
  const verdeDe = (id) => { const z = verdePorZona.get(id); return z ? TODAS.reduce((t, c) => t + (cats.has(c) ? z[c] : 0), 0) : 0; };

  const filas = useMemo(
    () => (base ? base.zonas.map((z) => ({ id: z.id, nombre: z.nombre, ...calcular({ m2Verde: verdeDe(z.id), m2Zona: z.m2, poblacion: z.poblacion, acceso300: z.acceso300 }, opc) })) : []),
    [base, cats, verdePorZona, opc], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const porId = useMemo(() => new Map(filas.map((f) => [f.id, f])), [filas]);
  const agregar = (zs) => {
    const s = (k) => zs.reduce((t, z) => t + z[k], 0);
    return calcular({ m2Verde: zs.reduce((t, z) => t + (porId.get(z.id)?.m2Verde ?? 0), 0), m2Zona: s("m2"), poblacion: s("poblacion"), acceso300: s("acceso300") }, opc);
  };
  const total = useMemo(() => (base ? agregar(base.zonas) : null), [base, porId, opc]); // eslint-disable-line react-hooks/exhaustive-deps
  const zonasSel = useMemo(() => (base ? sel.map((id) => base.zonaPorId.get(id)).filter(Boolean) : []), [base, sel]);
  const actual = useMemo(() => (zonasSel.length === 0 ? total : zonasSel.length === 1 ? porId.get(zonasSel[0].id) : agregar(zonasSel)), [zonasSel, total, porId, opc]); // eslint-disable-line react-hooks/exhaustive-deps
  const porCat = useMemo(() => {
    const ids = sel.length ? sel : base?.zonas.map((z) => z.id) ?? [];
    return Object.fromEntries(TODAS.map((c) => [c, ids.reduce((t, id) => t + (verdePorZona.get(id)?.[c] ?? 0), 0)]));
  }, [sel, base, verdePorZona]);

  // Mapa
  const { clases, claseDe } = useMemo(() => crearClases(metrica, filas.map((f) => f[metrica]), estandar), [filas, metrica, estandar]);
  const colorZona = useMemo(() => (id) => {
    if (!esSel(id)) return [225, 225, 225, 200]; // otras parroquias, apagadas
    const f = porId.get(id);
    if (!f || !verRelleno) return [255, 255, 255, 1];
    const c = claseDe(f[metrica]);
    return c < 0 ? [...SIN_DATO, 180] : [...clases[c].color, 120];
  }, [porId, verRelleno, claseDe, clases, metrica, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const colorVerde = useMemo(() => (f) => [...CATEGORIAS[f.properties.cat].color, !esSel(f.properties.z) ? 50 : 235], [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const etiquetas = useMemo(() => filas.flatMap((f) => {
    const z = base.zonaPorId.get(f.id);
    const c = claseDe(f[metrica]);
    return [{ text: METRICAS[metrica].fmt(f[metrica]), nombre: f.nombre.toUpperCase(), position: z.rotulo.position, ancho: z.rotulo.ancho, color: colorTexto(clases[c]?.color ?? SIN_DATO), activa: esSel(f.id) }];
  }), [filas, base, metrica, claseDe, clases, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (zonasSel.length) setEncuadre(bboxDe(zonasSel.map((z) => z.geom.coordinates))); }, [zonasSel]);

  const textoZona = (id) => {
    const f = porId.get(id);
    if (!f) return null;
    return `<b>${f.nombre}</b><br/>Población ${anio}: ${num(f.poblacion)}<br/>Área verde: <b>${ha(f.m2Verde)} ha</b> · <b>${num(f.porHab, 1)} m²/hab</b><br/>${f.cumple ? "Cumple" : "No cumple"} ${estandar} m²/hab · ${f.deficit > 0 ? "faltan" : "sobran"} ${ha(Math.abs(f.deficit))} ha<br/>Territorio verde: ${num(f.pctVerde, 1)} % · a ≤ 300 m: ${num(f.pctAcceso, 0)} %`;
  };
  const textoVerde = (p) => `<b>${p.nombre ?? CATEGORIAS[p.cat].label}</b><br/>${CATEGORIAS[p.cat].label}<br/>${num(p.m2)} m² (${ha(p.m2, 2)} ha)<br/>${base.zonaPorId.get(p.z)?.nombre ?? ""}`;

  const tabla = useMemo(() => {
    const { k, d } = orden;
    return [...filas].sort((a, b) => (typeof a[k] === "string" ? d * a[k].localeCompare(b[k], "es") : d * ((a[k] ?? -Infinity) - (b[k] ?? -Infinity))));
  }, [filas, orden]);

  const exportarCSV = () => {
    const cab = ["parroquia", "anio", "poblacion", "area_verde_m2", "superficie_m2", "m2_por_hab", "estandar_m2_hab", "requerido_m2", "deficit_m2", "cumple", "pct_territorio_verde", "pct_a_300m"];
    const lin = tabla.map((f) => [f.nombre, anio, f.poblacion.toFixed(0), f.m2Verde.toFixed(0), f.m2Zona.toFixed(0), f.porHab?.toFixed(2), estandar, f.requerido.toFixed(0), f.deficit.toFixed(0), f.cumple ? "si" : "no", f.pctVerde?.toFixed(2), f.pctAcceso?.toFixed(1)].join(";"));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + [cab.join(";"), ...lin].join("\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `area_verde_cuenca_${anio}_${estandar}m2.csv`;
    a.click();
  };

  if (error) return <div style={{ padding: 32 }}>No se pudieron cargar los datos: {error}</div>;
  if (!base || !total) return <div style={{ padding: 32 }}>Cargando áreas verdes…</div>;

  const alternarCat = (c) => setCats((s) => { const n = new Set(s); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const alternarTodas = () => setCats((s) => (s.size === TODAS.length ? new Set() : new Set(TODAS)));
  const ordenar = (k) => setOrden((o) => ({ k, d: o.k === k ? -o.d : -1 }));
  const abrir = (p) => setPanel((x) => (x === p ? null : p));
  const lugares = [{ id: "", nombre: "Área urbana de Cuenca", ...total }, ...[...filas].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))];
  const nombreSel = zonasSel.length === 0 ? "Área urbana de Cuenca" : zonasSel.length <= 3 ? zonasSel.map((z) => z.nombre).join(", ") : `${zonasSel.length} parroquias`;
  const columnas = [["nombre", "Parroquia"], ["poblacion", `Población ${anio}`], ["m2Verde", "Área verde ha"], ["porHab", "m²/hab"], ["deficit", "Déficit ha"], ["pctVerde", "% verde"], ["pctAcceso", "% a 300 m"]];

  return (
    <div className="app-shell app-shell--mapa sp03">
      <header className="site-header sp03-header">
        <span className="brand__identity"><span className="brand__name"><strong><b>CIT</b>MOV</strong></span></span>
        <p className="sp03-header__titulo">{TITULO}</p>
      </header>

      <div className="app-shell__body">
        <aside className="filter-panel sp03-filtros">
          <div className="filter-panel__header"><h2>FILTROS</h2></div>

          <div className="av-pestanas av-pestanas--bloque" role="tablist">
            <button type="button" role="tab" aria-selected={seccion === "mapa"} className={seccion === "mapa" ? "is-on" : ""} onClick={() => setSeccion("mapa")}>Mapa</button>
            <button type="button" role="tab" aria-selected={seccion === "verificar"} className={seccion === "verificar" ? "is-on" : ""} onClick={() => setSeccion("verificar")}>Planifica tus áreas verdes</button>
          </div>

          {seccion === "verificar" && (
            <p className="legend-heatmap__note">Escribe los datos o elige una parroquia para ver cuánta área verde hará falta en el año meta. El diagnóstico de cada parroquia está en «Mapa».</p>
          )}

          {seccion !== "verificar" && (<>
          <Campo id="f-zona" etiqueta="Parroquia urbana" ayuda="Marca una o varias parroquias: el mapa se acerca y los resultados suman las elegidas. También puedes pulsarlas en el mapa (pulsa otra vez para quitarla).">
            <CajaParroquias id="f-zona" zonas={base.zonas} sel={sel} onAlternar={alternarZona} onLimpiar={() => setSel([])} />
          </Campo>

          <Campo id="f-estandar" etiqueta="Estándar (m² por habitante)" ayuda="Superficie verde mínima por habitante con la que se compara. 9 m²/hab es la cifra que en América Latina se atribuye a la OMS (la usa el INEC en el Índice Verde Urbano); 10–15 m²/hab se cita como óptimo. Puedes escribir otro valor.">
            <CajaEstandar id="f-estandar" valor={estandar} onCambio={setEstandar} />
          </Campo>

          {seccion !== "verificar" && <Campo id="f-anio" etiqueta={`Año de la población: ${anio}`} ayuda={`2022: censo INEC. Después: proyección exponencial con la tasa del área urbana 2010–2022 (${num(tasa * 100, 2)} % anual). El área verde se mantiene como está hoy.`}>
            <input id="f-anio" className="pob-rango" type="range" min={ANIO_BASE} max={ANIO_MAX} value={anio} onChange={(e) => setAnio(+e.target.value)} />
          </Campo>}
          </>)}

        </aside>

        <main className="main-content">
          <div className={`map-layout${seccion === "verificar" ? " av-solo" : ""}`} data-mobile-panel={seccion === "verificar" ? undefined : panel ?? undefined}>
            <section className="card map-card">
              <MapView
                zonasGeo={base.zonasGeo} verdes={verdesVis} cobertura={crudo.cobertura} contexto={base.contexto}
                colorZona={colorZona} colorVerde={colorVerde} verRelleno={verRelleno} verVerdes={verVerdes} verCobertura={verCobertura}
                etiquetas={etiquetas} sel={sel} encuadre={encuadre}
                onElegirZona={alternarZona} textoZona={textoZona} textoVerde={textoVerde}
              />
            </section>

            <div className={`map-mobile-bar${panel ? " map-mobile-bar--open" : ""}`} role="group" aria-label="Paneles del mapa">
              <button type="button" className="map-mobile-bar__button" aria-pressed={panel === "leyenda"} onClick={() => abrir("leyenda")}>Leyenda</button>
              <button type="button" className="map-mobile-bar__button" aria-pressed={panel === "resultados"} onClick={() => abrir("resultados")}>Resultados</button>
              {panel && <button type="button" className="map-mobile-bar__close" aria-label="Cerrar panel" onClick={() => setPanel(null)}>×</button>}
            </div>

            <aside className="map-controls" aria-label="Capas, tipos de área verde y leyenda del mapa">
              <section className="card map-controls__layers av-tipos">
                <Campo id="f-capas" etiqueta="Capas" ayuda="Relleno de las parroquias con el indicador elegido: m²/hab (tomate = no cumple el estándar, verde = cumple); % del territorio verde; % a 300 m de un área verde pública de 0,5 ha o más (criterio de la OMS Europa); hectáreas de área verde. También: polígonos de área verde y el radio de 300 m.">
                  <div className="layer-control" id="f-capas">
                    <label><input type="checkbox" className="av-check" checked={verRelleno} onChange={(e) => setVerRelleno(e.target.checked)} />Relleno por indicador</label>
                    <select className={`av-subcapas${verRelleno ? "" : " av-apagado"}`} aria-label="Indicador del relleno" value={metrica} disabled={!verRelleno} onChange={(e) => setMetrica(e.target.value)}>
                      {Object.entries(INDICADOR_CORTO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                    <label><input type="checkbox" className="av-check" checked={verVerdes} onChange={(e) => setVerVerdes(e.target.checked)} />Áreas verdes</label>
                    <label><input type="checkbox" className="av-check" checked={verCobertura} onChange={(e) => setVerCobertura(e.target.checked)} />Radio de 300 m (≥ 0,5 ha)</label>
                  </div>
                </Campo>
              </section>
              <section className="card map-controls__layers av-tipos">
                <details className="av-tipos-despl">
                  <summary>
                    <span className="tooltip tooltip--top filter-panel__tooltip">
                      <span className="field__label">Tipos de área verde</span>
                      <span className="tooltip__content" role="tooltip">Qué cuenta como área verde en el mapa y en todos los cálculos. Las canchas están desmarcadas porque muchas son de cemento o césped sintético. Si dos polígonos se solapan (un juego infantil dentro de un parque) la superficie se cuenta una sola vez. Los colores son los del mapa.</span>
                    </span>
                    <small>{cats.size} de {TODAS.length}</small>
                  </summary>
                  <div className="layer-control" id="f-cats">
                    <label className="av-todas">
                      <input type="checkbox" className="av-check" checked={cats.size === TODAS.length}
                        ref={(el) => { if (el) el.indeterminate = cats.size > 0 && cats.size < TODAS.length; }} onChange={alternarTodas} />
                      Todos
                    </label>
                    {TODAS.map((c) => (
                      <label key={c} title={CATEGORIAS[c].ayuda}>
                        <input type="checkbox" className="av-check" checked={cats.has(c)} onChange={() => alternarCat(c)} />
                        <span className="legend-swatch" style={{ background: `rgb(${CATEGORIAS[c].color})`, opacity: 1 }} aria-hidden="true" />
                        {CATEGORIAS[c].label}
                      </label>
                    ))}
                  </div>
                </details>
              </section>
              <section className="card map-controls__legend">
                <h2>Leyenda</h2>
                <div>
                  {verRelleno && (<>
                    <h3 className="layer-group-title">{METRICAS[metrica].label}{metrica === "porHab" || metrica === "deficit" ? ` · estándar ${num(estandar, 1)} m²/hab` : ""} · {anio}</h3>
                    <ul className="legend-list">
                      {clases.map((c) => <li key={c.etiqueta}><span className="legend-swatch" aria-hidden="true" style={{ backgroundColor: `rgb(${c.color})` }} />{c.etiqueta}</li>)}
                    </ul>
                  </>)}
                  {verCobertura && <ul className="legend-list">
                    <li><span className="legend-swatch av-radio" aria-hidden="true" />Dentro de 300 m de un área verde ≥ 0,5 ha</li>
                  </ul>}
                </div>
              </section>
            </aside>

            <section className="card map-results">
              <h2>{seccion === "mapa" ? "Resultados" : "Planifica tus áreas verdes"}</h2>
              {seccion === "mapa"
                ? <Resultados {...{ actual, nombreSel, anio, estandar, porCat, cats, filas, sel, alternarZona, tabla, columnas, orden, ordenar, exportarCSV }} />
                : <ResultadosPlanifica p={plan} tasa={tasa} lugares={lugares} anio={anio} />}
              <p className="map-attribution">
                Áreas verdes: © colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> (descarga {base.resumen.fuenteOSM?.slice(0, 10)}), recortadas con los límites de las parroquias urbanas · Población: INEC, Censo 2022, por parroquia urbana · Superficies geodésicas calculadas de los polígonos.
              </p>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

function Resultados({ actual, nombreSel, anio, estandar, porCat, cats, filas, sel, alternarZona, tabla, columnas, orden, ordenar, exportarCSV }) {
  const grupo = sel.length > 1 ? filas.filter((f) => sel.includes(f.id)) : filas;
  const cumplen = grupo.filter((f) => f.cumple).length;
  return (<>
    <div className="av-resumen" aria-live="polite">
      <div className={`av-veredicto ${actual.cumple ? "av-veredicto--ok" : "av-veredicto--mal"}`}>
        <strong>{actual.cumple ? "CUMPLE" : "NO CUMPLE"}</strong>
        <span><b>{nombreSel}</b> · {anio}: <b>{num(actual.porHab, 1)} m²/hab</b> frente al estándar de {num(estandar, 1)} m²/hab</span>
      </div>
      <div className="av-regla">
        <div className="av-medidor">
          <span className="av-medidor__barra" style={{ width: `${Math.min(100, (actual.porHab / (estandar * 2)) * 100)}%`, background: actual.cumple ? "rgb(120 190 100)" : "rgb(250 128 100)" }} />
          <span className="av-medidor__meta" style={{ left: "50%" }} />
        </div>
        <div className="av-regla__marcas"><span>0</span><span>estándar {num(estandar, 1)}</span><span>{num(estandar * 2, 0)} m²/hab</span></div>
      </div>
      <div className="av-kpis">
        <div><span>Área verde</span><strong>{ha(actual.m2Verde)} ha</strong><small>para {num(actual.poblacion)} habitantes</small></div>
        <div><span>{actual.deficit > 0 ? "Faltan para el estándar" : "Sobran sobre el estándar"}</span><strong className={actual.deficit > 0 ? "av-mal" : "av-ok"}>{ha(Math.abs(actual.deficit))} ha</strong><small>mínimo: {ha(actual.requerido)} ha</small></div>
        <div><span>Territorio verde</span><strong>{num(actual.pctVerde, 1)} %</strong><span className="av-mini"><span style={{ width: `${Math.min(100, actual.pctVerde ?? 0)}%` }} /></span></div>
        <div><span>A ≤ 300 m de un área verde ≥ 0,5 ha</span><strong>{num(actual.pctAcceso, 0)} %</strong><span className="av-mini"><span style={{ width: `${Math.min(100, actual.pctAcceso ?? 0)}%` }} /></span></div>
        {sel.length !== 1 && <div><span>Parroquias que cumplen</span><strong>{cumplen} de {grupo.length}</strong><span className="av-puntos">{[...grupo].sort((a, b) => b.porHab - a.porHab).map((f) => <i key={f.id} title={`${f.nombre}: ${num(f.porHab, 1)} m²/hab`} className={f.cumple ? "av-ok-bg" : "av-mal-bg"} />)}</span></div>}
      </div>
    </div>

    <details className="av-despl">
      <summary>Gráficos: composición y m²/hab por parroquia</summary>
    <div className="pob-ficha">
      <div className="av-graficos">
        <div className="av-barras">
          <h4>Composición del área verde ({nombreSel})</h4>
          <ul>
            {Object.entries(CATEGORIAS).map(([c, v]) => {
              const max = Math.max(1, ...Object.values(porCat));
              return (
                <li key={c} className={cats.has(c) ? "" : "av-apagado"}>
                  <span className="av-barras__label">{v.label}</span>
                  <span className="av-barras__pista"><span className="av-barras__barra" style={{ width: `${(porCat[c] / max) * 100}%`, background: `rgb(${v.color})` }} /></span>
                  <span className="av-barras__valor">{ha(porCat[c])} ha{!cats.has(c) && <small> no cuenta</small>}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <BarrasEstandar filas={filas} estandar={estandar} sel={sel} onClick={alternarZona} />
      </div>
    </div>
    </details>

    <details className="av-despl">
      <summary>Tabla por parroquia y CSV</summary>
    <div className="pob-tabla">
      <div className="pob-tabla__barra">
        <strong>Detalle por parroquia urbana · {anio} · estándar {num(estandar, 1)} m²/hab</strong>
        <button type="button" onClick={exportarCSV}>Descargar CSV</button>
      </div>
      <div className="pob-tabla__scroll">
        <table>
          <thead>
            <tr>{columnas.map(([k, t]) => (
              <th key={k} scope="col" onClick={() => ordenar(k)} aria-sort={orden.k === k ? (orden.d > 0 ? "ascending" : "descending") : "none"}>{t}{orden.k === k ? (orden.d > 0 ? " ▲" : " ▼") : ""}</th>
            ))}</tr>
          </thead>
          <tbody>
            {tabla.map((f) => (
              <tr key={f.id} className={sel.includes(f.id) ? "is-sel" : ""} onClick={() => alternarZona(f.id)}>
                <td>{f.nombre}</td>
                <td className="n">{num(f.poblacion)}</td>
                <td className="n">{ha(f.m2Verde)}</td>
                <td className={`n ${f.cumple ? "av-ok" : "av-mal"}`}><strong>{num(f.porHab, 1)}</strong></td>
                <td className="n">{f.deficit > 0 ? ha(f.deficit) : `−${ha(-f.deficit)}`}</td>
                <td className="n">{num(f.pctVerde, 1)}</td>
                <td className="n">{num(f.pctAcceso, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </details>
  </>);
}

/** m²/hab por parroquia con la línea del estándar. */
function BarrasEstandar({ filas, estandar, sel, onClick }) {
  const orden = [...filas].sort((a, b) => b.porHab - a.porHab);
  const max = Math.max(estandar * 1.2, ...orden.map((f) => f.porHab));
  return (
    <div className="av-barras">
      <h4>m² de área verde por habitante · línea = estándar {num(estandar, 1)}</h4>
      <ul className="av-estandar">
        {orden.map((f) => (
          <li key={f.id} className={`is-clic${sel.includes(f.id) ? " is-sel" : ""}`} onClick={() => onClick(f.id)}>
            <span className="av-barras__label">{f.nombre}</span>
            <span className="av-barras__pista">
              <span className="av-barras__barra" style={{ width: `${(f.porHab / max) * 100}%`, background: f.cumple ? "rgb(120 190 100)" : "rgb(250 128 100)" }} />
              <span className="av-barras__meta" style={{ left: `${(estandar / max) * 100}%` }} />
            </span>
            <span className="av-barras__valor">{num(f.porHab, 1)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
