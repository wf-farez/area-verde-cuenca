// Planificar a futuro: población y área verde mínima en el año meta.
import { ha, num } from "./lib/verde.js";

/** r: datos de hoy ({ poblacion, m2Verde, estandar, requerido }); k: crecimiento anual (0,0071 = 0,71 %). */
export function proyeccionDe(r, k, base, meta) {
  const pobMeta = r.poblacion * Math.exp(k * (meta - base));
  const reqMeta = pobMeta * r.estandar;
  const dif = r.m2Verde - reqMeta; // > 0 sobra, < 0 falta
  return { pobMeta, reqMeta, dif, porHabMeta: r.m2Verde / pobMeta, cumple: dif >= 0 };
}

export function ResultadoFuturo({ r, k, base, meta }) {
  const pr = proyeccionDe(r, k, base, meta);
  return (<>
    <div className={`av-veredicto ${pr.cumple ? "av-veredicto--ok" : "av-veredicto--mal"}`} aria-live="polite">
      <strong>{pr.cumple ? "CUMPLE" : "NO CUMPLE"} EN {meta}</strong>
      <span><b>{r.nombre}</b> · {num(pr.porHabMeta, 2)} m²/hab frente a {num(r.estandar, 1)} m²/hab</span>
    </div>

    <div className="av-kpis">
      <div><span>Población en {meta}</span><strong>{num(pr.pobMeta)} hab</strong></div>
      <div><span>Mínimo en {meta}</span><strong>{ha(pr.reqMeta, 2)} ha</strong></div>
      <div><span>{pr.cumple ? `Sobra en ${meta}` : `Falta crear hasta ${meta}`}</span><strong className={pr.cumple ? "av-ok" : "av-mal"}>{ha(Math.abs(pr.dif), 2)} ha</strong></div>
    </div>

    <GraficoProyeccion r={r} k={k} base={base} meta={meta} />
  </>);
}

function GraficoProyeccion({ r, k, base, meta }) {
  const W = 640, H = 230, P = { l: 78, r: 16, t: 18, b: 42 };
  const anios = Array.from({ length: meta - base + 1 }, (_, i) => base + i);
  const req = anios.map((a) => (r.poblacion * Math.exp(k * (a - base)) * r.estandar) / 10000);
  const vh = r.m2Verde / 10000;
  const max = Math.max(vh, ...req) * 1.15 || 1;
  const x = (a) => P.l + ((a - base) / Math.max(1, meta - base)) * (W - P.l - P.r);
  const y = (h) => H - P.b - (h / max) * (H - P.t - P.b);
  const linea = anios.map((a, i) => `${i ? "L" : "M"}${x(a).toFixed(1)},${y(req[i]).toFixed(1)}`).join(" ");
  const marcas = [...new Set([base, Math.round((base + meta) / 2), meta])];
  const yReqFin = y(req[req.length - 1]), yEx = y(vh);
  const reqArriba = yReqFin <= yEx;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="av-graf" role="img" aria-label="Área verde mínima requerida frente a la existente, por año">
      {[0, 0.5, 1].map((t) => { const v = (max / 1.15) * t; return (
        <g key={t}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="av-graf__rej" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end">{num(v, v < 10 ? 1 : 0)} ha</text></g>
      ); })}
      {marcas.map((a) => <text key={a} x={x(a)} y={H - P.b + 16} textAnchor="middle">{a}</text>)}
      <text x={(P.l + W - P.r) / 2} y={H - 4} textAnchor="middle" className="av-graf__eje">Año</text>
      <text transform={`translate(14 ${(P.t + H - P.b) / 2}) rotate(-90)`} textAnchor="middle" className="av-graf__eje">Área verde (ha)</text>
      <line x1={P.l} x2={W - P.r} y1={yEx} y2={yEx} className="av-graf__exist" />
      <path d={linea} className="av-graf__req" />
      <text x={W - P.r} y={reqArriba ? yEx + 14 : yEx - 6} textAnchor="end" className="av-graf__t-exist">área verde actual</text>
      <text x={W - P.r} y={reqArriba ? yReqFin - 6 : yReqFin + 14} textAnchor="end" className="av-graf__t-req">área verde necesaria (población × estándar)</text>
    </svg>
  );
}
