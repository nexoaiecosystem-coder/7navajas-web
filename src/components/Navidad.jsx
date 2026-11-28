import { useMemo } from 'react'

// Decoración de fin de año, puramente visual: no toca la lógica del sitio.
// Se puede apagar en cualquier momento con TEMA_NAVIDAD en data/negocio.js.
// Usa solo los colores que ya tiene la marca (dorados + hueso): nada de
// rojo (reservado para errores) ni verde (no está en la paleta).

const CANTIDAD_COPOS = 28

export default function Navidad() {
  // random fijo por carga de página (no se recalcula en cada render)
  const copos = useMemo(
    () =>
      Array.from({ length: CANTIDAD_COPOS }, (_, i) => ({
        id: i,
        izquierda: Math.random() * 100,
        duracion: 9 + Math.random() * 10,
        demora: Math.random() * 12,
        tamanio: 0.4 + Math.random() * 0.7,
        deriva: (Math.random() - 0.5) * 60,
      })),
    [],
  )

  return (
    <div className="navidad" aria-hidden="true">
      <div className="navidad-nieve">
        {copos.map((c) => (
          <span
            key={c.id}
            className="navidad-copo"
            style={{
              left: `${c.izquierda}%`,
              animationDuration: `${c.duracion}s`,
              animationDelay: `${c.demora}s`,
              fontSize: `${c.tamanio}rem`,
              '--deriva': `${c.deriva}px`,
            }}
          >
            ❄
          </span>
        ))}
      </div>

      <svg className="navidad-arbolito" viewBox="0 0 80 100" width="56" height="70">
        <path
          className="navidad-arbolito-silueta"
          d="M40 4 L52 28 H44 L58 50 H48 L64 74 H16 L32 50 H22 L36 28 H28 Z"
        />
        <rect className="navidad-arbolito-tronco" x="35" y="74" width="10" height="14" />
        {[
          [40, 16], [34, 32], [46, 32], [28, 46], [40, 46], [52, 46],
          [22, 62], [36, 62], [44, 62], [58, 62],
        ].map(([x, y], i) => (
          <circle
            key={i}
            className={`navidad-arbolito-luz tono-${i % 3}`}
            cx={x}
            cy={y}
            r="2.6"
            style={{ animationDelay: `${(i % 5) * 0.4}s` }}
          />
        ))}
        <path className="navidad-arbolito-estrella" d="M40 2 L41.5 6.5 L46 6.5 L42.3 9.3 L43.7 14 L40 11.2 L36.3 14 L37.7 9.3 L34 6.5 L38.5 6.5 Z" />
      </svg>
    </div>
  )
}
