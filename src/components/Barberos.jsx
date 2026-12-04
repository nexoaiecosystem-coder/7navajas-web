import { useRef, useState } from 'react'
import { useCatalogo } from '../lib/catalogo'
import { TEMA_NAVIDAD } from '../data/negocio'
import Reveal from './Reveal'
import ImgFade from './ImgFade'
import gorroNavidad from '../assets/gorro-navidad.png'

const iniciales = (nombre) =>
  nombre
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()

// teléfonos guardados en formato local (ej. "099123456"): para WhatsApp hay
// que sacar el 0 inicial y anteponer el código de país de Uruguay
function whatsappUrl(telefono) {
  const digitos = (telefono || '').replace(/\D/g, '')
  const sinCero = digitos.startsWith('0') ? digitos.slice(1) : digitos
  const conPais = sinCero.startsWith('598') ? sinCero : `598${sinCero}`
  return `https://wa.me/${conPais}`
}

const telefonoLindo = (t) => (t || '').replace(/(\d{3})(\d{3})(\d+)/, '$1 $2 $3')

// valores actuales en index.css (.barbero-card[data-barbero='...'] .barbero-gorro):
// punto de partida del modo calibración, para que arranque donde ya está en vivo
const GORRO_BASE = {
  'mathias-alegre': { top: -2.2, left: 32.3, width: 30, rotate: -6 },
  juanca: { top: -7.5, left: 30, width: 30, rotate: -12 },
  'mathias-fonseca': { top: 0.8, left: 32.7, width: 30, rotate: -9 },
}
const GORRO_DEFECTO = { top: -2, left: 32, width: 30, rotate: -8 }

// activar agregando ?calibrar=1 a la URL (ej. 7navajas.com/?calibrar=1#barberos):
// permite arrastrar el gorro con el dedo/mouse sobre la foto real y da el CSS
// final para pegar, en vez de ajustarlo a ciegas
function useCalibrarGorro() {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('calibrar') === '1'
}

export default function Barberos({ onReservar }) {
  const { barberos } = useCatalogo()
  const reservar = (id) => onReservar({ barbero: id })
  const calibrando = useCalibrarGorro()
  const [ajustes, setAjustes] = useState({})
  const dragRef = useRef(null)
  const [copiadoId, setCopiadoId] = useState(null)

  const valoresDe = (id) => ajustes[id] || GORRO_BASE[id] || GORRO_DEFECTO

  const actualizar = (id, cambios) => {
    setAjustes((prev) => ({ ...prev, [id]: { ...valoresDe(id), ...prev[id], ...cambios } }))
  }

  // pointerId -> {x,y}: con un dedo se mueve el gorro, con dos se agranda/
  // achica (distancia entre dedos) y se rota (ángulo entre dedos), como en
  // cualquier app de fotos
  const pointersRef = useRef(new Map())
  const gestoRef = dragRef

  const distanciaYAngulo = (p1, p2) => {
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    return { dist: Math.hypot(dx, dy), angulo: (Math.atan2(dy, dx) * 180) / Math.PI }
  }

  const onPointerDownGorro = (e, id) => {
    if (!calibrando) return
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      /* algunos navegadores no permiten capturar un segundo puntero en el mismo elemento */
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 1) {
      const retrato = e.currentTarget.closest('.barbero-retrato')
      const size = retrato.getBoundingClientRect().width
      gestoRef.current = {
        id,
        modo: 'mover',
        size,
        startX: e.clientX,
        startY: e.clientY,
        startTop: valoresDe(id).top,
        startLeft: valoresDe(id).left,
      }
    } else if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      const { dist, angulo } = distanciaYAngulo(p1, p2)
      gestoRef.current = {
        id,
        modo: 'pellizco',
        size: gestoRef.current?.size,
        startDist: dist,
        startAngulo: angulo,
        startWidth: valoresDe(id).width,
        startRotate: valoresDe(id).rotate,
      }
    }
    window.addEventListener('pointermove', onPointerMoveGorro)
    window.addEventListener('pointerup', onPointerUpGorro)
    window.addEventListener('pointercancel', onPointerUpGorro)
  }

  const onPointerMoveGorro = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gestoRef.current
    if (!g) return

    if (g.modo === 'mover' && pointersRef.current.size === 1) {
      const p = pointersRef.current.get(e.pointerId)
      const deltaLeft = ((p.x - g.startX) / g.size) * 100
      const deltaTop = ((p.y - g.startY) / g.size) * 100
      actualizar(g.id, {
        left: Math.round((g.startLeft + deltaLeft) * 10) / 10,
        top: Math.round((g.startTop + deltaTop) * 10) / 10,
      })
    } else if (g.modo === 'pellizco' && pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      const { dist, angulo } = distanciaYAngulo(p1, p2)
      const escala = dist / g.startDist
      const nuevoAncho = Math.min(70, Math.max(8, Math.round(g.startWidth * escala * 10) / 10))
      const nuevaRotacion = Math.round(g.startRotate + (angulo - g.startAngulo))
      actualizar(g.id, { width: nuevoAncho, rotate: nuevaRotacion })
    }
  }

  const onPointerUpGorro = (e) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size === 0) {
      gestoRef.current = null
      window.removeEventListener('pointermove', onPointerMoveGorro)
      window.removeEventListener('pointerup', onPointerUpGorro)
      window.removeEventListener('pointercancel', onPointerUpGorro)
    } else if (pointersRef.current.size === 1 && gestoRef.current) {
      // queda un solo dedo: retoma el modo "mover" desde ahí, sin saltos
      const id = gestoRef.current.id
      const size = gestoRef.current.size
      const [p] = Array.from(pointersRef.current.values())
      gestoRef.current = {
        id,
        modo: 'mover',
        size,
        startX: p.x,
        startY: p.y,
        startTop: valoresDe(id).top,
        startLeft: valoresDe(id).left,
      }
    }
  }

  const cssDe = (id) => {
    const v = valoresDe(id)
    return `.barbero-card[data-barbero='${id}'] .barbero-gorro {\n  top: ${v.top}%;\n  left: ${v.left}%;\n  width: ${v.width}%;\n  transform: rotate(${v.rotate}deg);\n}`
  }

  const copiarCss = (id) => {
    const texto = cssDe(id)
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(texto).catch(() => {})
    }
    setCopiadoId(id)
    setTimeout(() => setCopiadoId((actual) => (actual === id ? null : actual)), 1500)
  }

  return (
    <section className="barberos" id="barberos">
      <div className="container">
        <Reveal>
          <span className="section-tag">El equipo</span>
          <h2 className="section-title">Barberos</h2>
        </Reveal>
        {calibrando && (
          <p style={{ color: '#c9a24a', fontSize: '0.85rem', marginBottom: '0.8rem' }}>
            Modo calibración de gorro: con un dedo arrastrás el gorro para moverlo. Con dos
            dedos sobre el gorro lo agrandás/achicás (separando o juntando) y lo rotás (girando),
            como en una foto. También hay botones abajo para ajustar fino. "Copiar CSS" te da el
            bloque final de cada barbero.
          </p>
        )}
        <div className="barberos-grid">
          {barberos.map((b) => {
            const v = valoresDe(b.id)
            return (
              <article
                className="barbero-card"
                key={b.id}
                data-barbero={b.id}
                role="button"
                tabIndex={0}
                onClick={() => !calibrando && reservar(b.id)}
                onKeyDown={(e) => {
                  if (calibrando) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    reservar(b.id)
                  }
                }}
              >
                <div className="barbero-retrato">
                  {b.foto_url ? (
                    <ImgFade src={b.foto_url} alt={b.nombre} />
                  ) : (
                    <span className="barbero-retrato-iniciales">{iniciales(b.nombre)}</span>
                  )}
                  {TEMA_NAVIDAD && (
                    <img
                      src={gorroNavidad}
                      alt=""
                      className="barbero-gorro"
                      aria-hidden="true"
                      onPointerDown={(e) => onPointerDownGorro(e, b.id)}
                      style={
                        calibrando
                          ? {
                              top: `${v.top}%`,
                              left: `${v.left}%`,
                              width: `${v.width}%`,
                              transform: `rotate(${v.rotate}deg)`,
                              transformOrigin: '24% 66%',
                              cursor: 'grab',
                              pointerEvents: 'auto',
                              touchAction: 'none',
                              outline: '1px dashed rgba(201,162,74,0.9)',
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
                <div className="barbero-cuerpo">
                  <h3 className="barbero-nombre">{b.apodo || b.nombre}</h3>
                  <p className="barbero-apodo">Barbero</p>
                  {b.whatsapp && (
                    <a
                      className="barbero-whatsapp"
                      href={whatsappUrl(b.whatsapp)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.39 1.26 4.82L2 22l5.4-1.42a9.9 9.9 0 0 0 4.64 1.18h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m0 1.67c2.21 0 4.29.86 5.85 2.42a8.23 8.23 0 0 1 2.42 5.82c0 4.55-3.71 8.25-8.27 8.25a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.18 8.18 0 0 1-1.26-4.38c0-4.56 3.71-8.25 8.24-8.25M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.13.16 1.76 2.69 4.33 3.77.6.26 1.07.42 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.48-.6 1.69-1.19.21-.58.21-1.08.15-1.19-.07-.1-.23-.16-.48-.29-.25-.12-1.48-.73-1.71-.81-.23-.08-.4-.12-.56.13-.17.25-.65.81-.79.98-.15.16-.29.18-.54.06-.25-.13-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.24-.41.08-.16.04-.31-.02-.43-.06-.13-.56-1.36-.78-1.86-.2-.49-.41-.42-.56-.43h-.48Z" />
                      </svg>
                      {telefonoLindo(b.whatsapp)}
                    </a>
                  )}
                  <span className="card-reservar">Reservar turno →</span>
                </div>
                {calibrando && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      padding: '0.6rem 0.8rem 0.8rem',
                      borderTop: '1px solid rgba(201,162,74,0.3)',
                      fontSize: '0.78rem',
                      color: '#ddd',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.4rem',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span>Ancho {v.width}%</span>
                      <button type="button" onClick={() => actualizar(b.id, { width: Math.round((v.width - 1) * 10) / 10 })}>−</button>
                      <button type="button" onClick={() => actualizar(b.id, { width: Math.round((v.width + 1) * 10) / 10 })}>+</button>
                      <span style={{ marginLeft: '0.6rem' }}>Rotar {v.rotate}°</span>
                      <button type="button" onClick={() => actualizar(b.id, { rotate: v.rotate - 1 })}>−</button>
                      <button type="button" onClick={() => actualizar(b.id, { rotate: v.rotate + 1 })}>+</button>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button type="button" onClick={() => copiarCss(b.id)}>
                        {copiadoId === b.id ? 'Copiado ✓' : 'Copiar CSS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAjustes((prev) => ({ ...prev, [b.id]: GORRO_BASE[b.id] || GORRO_DEFECTO }))}
                      >
                        Reset
                      </button>
                    </div>
                    <code style={{ whiteSpace: 'pre-wrap', opacity: 0.8 }}>{cssDe(b.id)}</code>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
