// «Planifica tus áreas verdes»: un solo ingreso de datos (izquierda) y el resultado (derecha):
// cómo está en el año base y cuánto hará falta en el año meta. El diagnóstico por parroquia está en el Mapa.
import { useEffect, useState } from "react";
import { ANIO_BASE, ANIO_MAX, ha, num } from "./lib/verde.js";
import { Campo, CajaEstandar } from "./Campos.jsx";
import { ResultadoFuturo, proyeccionDe } from "./Planificacion.jsx";

const TOTAL = "__total";
const MIOS = "__mios";
const n0 = (x) => (x === "" || x == null ? NaN : +String(x).replace(",", "."));

export function usePlanifica(estandarInicial) {
  const [lugar, setLugar] = useState(""); // parroquia elegida ("" = datos escritos por el usuario)
  const [nombre, setNombre] = useState("");
  const [pob, setPob] = useState("");
  const [area, setArea] = useState(""); // ha
  const [terr, setTerr] = useState(""); // superficie total, ha (opcional)
  const [ind, setInd] = useState(estandarInicial);
  const [anioBase, setAnioBase] = useState(ANIO_BASE);
  const [crec, setCrec] = useState("");
  const [meta, setMeta] = useState(2035);
  const [casos, setCasos] = useState([]);
  return { lugar, setLugar, nombre, setNombre, pob, setPob, area, setArea, terr, setTerr, ind, setInd, anioBase, setAnioBase, crec, setCrec, meta, setMeta, casos, setCasos };
}

/** Situación en el año base (todo en ha salvo m²/hab). */
function hoyDe(p) {
  const pob = n0(p.pob), verde = n0(p.area) * 10000, est = n0(p.ind), terr = n0(p.terr) * 10000;
  if (!(pob > 0) || p.area === "" || !(verde >= 0) || !(est > 0)) return null;
  return {
    nombre: p.nombre.trim() || "Mi caso",
    poblacion: pob, m2Verde: verde, estandar: est,
    porHab: verde / pob,
    requerido: pob * est,
    diferencia: verde - pob * est, // > 0 sobra, < 0 falta
    cumple: verde / pob >= est,
    terr: terr > 0 ? terr : null,
    pctVerde: terr > 0 ? (verde / terr) * 100 : null,
  };
}

function Entradas({ p, lugares, anio, tasa }) {
  const crecCuenca = +(tasa * 100).toFixed(3);
  // población de la parroquia en el año a: censo 2022 y proyección con la tasa del área urbana
  const pobEn = (l, a) => Math.round(l.poblacion * Math.exp(tasa * (a - anio)));
  const lugarDe = (id) => lugares.find((x) => (x.id || TOTAL) === id);
  useEffect(() => { if (p.crec === "") p.setCrec(String(crecCuenca)); }, [crecCuenca]); // eslint-disable-line react-hooks/exhaustive-deps
  const cambiarAnio = (v) => {
    p.setAnioBase(v);
    const l = lugarDe(p.lugar);
    if (l && +v >= 1950 && +v <= 2100) p.setPob(String(pobEn(l, +v)));
  };
  const elegir = (id) => {
    p.setLugar(id);
    const l = lugarDe(id);
    if (!l) { // «escribir mis datos»: se vacía todo para empezar de cero
      p.setNombre(""); p.setPob(""); p.setArea(""); p.setTerr(""); p.setAnioBase(ANIO_BASE); p.setCrec(String(crecCuenca));
      return;
    }
    const a = +p.anioBase >= ANIO_BASE && +p.anioBase <= ANIO_MAX ? +p.anioBase : ANIO_BASE;
    p.setNombre(l.nombre);
    p.setPob(String(pobEn(l, a)));
    p.setArea(String(+(l.m2Verde / 10000).toFixed(2)));
    p.setTerr(String(+(l.m2Zona / 10000).toFixed(1)));
    p.setAnioBase(a);
    p.setCrec(String(crecCuenca));
  };
  return (<>
    <Campo id="pl-lugar" etiqueta="Parroquia urbana (opcional)" ayuda="Si eliges una parroquia de Cuenca se llenan sus datos (población del censo o proyectada y área verde de OpenStreetMap) y puedes cambiarlos. Si no, deja «Escribir mis datos» y llena los campos.">
      {/* con datos propios escritos se muestra «Mis datos», así volver a «Escribir mis datos» es un cambio y limpia los campos */}
      <select id="pl-lugar" value={p.lugar || (p.nombre || p.pob || p.area || p.terr ? MIOS : "")} onChange={(e) => elegir(e.target.value)}>
        <option value="">— Escribir mis datos —</option>
        <option value={MIOS} hidden disabled>Mis datos</option>
        {lugares.map((l) => <option key={l.id || TOTAL} value={l.id || TOTAL}>{l.nombre}</option>)}
      </select>
    </Campo>

      <Campo id="pl-nombre" etiqueta="Nombre" ayuda="Opcional: sirve para identificar el caso en la tabla.">
        <input id="pl-nombre" type="text" value={p.nombre} placeholder="Ej.: Urbanización Los Pinos" onChange={(e) => p.setNombre(e.target.value)} />
      </Campo>
      <div className="av-fila">
        {p.lugar ? (
          <Campo id="pl-base" etiqueta="Año base" ayuda={`2022: censo INEC. Otros años: proyección con el crecimiento del área urbana de Cuenca (${num(crecCuenca, 2)} % anual). Al cambiar el año se recalcula la población.`}>
            <select id="pl-base" value={p.anioBase} onChange={(e) => cambiarAnio(e.target.value)}>
              {Array.from({ length: ANIO_MAX - ANIO_BASE + 1 }, (_, i) => ANIO_BASE + i).map((a) => <option key={a} value={a}>{a}{a === ANIO_BASE ? " · censo" : ""}</option>)}
            </select>
          </Campo>
        ) : (
          <Campo id="pl-base" etiqueta="Año base" ayuda="Año al que corresponden la población y el área verde.">
            <input id="pl-base" type="number" min="1950" max="2100" step="1" value={p.anioBase} onChange={(e) => p.setAnioBase(e.target.value)} />
          </Campo>
        )}
        <Campo id="pl-meta" etiqueta="Año meta" ayuda="Año para el que quieres planificar.">
          <input id="pl-meta" type="number" min="1950" max="2100" step="1" value={p.meta} onChange={(e) => p.setMeta(e.target.value)} />
        </Campo>
      </div>
      <Campo id="pl-pob" etiqueta="Población en el año base (hab)" ayuda="Número de personas que viven en el lugar.">
        <input id="pl-pob" type="number" min="1" step="1" value={p.pob} placeholder="Ej.: 5000" onChange={(e) => p.setPob(e.target.value)} />
      </Campo>
      <Campo id="pl-crec" etiqueta="Crecimiento anual (%)" ayuda={`Ritmo al que crece la población cada año. El área urbana de Cuenca creció ${num(crecCuenca, 2)} % anual entre 2010 y 2022. Usa 0 si no crece o un valor negativo si decrece.`}>
        <input id="pl-crec" type="number" step="0.05" value={p.crec} placeholder={String(crecCuenca)} onChange={(e) => p.setCrec(e.target.value)} />
      </Campo>
      <Campo id="pl-terr" etiqueta="Superficie total (ha, opcional)" ayuda="Superficie de todo el lugar (barrio, parroquia, urbanización), para saber qué porcentaje es área verde. 1 ha = 10 000 m².">
        <input id="pl-terr" type="number" min="0" step="any" value={p.terr} placeholder="Ej.: 120" onChange={(e) => p.setTerr(e.target.value)} />
      </Campo>
      <Campo id="pl-area" etiqueta="Área verde actual (ha)" ayuda="Superficie de parques, plazas verdes, jardines y demás áreas verdes públicas, en hectáreas (1 ha = 10 000 m²).">
        <input id="pl-area" type="number" min="0" step="any" value={p.area} placeholder="Ej.: 3,5" onChange={(e) => p.setArea(e.target.value)} />
      </Campo>
      <Campo id="pl-ind" etiqueta="Estándar (m² por habitante)" ayuda="Área verde mínima por habitante. 9 m²/hab es la cifra atribuida a la OMS; puedes elegir otra o escribirla.">
        <CajaEstandar id="pl-ind" valor={n0(p.ind) || 9} onCambio={p.setInd} />
      </Campo>
  </>);
}

export function ResultadosPlanifica({ p, tasa, lugares, anio }) {
  const r = hoyDe(p);
  const base = Math.round(n0(p.anioBase)), meta = Math.round(n0(p.meta)), k = (n0(p.crec) || 0) / 100;
  let salida;
  if (!r) salida = <p className="av-veredicto av-veredicto--vacio">Elige una parroquia o escribe la población y el área verde.</p>;
  else if (!(base > 0 && meta > base)) salida = <p className="av-veredicto av-veredicto--vacio">El año meta debe ser posterior al año base.</p>;
  else salida = <Resultado r={r} k={k} base={base} meta={meta} p={p} />;
  return (<div className="av-plan">
    <section className="av-bloque">
      <div className="av-diag">
        <div className="av-entradas"><Entradas p={p} lugares={lugares} anio={anio} tasa={tasa} /></div>
        <div className="av-salidas">{salida}</div>
      </div>
    </section>
  </div>);
}

function Resultado({ r, k, base, meta, p }) {
  const pr = proyeccionDe(r, k, base, meta);
  const guardar = () => p.setCasos((c) => [...c, { id: Date.now(), r, k, base, meta, pr }]);
  return (<>
    <h4 className="av-subtitulo">Hoy · {base}</h4>
    <div className="av-hoy">
      <span className={`av-sello ${r.cumple ? "av-sello--ok" : "av-sello--mal"}`}>{r.cumple ? "Cumple" : "No cumple"}</span>
      <span><b>{num(r.porHab, 2)}</b> m²/hab</span>
      <span>mínimo <b>{ha(r.requerido, 2)} ha</b></span>
      <span className={r.diferencia >= 0 ? "av-ok" : "av-mal"}>{r.diferencia >= 0 ? "sobran" : "faltan"} <b>{ha(Math.abs(r.diferencia), 2)} ha</b></span>
      {r.pctVerde != null && <span><b>{num(r.pctVerde, 1)} %</b> del territorio es verde</span>}
    </div>

    <h4 className="av-subtitulo">En {meta}</h4>
    <ResultadoFuturo r={r} k={k} base={base} meta={meta} />

    <div className="av-acciones">
      <button type="button" onClick={guardar}>Guardar caso</button>
      {p.casos.length > 0 && <button type="button" className="av-limpiar" onClick={() => exportar(p.casos)}>Descargar CSV</button>}
    </div>
    {p.casos.length > 0 && <TablaCasos p={p} />}

    <details className="av-despl av-teoria">
      <summary>Cómo se calcula</summary>
      <ul>
        <li><b>Área verde por habitante</b> = área verde ÷ población (m²/hab; 1 ha = 10 000 m²). <b>Cumple</b> si es mayor o igual que el estándar.</li>
        <li><b>% del territorio verde</b> = área verde ÷ superficie total × 100.</li>
        <li><b>Mínimo</b> = población × estándar. <b>Sobra / falta</b> = área verde − mínimo.</li>
        <li><b>Población futura</b> = P<sub>base</sub> · e<sup>r·t</sup>, con r = crecimiento anual y t = años desde el año base.</li>
      </ul>
    </details>
  </>);
}

function TablaCasos({ p }) {
  return (
    <div className="pob-tabla">
      <div className="pob-tabla__scroll">
        <table>
          <thead><tr><th>Caso</th><th>Año base</th><th>m²/hab hoy</th><th>Año meta</th><th>Población meta</th><th>m²/hab meta</th><th>Falta crear ha</th><th /></tr></thead>
          <tbody>
            {p.casos.map((c) => (
              <tr key={c.id}>
                <td>{c.r.nombre}</td>
                <td className="n">{c.base}</td>
                <td className={`n ${c.r.cumple ? "av-ok" : "av-mal"}`}><strong>{num(c.r.porHab, 2)}</strong></td>
                <td className="n">{c.meta}</td>
                <td className="n">{num(c.pr.pobMeta)}</td>
                <td className={`n ${c.pr.cumple ? "av-ok" : "av-mal"}`}><strong>{num(c.pr.porHabMeta, 2)}</strong></td>
                <td className="n">{ha(Math.max(0, -c.pr.dif), 2)}</td>
                <td><button type="button" className="av-quitar" aria-label={`Quitar ${c.r.nombre}`} onClick={() => p.setCasos((x) => x.filter((y) => y.id !== c.id))}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function exportar(casos) {
  const cab = ["caso", "anio_base", "poblacion_base", "superficie_ha", "area_verde_ha", "pct_verde", "estandar_m2_hab", "crecimiento_pct", "m2_hab_base", "cumple_base", "anio_meta", "poblacion_meta", "minimo_meta_ha", "m2_hab_meta", "falta_crear_ha"];
  const lin = casos.map(({ r, k, base, meta, pr }) => {
    const falta = Math.max(0, -pr.dif);
    return [r.nombre, base, r.poblacion, r.terr ? (r.terr / 10000).toFixed(2) : "", (r.m2Verde / 10000).toFixed(2), r.pctVerde?.toFixed(2) ?? "", r.estandar, (k * 100).toFixed(3), r.porHab.toFixed(2), r.cumple ? "si" : "no", meta, pr.pobMeta.toFixed(0), (pr.reqMeta / 10000).toFixed(2), pr.porHabMeta.toFixed(2), (falta / 10000).toFixed(2)].join(";");
  });
  const el = document.createElement("a");
  el.href = URL.createObjectURL(new Blob(["﻿" + [cab.join(";"), ...lin].join("\n")], { type: "text/csv;charset=utf-8" }));
  el.download = "planificacion_area_verde.csv";
  el.click();
}
