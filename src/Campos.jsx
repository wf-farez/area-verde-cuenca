// Campos del panel de filtros: etiqueta con ayuda, caja del estándar y lista de parroquias.
import { useEffect, useId, useState } from "react";
import { ESTANDARES } from "./lib/verde.js";

export function Campo({ etiqueta, ayuda, children, id }) {
  const tip = useId();
  return (
    <div className="field">
      <span className="tooltip tooltip--top filter-panel__tooltip" aria-describedby={tip}>
        <label className="field__label" htmlFor={id}>{etiqueta}</label>
        <span id={tip} className="tooltip__content" role="tooltip">{ayuda}</span>
      </span>
      {children}
    </div>
  );
}

/** Una sola caja: se escribe el valor o se elige de la lista (▾). */
export function CajaEstandar({ id, valor, onCambio }) {
  const [texto, setTexto] = useState(String(valor));
  const [abierta, setAbierta] = useState(false);
  useEffect(() => { if (+texto.replace(",", ".") !== valor) setTexto(String(valor)); }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  const preset = ESTANDARES.find((e) => e.v === valor);
  const escribir = (t) => {
    setTexto(t);
    const n = +t.replace(",", ".");
    if (n > 0 && n <= 100) onCambio(n);
  };
  const elegir = (v) => { onCambio(v); setTexto(String(v)); setAbierta(false); };
  return (
    <div className="av-combo" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAbierta(false)}>
      <div className="av-combo__caja">
        <input id={id} type="text" inputMode="decimal" value={texto} onChange={(e) => escribir(e.target.value)}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAbierta(true); } if (e.key === "Escape") setAbierta(false); }}
          aria-label="Estándar en m² por habitante" aria-expanded={abierta} role="combobox" aria-controls={`${id}-lista`} />
        <span className="av-combo__unidad">m²/hab{preset?.label.includes("·") ? ` · ${preset.label.split("· ")[1]}` : ""}</span>
        <button type="button" className="av-combo__boton" aria-label="Ver estándares" onClick={() => setAbierta((a) => !a)}>▾</button>
      </div>
      {abierta && (
        <ul className="av-combo__lista" id={`${id}-lista`} role="listbox">
          {ESTANDARES.map((e) => (
            <li key={e.v} role="option" aria-selected={e.v === valor}>
              <button type="button" className={e.v === valor ? "is-on" : ""} onClick={() => elegir(e.v)}>{e.label}</button>
            </li>
          ))}
          <li className="av-combo__nota">O escribe otro valor en la caja.</li>
        </ul>
      )}
    </div>
  );
}

/** Lista desplegable con casillas para elegir una o varias parroquias. */
export function CajaParroquias({ id, zonas, sel, onAlternar, onLimpiar }) {
  const [abierta, setAbierta] = useState(false);
  const orden = [...zonas].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const texto = sel.length === 0 ? "Toda el área urbana" : sel.length === 1 ? zonas.find((z) => z.id === sel[0])?.nombre : `${sel.length} parroquias`;
  return (
    <div className="av-combo" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAbierta(false)}>
      <button type="button" id={id} className="av-combo__caja av-multi__boton" aria-expanded={abierta} aria-controls={`${id}-lista`}
        onClick={() => setAbierta((a) => !a)} onKeyDown={(e) => e.key === "Escape" && setAbierta(false)}>
        <span className="av-multi__texto">{texto}</span>
        <span className="av-combo__boton" aria-hidden="true">▾</span>
      </button>
      {abierta && (
        <div className="av-combo__lista av-multi__lista" id={`${id}-lista`} role="group" aria-label="Parroquias urbanas">
          <label className="av-multi__todo">
            <input type="checkbox" className="av-check" checked={sel.length === 0} onChange={onLimpiar} />Toda el área urbana
          </label>
          {orden.map((z) => (
            <label key={z.id}>
              <input type="checkbox" className="av-check" checked={sel.includes(z.id)} onChange={() => onAlternar(z.id)} />{z.nombre}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
