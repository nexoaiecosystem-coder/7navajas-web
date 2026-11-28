import { useMemo } from 'react'

// Decoración de fin de año, puramente visual: no toca la lógica del sitio.
// Se puede apagar en cualquier momento con TEMA_NAVIDAD en data/negocio.js.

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
    </div>
  )
}
