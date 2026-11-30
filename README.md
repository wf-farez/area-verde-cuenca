# Área verde urbana de Cuenca

Mapa de áreas verdes por parroquia urbana, m² por habitante frente al estándar (OMS) y calculadora para planificar áreas verdes.
React 19 + MapLibre GL + deck.gl + Vite, hoja de estilos MOVIDATA, mapa base OpenStreetMap.

**En línea:** https://wf-farez.github.io/area-verde-cuenca/

## Uso
```bash
npm install
npm run dev        # desarrollo
npm run build      # genera dist/ (base "./")
npm run deploy     # build + publica dist/ en la rama gh-pages (GitHub Pages)
npm run data       # regenera los datos desde raw/osm.json
node scripts/build_areas.mjs --descargar   # descarga de nuevo OpenStreetMap y regenera
```

## Secciones
- **Mapa**: relleno de las 15 parroquias urbanas con m²/hab, déficit, % del territorio verde, % a ≤ 300 m de un área verde ≥ 0,5 ha o hectáreas; polígonos de áreas verdes por tipo; nombre de cada parroquia. Debajo, un resumen visual (cumple / no cumple, barra frente al estándar, tarjetas de área verde, déficit, % verde, % a 300 m y parroquias que cumplen) y, en desplegables, gráficos por parroquia y tabla con CSV.
- **Planifica tus áreas verdes**: datos a la izquierda y resultado a la derecha. Datos: selector opcional de parroquia (al elegirla se llenan su población, del censo o proyectada al año base, y su área verde) o datos escritos por el usuario; nombre, año base y año meta, población, crecimiento anual, área verde actual (ha) y estándar. Resultado: una línea con la situación en el año base (cumple o no, m²/hab, mínimo, sobra o falta) y, para el año meta, cumple o no, población, mínimo, ha que faltan crear y gráfico. Se pueden guardar casos y descargarlos en CSV. El diagnóstico por parroquia está en «Mapa». Código en `src/Planifica.jsx` y `src/Planificacion.jsx`.

Filtros comunes (panel izquierdo): una o varias parroquias (casillas; los resultados suman las elegidas), estándar (9, 10, 12, 15 u otro m²/hab) y año de la población (2022–2050). Los **tipos de área verde** se marcan a la derecha, encima de la leyenda, y sirven también como leyenda de colores.

## Datos
| Archivo | Origen |
|---|---|
| `public/data/areas-verdes.geojson` | OpenStreetMap (Overpass): `leisure` park, garden, playground, recreation_ground, pitch, sports_centre, track; `landuse` grass, village_green, recreation_ground, forest, meadow; `natural` wood, scrub, grassland. Sin solapes (prioridad: canchas, juegos, jardines, parques, bosque, césped) y recortado por parroquia urbana. |
| `public/data/cobertura-300m.geojson` | Radio de 300 m alrededor de las áreas verdes públicas ≥ 0,5 ha (parques, jardines, juegos, bosque). |
| `public/data/resumen.json` | Superficie de cada parroquia, población 2022 y superficie cubierta a 300 m; tasa del área urbana 2010–2022. |
| `scripts/poblacion.json` | Copia de `poblacion.json` del visor de población (censo INEC por parroquia urbana). |
| `raw/osm.json` | Descarga original de Overpass (no se publica). |

## Fórmulas
- Mínimo = población × estándar. Índice = área verde ÷ población (m²/hab).
- Población futura = P₂₀₂₂ · e^(r·t), con r = tasa del área urbana 2010–2022 (0,71 % anual).
- Año límite = 2022 + ln(área verde ÷ (P₂₀₂₂ × estándar)) ÷ r.

## Limitaciones
- OpenStreetMap no es un catastro oficial: puede faltar o sobrar área verde (patios privados, lotes con césped). Cuando tengas la capa oficial del GAD, reemplaza `areas-verdes.geojson` con los mismos campos (`cat`, `z`, `m2`, `nombre`).
- Solo el área urbana (15 parroquias): la población rural es de toda la parroquia y no se puede comparar con el área verde de la cabecera.
- El área verde se mantiene fija en las proyecciones; la población urbana de cada parroquia crece al ritmo de toda el área urbana.
- 9 m²/hab se atribuye a la OMS en América Latina (INEC lo usa en el IVU), pero no figura como norma en un documento oficial de la OMS.
