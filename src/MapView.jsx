import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { GeoJsonLayer, TextLayer } from "@deck.gl/layers";

const VISTA = { center: [-78.99, -2.885], zoom: 12.6 };
const OSM = "© OpenStreetMap contributors";
const ESTILO = {
  version: 8,
  sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: OSM, maxzoom: 19 } },
  layers: [{ id: "osm", type: "raster", source: "osm", minzoom: 0 }],
};
const AMARILLO = [255, 214, 0];
const NAVY = [0, 40, 86];
const ANCHO_TIP = 480;
const ESTILO_TIP = { background: "#fff", color: "#111", fontSize: "20px", lineHeight: "1.45", padding: "18px 24px", textTransform: "uppercase", width: `${ANCHO_TIP}px`, boxSizing: "border-box", border: "1px solid #d5dbe3", borderLeft: "8px solid #23501b", borderRadius: "0", boxShadow: "0 10px 30px rgb(0 0 0 / 18%)" };

export function bboxDe(coords) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const rec = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < x0) x0 = c[0];
      if (c[0] > x1) x1 = c[0];
      if (c[1] < y0) y0 = c[1];
      if (c[1] > y1) y1 = c[1];
    } else c.forEach(rec);
  };
  rec(coords);
  return x0 > x1 ? null : [[x0, y0], [x1, y1]];
}

const NICE = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20];
function calcularEscala(map) {
  const mpp = (78271.517 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** map.getZoom();
  const km = [...NICE].reverse().find((d) => (d * 1000) / mpp <= 110) ?? NICE[0];
  return { km, ancho: (km * 1000) / mpp };
}

/**
 * zonasGeo: parroquias urbanas (props.id); verdes: polígonos de área verde (props.cat, z, m2, nombre)
 * cobertura: área a ≤ 300 m de un área verde ≥ 0,5 ha; contexto: { areaUrbana, canton }
 */
export default function MapView({
  zonasGeo, verdes, cobertura, contexto, colorZona, colorVerde, verRelleno, verVerdes, verCobertura,
  etiquetas, sel, encuadre, onElegirZona, textoZona, textoVerde,
}) {
  const cont = useRef(null);
  const mapa = useRef(null);
  const overlay = useRef(null);
  const cb = useRef({});
  cb.current = { onElegirZona, textoZona, textoVerde };
  const [zoom, setZoom] = useState(VISTA.zoom);
  const [rumbo, setRumbo] = useState(0);
  const [escala, setEscala] = useState({ km: 1, ancho: 60 });

  useEffect(() => {
    const map = new maplibregl.Map({ container: cont.current, style: ESTILO, ...VISTA, attributionControl: false });
    const ov = new MapboxOverlay({
      interleaved: false,
      layers: [],
      getTooltip: ({ object, layer, x, y }) => {
        if (!object) return null;
        const html = layer.id === "verdes" ? cb.current.textoVerde(object.properties) : cb.current.textoZona(object.properties.id);
        if (!html) return null;
        // se abre hacia donde haya espacio para que no la corte el borde del mapa
        const w = cont.current?.clientWidth ?? 9999, h = cont.current?.clientHeight ?? 9999;
        const ancho = Math.min(ANCHO_TIP, w - 12), alto = 260;
        const derecha = x + 14 + ancho <= w - 6;
        let L = derecha ? x + 14 : x - 14 - ancho;
        L = Math.max(6, Math.min(L, w - ancho - 6));
        let T = y + 14 + alto <= h - 6 ? y + 14 : y - 14 - alto;
        T = Math.max(6, T);
        return { html, style: { ...ESTILO_TIP, width: `${ancho}px`, marginLeft: `${L - x}px`, marginTop: `${T - y}px` } };
      },
    });
    map.addControl(ov);
    const sync = () => { setZoom(map.getZoom()); setRumbo(map.getBearing()); setEscala(calcularEscala(map)); };
    map.on("move", sync);
    map.on("load", sync);
    mapa.current = map;
    overlay.current = ov;
    return () => map.remove();
  }, []);

  useEffect(() => {
    if (encuadre && mapa.current) mapa.current.fitBounds(encuadre, { padding: 60, maxZoom: 15.5, duration: 700 });
  }, [encuadre]);

  const zonaElegida = useMemo(() => zonasGeo.features.filter((f) => sel.includes(f.properties.id)), [zonasGeo, sel]);

  useEffect(() => {
    if (!overlay.current) return;
    const px = 1.4222222222222223 * 2 ** zoom;
    overlay.current.setProps({
      layers: [
        new GeoJsonLayer({
          id: "zonas",
          data: zonasGeo,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 80],
          filled: true,
          stroked: true,
          lineWidthUnits: "pixels",
          getLineWidth: 1.2,
          getLineColor: [...NAVY, 200],
          getFillColor: (f) => colorZona(f.properties.id),
          updateTriggers: { getFillColor: [colorZona] },
          onClick: ({ object }) => object && cb.current.onElegirZona(object.properties.id),
        }),
        verCobertura && new GeoJsonLayer({
          id: "cobertura",
          data: cobertura,
          filled: true,
          stroked: true,
          getFillColor: [16, 84, 44, 70], // lo que está dentro del radio de 300 m
          lineWidthUnits: "pixels",
          getLineWidth: 1.5,
          getLineColor: [16, 84, 44, 255],
          getDashArray: [4, 3],
        }),
        verVerdes && new GeoJsonLayer({
          id: "verdes",
          data: verdes,
          pickable: true,
          autoHighlight: true,
          highlightColor: [...AMARILLO, 200],
          filled: true,
          stroked: zoom >= 14,
          lineWidthUnits: "pixels",
          getLineWidth: 0.6,
          getLineColor: [255, 255, 255, 200],
          getFillColor: colorVerde,
          updateTriggers: { getFillColor: [colorVerde] },
        }),
        new GeoJsonLayer({
          id: "area-urbana",
          data: contexto.areaUrbana,
          stroked: true,
          filled: false,
          lineWidthUnits: "pixels",
          getLineWidth: 2.2,
          getLineColor: [...NAVY, 255],
        }),
        new GeoJsonLayer({
          id: "canton",
          data: contexto.canton,
          stroked: true,
          filled: false,
          lineWidthUnits: "pixels",
          getLineWidth: 2,
          getLineColor: [...NAVY, 160],
        }),
        new GeoJsonLayer({
          id: "zona-elegida",
          data: zonaElegida,
          stroked: true,
          filled: false,
          lineWidthUnits: "pixels",
          getLineWidth: 3.5,
          getLineColor: [...AMARILLO, 255],
        }),
        new TextLayer({
          id: "nombres",
          data: etiquetas.filter((e) => e.ancho * px >= 40),
          sizeUnits: "pixels",
          getPosition: (d) => d.position,
          getText: (d) => d.nombre,
          getSize: 11,
          getColor: (d) => (d.activa ? [17, 17, 17, 255] : [90, 90, 90, 200]),
          getTextAnchor: "middle",
          getAlignmentBaseline: "bottom",
          getPixelOffset: (d) => [0, verRelleno && d.activa ? -8 : 6],
          updateTriggers: { getColor: [etiquetas], getPixelOffset: [etiquetas, verRelleno] },
          maxWidth: 9,
          wordBreak: "break-word",
          fontFamily: "Arial, sans-serif",
          fontWeight: 700,
          characterSet: "auto",
          fontSettings: { sdf: true, fontSize: 64, buffer: 6 },
          outlineWidth: 3,
          outlineColor: [255, 255, 255, 235],
        }),
        verRelleno && new TextLayer({
          id: "cifras",
          data: etiquetas.filter((e) => e.activa && e.ancho * px >= 45),
          sizeUnits: "pixels",
          getPosition: (d) => d.position,
          getText: (d) => d.text,
          getSize: 12,
          getColor: (d) => [...d.color, 255],
          getTextAnchor: "middle",
          getAlignmentBaseline: "top",
          getPixelOffset: [0, -4],
          fontFamily: "Arial, sans-serif",
          fontWeight: 700,
          characterSet: "auto",
          outlineWidth: 0,
        }),
      ].filter(Boolean),
    });
  }, [zonasGeo, verdes, cobertura, contexto, colorZona, colorVerde, verRelleno, verVerdes, verCobertura, etiquetas, zonaElegida, zoom]);

  const inicio = () => mapa.current?.easeTo({ ...VISTA, bearing: 0, pitch: 0 });
  const paso = escala.ancho / 4;
  const sub = escala.km < 1;
  const rotulos = [0, escala.km / 2, escala.km].map((v) => (sub ? Math.round(v * 1000) : v));

  return (
    <div className="map-canvas">
      <div ref={cont} style={{ position: "absolute", inset: 0 }} />

      <div className="map-navigation" role="group" aria-label="Controles de navegación del mapa">
        <button type="button" className="map-navigation__button map-navigation__button--zoom-in" aria-label="Acercar mapa" title="Acercar" onClick={() => mapa.current?.zoomIn()} />
        <button type="button" className="map-navigation__button map-navigation__button--zoom-out" aria-label="Alejar mapa" title="Alejar" onClick={() => mapa.current?.zoomOut()} />
        <button type="button" className="map-navigation__button map-navigation__button--home" aria-label="Volver a la vista inicial de Cuenca" title="Vista inicial" onClick={inicio}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7M6 9.5V20h12V9.5" /></svg>
        </button>
      </div>

      <div className="map-north" role="img" aria-label="Norte">
        <svg viewBox="0 0 24 34" aria-hidden="true">
          <g transform={`rotate(${-rumbo} 12 17)`}>
            <text x="12" y="10" textAnchor="middle">N</text>
            <path className="map-north__left" d="M12 13 L5 32 L12 27 Z" />
            <path className="map-north__right" d="M12 13 L19 32 L12 27 Z" />
          </g>
        </svg>
      </div>

      <div className="map-scale" role="img" aria-label={`Escala gráfica: ${sub ? escala.km * 1000 : escala.km} ${sub ? "m" : "km"}`}>
        <svg width={escala.ancho + 36} height="21" viewBox={`0 0 ${escala.ancho + 36} 21`} aria-hidden="true">
          <g transform="translate(8 0)">
            {rotulos.map((r, i) => (
              <text key={i} x={(escala.ancho / 2) * i} y="10" textAnchor="middle">{r}</text>
            ))}
            {[0, 1, 2, 3].map((i) => (
              <rect key={i} className={i % 2 === 0 ? "map-scale__fill" : "map-scale__blank"} x={paso * i} y="15.5" width={paso} height="5" />
            ))}
            <rect className="map-scale__frame" x="0" y="15.5" width={escala.ancho} height="5" />
            <text x={escala.ancho + 5} y="18" dominantBaseline="middle">{sub ? "m" : "km"}</text>
          </g>
        </svg>
      </div>
    </div>
  );
}
