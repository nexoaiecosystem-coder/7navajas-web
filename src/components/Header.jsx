import { useEffect, useMemo, useState } from 'react'
import logo from '../assets/logo.jpg'
import { TEMA_NAVIDAD, FECHAS_FESTIVAS, fechasFestivasLindas } from '../data/negocio'

const CANTIDAD_LUCES = 30
const LAZOS_GUIRNALDA = 5
const CAIDA_MAX = 9

// cuánto "cuelga" la guirnalda en ese punto (0 a 1 de izquierda a derecha):
// siempre hacia abajo, como colgada de dos puntos, nunca para arriba
function caidaGuirnalda(fraccion) {
  return CAIDA_MAX * Math.sin(fraccion * Math.PI * LAZOS_GUIRNALDA) ** 2
}

const SECCIONES = [
  { href: '#servicios', label: 'Servicios' },
  { href: '#barberos', label: 'Barberos' },
  { href: '#sobre', label: 'Sobre nosotros' },
  { href: '#galeria', label: 'Galería' },
  { href: '#resenias', label: 'Reseñas' },
  { href: '#ubicacion', label: 'Ubicación y horarios' },
  { href: '#contacto', label: 'Contacto' },
]

export default function Header({ onReservar, onCuenta, onMisTurnos, usuario, tieneTelefono, hayTurnoAgendado }) {
  const [menuAbierto, setMenuAbierto] = useState(false)

  const lucesNavidad = useMemo(
    () =>
      Array.from({ length: CANTIDAD_LUCES }, (_, i) => {
        const fraccion = (i + 1) / (CANTIDAD_LUCES + 1)
        return {
          id: i,
          izquierda: fraccion * 100,
          caida: caidaGuirnalda(fraccion),
          demora: Math.random() * 3,
          tono: i % 3,
        }
      }),
    [],
  )

  // el cable del que cuelgan las luces: mismos puntos, más densos, para que
  // la curva se vea lisa y no quede "poligonal"
  const cableNavidad = useMemo(() => {
    const PUNTOS = 60
    return Array.from({ length: PUNTOS + 1 }, (_, i) => {
      const fraccion = i / PUNTOS
      return `${(fraccion * 100).toFixed(2)},${caidaGuirnalda(fraccion).toFixed(2)}`
    }).join(' ')
  }, [])

  useEffect(() => {
    if (!menuAbierto) return
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuAbierto(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [menuAbierto])

  const cerrar = () => setMenuAbierto(false)

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <a href="#" className="logo">
            <span className="logo-img-wrap">
              <img src={logo} alt="Logo 7 Navajas" className="logo-img" />
              {TEMA_NAVIDAD && (
                <span className="logo-gorro" aria-hidden="true">
                  <span className="logo-gorro-pompon" />
                  <span className="logo-gorro-cono" />
                  <span className="logo-gorro-banda" />
                </span>
              )}
            </span>
            <span>
              <em>7</em> Navajas
            </span>
          </a>
          <div className="header-acciones">
            <button
              className={usuario ? 'icono-btn activo' : 'icono-btn'}
              onClick={onCuenta}
              aria-label={usuario ? 'Tu cuenta' : 'Ingresar a tu cuenta'}
              title={usuario ? 'Tu cuenta' : 'Ingresar a tu cuenta'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" />
              </svg>
            </button>
            <button
              className="icono-btn"
              aria-label="Abrir menú"
              onClick={() => setMenuAbierto(true)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
          </div>
        </div>
        {FECHAS_FESTIVAS.length > 0 && (
          <p className="franja-festiva">
            <span className="franja-festiva-texto">
              🎄 Precios especiales {fechasFestivasLindas()} por las fiestas.
            </span>
          </p>
        )}
        {TEMA_NAVIDAD && (
          <div className="navidad-guirnalda" aria-hidden="true">
            <svg
              className="navidad-guirnalda-cable"
              viewBox={`0 0 100 ${CAIDA_MAX + 4}`}
              preserveAspectRatio="none"
            >
              <polyline points={cableNavidad} />
            </svg>
            {lucesNavidad.map((l) => (
              <span
                key={l.id}
                className={`navidad-luz tono-${l.tono}`}
                style={{
                  left: `${l.izquierda}%`,
                  top: `${l.caida}px`,
                  animationDelay: `${l.demora}s`,
                }}
              />
            ))}
          </div>
        )}
        {tieneTelefono && (
          <button
            className={hayTurnoAgendado ? 'mis-turnos-tag tintineo' : 'mis-turnos-tag'}
            onClick={onMisTurnos}
          >
            Mis turnos
          </button>
        )}
      </header>

      {menuAbierto && (
        <div
          className="drawer-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) cerrar()
          }}
        >
          <nav className="drawer" aria-label="Menú principal">
            <button className="modal-close" onClick={cerrar} aria-label="Cerrar menú">
              ×
            </button>
            <span className="section-tag">Menú</span>
            <ul className="drawer-links">
              <li>
                <a href="#" onClick={cerrar}>
                  Inicio
                </a>
              </li>
              {SECCIONES.map((s) => (
                <li key={s.href}>
                  <a href={s.href} onClick={cerrar}>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-primary drawer-reservar"
              onClick={() => {
                cerrar()
                onReservar()
              }}
            >
              Reservar turno
            </button>
            <button
              className="btn btn-outline drawer-reservar"
              onClick={() => {
                cerrar()
                onCuenta()
              }}
            >
              {usuario ? 'Tu cuenta' : 'Ingresar / Crear cuenta'}
            </button>
            <a className="drawer-pie" href="#panel" onClick={cerrar}>
              Acceso barberos
            </a>
          </nav>
        </div>
      )}
    </>
  )
}
