import { useEffect, useState } from 'react'
import Header from './components/Header'
import Panel from './components/Panel'
import Hero from './components/Hero'
import Sobre from './components/Sobre'
import Servicios from './components/Servicios'
import Barberos from './components/Barberos'
import Galeria from './components/Galeria'
import Resenias from './components/Resenias'
import ReservaModal from './components/ReservaModal'
import CancelarModal from './components/CancelarModal'
import MisTurnosModal from './components/MisTurnosModal'
import MembresiaModal from './components/MembresiaModal'
import CuentaModal from './components/CuentaModal'
import { supabase } from './lib/supabase'
import Ubicacion from './components/Ubicacion'
import Contacto from './components/Contacto'
import Footer from './components/Footer'
import Separador from './components/Separador'
import Navidad from './components/Navidad'
import { TEMA_NAVIDAD, FECHAS_FESTIVAS, fechasFestivasLindas } from './data/negocio'

// fecha local (no UTC, que cambia de día a las 21:00 de Uruguay)
const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function App() {
  const [modal, setModal] = useState({ abierto: false, preseleccion: null })
  const [cancelarAbierto, setCancelarAbierto] = useState(false)
  const [cuentaAbierta, setCuentaAbierta] = useState(false)
  const [misTurnosAbierto, setMisTurnosAbierto] = useState(false)
  const [membresiaAbierta, setMembresiaAbierta] = useState(false)
  const [misTurnos, setMisTurnos] = useState(null)
  const [usuario, setUsuario] = useState(null)
  const [ruta, setRuta] = useState(window.location.hash)
  const telefonoUsuario = usuario?.user_metadata?.telefono || ''

  useEffect(() => {
    const alCambiar = () => setRuta(window.location.hash)
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  // Al abrir/refrescar: arrancar arriba de todo y despedir la pantalla de carga
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    if (window.location.hash && window.location.hash !== '#panel') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setRuta('')
    }
    window.scrollTo(0, 0)

    const splash = document.getElementById('splash')
    if (splash) {
      const t = setTimeout(() => {
        splash.classList.add('oculto')
        setTimeout(() => splash.remove(), 600)
      }, 450)
      return () => clearTimeout(t)
    }
  }, [])

  // Sesión del cliente (Supabase Auth)
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUsuario(data.session?.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, session) => {
      setUsuario(session?.user ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // Turnos del cliente logueado: para el botón flotante "Mis turnos" (con
  // aviso si tiene uno próximo) y para la fidelidad (6 cortes = el 6° gratis)
  async function cargarMisTurnos() {
    if (!supabase || !telefonoUsuario) {
      setMisTurnos(null)
      return
    }
    const { data } = await supabase.rpc('turnos_por_telefono', {
      p_telefono: telefonoUsuario,
      p_desde: '2000-01-01',
    })
    setMisTurnos(data || [])
  }

  useEffect(() => {
    cargarMisTurnos()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telefonoUsuario])

  const hayTurnoAgendado = (misTurnos || []).some(
    (t) => t.fecha >= hoy() && (t.estado === 'confirmado' || t.estado === 'solicitud_pendiente'),
  )

  // Los botones "reservar" abren el modal, opcionalmente con servicio/barbero precargado
  function abrirReserva(datos = null) {
    setModal({ abierto: true, preseleccion: datos })
  }

  function cerrarReserva() {
    setModal({ abierto: false, preseleccion: null })
    // por si se acaba de reservar algo: que "Mis turnos" lo muestre ya mismo,
    // sin esperar a que se recargue la página
    cargarMisTurnos()
  }

  function cerrarMembresia() {
    setMembresiaAbierta(false)
    cargarMisTurnos()
  }

  // Ruta privada de los barberos: se entra con la cuenta, como los clientes
  if (ruta === '#panel') {
    return (
      <>
        <Panel usuario={usuario} onCuenta={() => setCuentaAbierta(true)} />
        <CuentaModal
          abierto={cuentaAbierta}
          usuario={usuario}
          onCerrar={() => setCuentaAbierta(false)}
        />
      </>
    )
  }

  return (
    <>
      {TEMA_NAVIDAD && <Navidad />}
      <Header
        onReservar={abrirReserva}
        onCuenta={() => setCuentaAbierta(true)}
        onMisTurnos={() => {
          cargarMisTurnos()
          setMisTurnosAbierto(true)
        }}
        usuario={usuario}
        tieneTelefono={Boolean(telefonoUsuario)}
        hayTurnoAgendado={hayTurnoAgendado}
      />
      {FECHAS_FESTIVAS.length > 0 && (
        <p className="franja-festiva">
          🎄 Precios especiales el {fechasFestivasLindas()} por las fiestas de fin de año.
        </p>
      )}
      <main>
        <Hero onReservar={abrirReserva} />
        <Separador />
        <Servicios onReservar={abrirReserva} />
        <Separador />
        <Barberos onReservar={abrirReserva} />
        <Separador />
        <Sobre />
        <Separador />
        <Galeria />
        <Separador />
        <Resenias />
        <Separador />
        <Ubicacion />
        <Separador />
        <Contacto
          onReservar={abrirReserva}
          onCancelar={() => setCancelarAbierto(true)}
          onMembresia={() => setMembresiaAbierta(true)}
        />
      </main>
      <Footer onCancelar={() => setCancelarAbierto(true)} />
      {/* botón flotante de reserva, solo en celular */}
      <button className="fab-reservar" onClick={() => abrirReserva()}>
        Reservar turno
      </button>
      {/* flotantes: subir al inicio + redes */}
      <div className="flotantes">
        <button
          className="flotante"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Subir al inicio"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 15l-6-6-6 6" />
          </svg>
        </button>
        <a
          className="flotante"
          href="https://instagram.com/7navajas.barber"
          target="_blank"
          rel="noreferrer"
          aria-label="Instagram de la barbería"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
          </svg>
        </a>
      </div>
      <ReservaModal
        abierto={modal.abierto}
        preseleccion={modal.preseleccion}
        usuario={usuario}
        onCerrar={cerrarReserva}
      />
      <CancelarModal
        abierto={cancelarAbierto}
        usuario={usuario}
        onCerrar={() => setCancelarAbierto(false)}
      />
      <MisTurnosModal
        abierto={misTurnosAbierto}
        usuario={usuario}
        turnos={misTurnos}
        onReservar={abrirReserva}
        onActualizar={cargarMisTurnos}
        onCerrar={() => setMisTurnosAbierto(false)}
      />
      <CuentaModal
        abierto={cuentaAbierta}
        usuario={usuario}
        onCerrar={() => setCuentaAbierta(false)}
      />
      <MembresiaModal
        abierto={membresiaAbierta}
        usuario={usuario}
        onCerrar={cerrarMembresia}
      />
    </>
  )
}
