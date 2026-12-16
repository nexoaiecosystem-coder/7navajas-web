import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCatalogo } from '../lib/catalogo'
import { fotoServicio } from '../data/fotosServicios'
import { pushDisponible, suscripcionActual, activarPush, desactivarPush } from '../lib/push'

// fecha local (no UTC, que cambia de día a las 21:00 de Uruguay)
const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function moverDia(fechaStr, dias) {
  const d = new Date(fechaStr + 'T12:00:00')
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}

// Semana de lunes a domingo que contiene a la fecha
function rangoSemana(fechaStr) {
  const d = new Date(fechaStr + 'T12:00:00')
  const lunes = moverDia(fechaStr, -((d.getDay() + 6) % 7))
  return [lunes, moverDia(lunes, 6)]
}

// Primer día del mes anterior al de la fecha
function primeroMesAnterior(fechaStr) {
  const [a, m] = fechaStr.split('-').map(Number)
  const d = new Date(a, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

// Helpers para navegar meses en "Los números" (independiente del día de la Agenda)
function mesMas(mesClave, delta) {
  const [a, m] = mesClave.split('-').map(Number)
  const d = new Date(a, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function primerDiaDeMes(mesClave) {
  return `${mesClave}-01`
}
function ultimoDiaDeMes(mesClave) {
  const [a, m] = mesClave.split('-').map(Number)
  const d = new Date(a, m, 0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const NOMBRES_MES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]
function mesLindo(mesClave) {
  const [a, m] = mesClave.split('-').map(Number)
  return `${NOMBRES_MES[m - 1]} ${a}`
}

const resumen = (filas) => ({
  cantidad: filas.length,
  total: filas.reduce((s, t) => s + (t.precio || 0), 0),
})

const plata = (n) => '$' + (n || 0).toLocaleString('es-UY')

const iniciales = (nombre) =>
  nombre
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()

function fechaLinda(fechaStr) {
  return new Date(fechaStr + 'T12:00:00').toLocaleDateString('es-UY', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

// Cuándo se hizo la reserva (no el turno en sí): sirve para despejar dudas
// si un cliente dice que reservó hace tal rato y el barbero no la ve
function reservadoEl(iso) {
  if (!iso) return null
  const d = new Date(iso)
  return d.toLocaleString('es-UY', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Las fotos que suben los barberos desde el celular suelen pesar varios MB
// (a veces en PNG, que para fotos pesa mucho más que JPEG). Se comprimen acá
// mismo, en el navegador, antes de subirlas: bajan de resolución y pasan a
// JPEG, para no gastar de más la cuota de Supabase en cada visita a la web.
function comprimirImagen(archivo, maxAncho = 1600, calidad = 0.82) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(archivo)
    const img = new window.Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const escala = Math.min(1, maxAncho / img.width)
      const w = Math.round(img.width * escala)
      const h = Math.round(img.height * escala)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      canvas.getContext('2d').drawImage(img, 0, 0, w, h)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(archivo)
            return
          }
          const nombre = archivo.name.replace(/\.\w+$/, '') + '.jpg'
          resolve(new File([blob], nombre, { type: 'image/jpeg' }))
        },
        'image/jpeg',
        calidad,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(archivo)
    }
    img.src = url
  })
}

// teléfonos guardados en formato local (ej. "099123456"): para WhatsApp hay
// que sacar el 0 inicial y anteponer el código de país de Uruguay
function whatsappUrl(telefono) {
  const digitos = (telefono || '').replace(/\D/g, '')
  const sinCero = digitos.startsWith('0') ? digitos.slice(1) : digitos
  const conPais = sinCero.startsWith('598') ? sinCero : `598${sinCero}`
  return `https://wa.me/${conPais}`
}

// teléfono del cliente con botón directo a WhatsApp: muchos clientes se
// llaman igual, y así el barbero lo identifica por la foto de perfil o por
// cómo lo tiene agendado en su propio celular
function TelefonoContacto({ telefono }) {
  return (
    <span className="turno-contacto">
      <a href={`tel:${telefono}`}>{telefono}</a>
      <a
        className="turno-whatsapp"
        href={whatsappUrl(telefono)}
        target="_blank"
        rel="noreferrer"
        aria-label="Abrir en WhatsApp"
        title="Abrir en WhatsApp"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.39 1.26 4.82L2 22l5.4-1.42a9.9 9.9 0 0 0 4.64 1.18h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m0 1.67c2.21 0 4.29.86 5.85 2.42a8.23 8.23 0 0 1 2.42 5.82c0 4.55-3.71 8.25-8.27 8.25a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.18 8.18 0 0 1-1.26-4.38c0-4.56 3.71-8.25 8.24-8.25M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.85-.87 2.07s.89 2.4 1.01 2.57c.13.16 1.76 2.69 4.33 3.77.6.26 1.07.42 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.48-.6 1.69-1.19.21-.58.21-1.08.15-1.19-.07-.1-.23-.16-.48-.29-.25-.12-1.48-.73-1.71-.81-.23-.08-.4-.12-.56.13-.17.25-.65.81-.79.98-.15.16-.29.18-.54.06-.25-.13-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.39-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.24-.41.08-.16.04-.31-.02-.43-.06-.13-.56-1.36-.78-1.86-.2-.49-.41-.42-.56-.43h-.48Z" />
        </svg>
      </a>
    </span>
  )
}

const LETRA_DIA = ['D', 'L', 'M', 'X', 'J', 'V', 'S']

// "Corte Degradé" → "corte-degrade" (sin tildes, minúsculas, guiones)
function slug(texto) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

// "Mathias Fonseca" → "M. Fonseca" (para que las pestañas entren sin scroll)
const abreviar = (nombre) => {
  const partes = nombre.split(' ')
  return partes.length > 1 ? `${partes[0][0]}. ${partes.slice(1).join(' ')}` : nombre
}

// variación porcentual contra el período anterior (null si no hay base)
function variacion(actual, anterior) {
  if (!anterior) return null
  return Math.round(((actual - anterior) / anterior) * 100)
}

function Delta({ valor }) {
  if (valor === null) return <span className="stat-delta">sin datos previos</span>
  const sube = valor >= 0
  return (
    <span className={sube ? 'stat-delta pos' : 'stat-delta neg'}>
      {sube ? '▲' : '▼'} {Math.abs(valor)}%
    </span>
  )
}

export default function Panel({ usuario, onCuenta }) {
  const { servicios, barberos, galeria, recargoExtra, extraActivo, limiteTurnosDiaTelefono, recargar } =
    useCatalogo()
  const nombreServicio = (id) => servicios.find((s) => s.id === id)?.nombre || id
  const nombreBarbero = (id) => {
    const b = barberos.find((x) => x.id === id)
    return b ? b.apodo || b.nombre : id
  }

  // acceso.estado: 'cargando' | 'sin-sesion' | 'sin-acceso' | 'ok'
  const [acceso, setAcceso] = useState({ estado: 'cargando', barbero: null, esAdmin: false })

  const [fecha, setFecha] = useState(hoy())
  const [tab, setTab] = useState('todos')
  const [vista, setVista] = useState('agenda')
  const [turnos, setTurnos] = useState([])
  const [statsFilas, setStatsFilas] = useState([])
  const [mesVisible, setMesVisible] = useState(() => hoy().slice(0, 7))
  const [statsMesVisible, setStatsMesVisible] = useState([])
  const [historial, setHistorial] = useState([])
  const [cargando, setCargando] = useState(false)
  const [compAbierta, setCompAbierta] = useState(false)
  const [historialAbierto, setHistorialAbierto] = useState(false)
  const [diasGrafica, setDiasGrafica] = useState(14)

  // en pantalla chica la gráfica usa un lienzo compacto (sin scroll lateral)
  const [compacto, setCompacto] = useState(
    () => window.matchMedia('(max-width: 640px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const alCambiar = (e) => setCompacto(e.matches)
    mq.addEventListener('change', alCambiar)
    return () => mq.removeEventListener('change', alCambiar)
  }, [])
  const [error, setError] = useState('')
  const [refresco, setRefresco] = useState(0)
  const [telefonosNoAsistieron, setTelefonosNoAsistieron] = useState(new Set())
  const [solicitudesExtra, setSolicitudesExtra] = useState([])
  const [membresiasActivas, setMembresiasActivas] = useState([])
  const [conflictosMembresia, setConflictosMembresia] = useState([])
  const [turnoManualAbierto, setTurnoManualAbierto] = useState(false)
  const [turnoManual, setTurnoManual] = useState({
    cliente_nombre: '',
    cliente_telefono: '',
    servicio: '',
    hora: '',
    precio: '',
  })

  // el nombre de bienvenida se agranda o achica para ocupar siempre todo el renglón
  const nombreRef = useRef(null)
  useLayoutEffect(() => {
    const el = nombreRef.current
    if (!el) return
    const TAMANIO_BASE = 16
    const TAMANIO_MAX = 44
    function ajustar() {
      // medimos el ancho real del texto con el elemento achicado a su contenido
      // (si no, al ser "block" ya ocupa todo el ancho y scrollWidth no sirve)
      el.style.display = 'inline-block'
      el.style.fontSize = `${TAMANIO_BASE}px`
      const anchoTexto = el.scrollWidth
      const anchoDisponible = el.parentElement.clientWidth
      el.style.display = 'block'
      if (!anchoTexto) return
      const nuevo = Math.min((TAMANIO_BASE * anchoDisponible) / anchoTexto, TAMANIO_MAX)
      el.style.fontSize = `${nuevo}px`
    }
    ajustar()
    const ro = new ResizeObserver(ajustar)
    ro.observe(el.parentElement)
    window.addEventListener('resize', ajustar)
    document.fonts?.ready?.then(ajustar)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', ajustar)
    }
  }, [acceso.barbero])

  // ¿Esta cuenta es de un barbero? ¿Es el dueño?
  useEffect(() => {
    if (!supabase) return
    if (!usuario) {
      setAcceso({ estado: 'sin-sesion', barbero: null, esAdmin: false })
      return
    }
    let vigente = true
    setAcceso((a) => ({ ...a, estado: 'cargando' }))
    supabase
      .from('barberos_acceso')
      .select('*')
      .eq('email', usuario.email)
      .maybeSingle()
      .then(({ data }) => {
        if (!vigente) return
        if (data) {
          setAcceso({ estado: 'ok', barbero: data.barbero, esAdmin: data.es_admin })
        } else {
          setAcceso({ estado: 'sin-acceso', barbero: null, esAdmin: false })
        }
      })
    return () => {
      vigente = false
    }
  }, [usuario])

  // 'revisando' | 'no-disponible' | 'inactivo' | 'activo' | 'guardando'
  const [push, setPush] = useState('revisando')

  useEffect(() => {
    if (acceso.estado !== 'ok') return
    if (!pushDisponible()) {
      setPush('no-disponible')
      return
    }
    let vigente = true
    suscripcionActual()
      .then((sub) => vigente && setPush(sub ? 'activo' : 'inactivo'))
      .catch(() => vigente && setPush('no-disponible'))
    return () => {
      vigente = false
    }
  }, [acceso.estado])

  async function alternarPush() {
    setPush('guardando')
    try {
      if (push === 'activo') {
        await desactivarPush()
        setPush('inactivo')
      } else {
        await activarPush(usuario.email)
        setPush('activo')
      }
    } catch (err) {
      window.alert(err.message || 'No se pudieron guardar las notificaciones.')
      setPush(push === 'activo' ? 'activo' : 'inactivo')
    }
  }

  const esAdmin = acceso.esAdmin
  // el barbero común solo se ve a sí mismo; el dueño elige con las pestañas
  const filtro = esAdmin ? tab : acceso.barbero

  // Turnos del día elegido
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    setCargando(true)
    setError('')
    supabase
      .from('turnos')
      .select('*')
      .eq('fecha', fecha)
      .eq('estado', 'confirmado')
      .order('hora')
      .then(({ data, error: err }) => {
        if (!vigente) return
        if (err) setError('No se pudieron cargar los turnos. Probá de nuevo.')
        else setTurnos(data || [])
        setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, fecha, refresco])

  // Filas para estadísticas: desde el mes anterior hasta hoy/fin de mes
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    const [, semFin] = rangoSemana(fecha)
    // día 31 no existe en todos los meses (abril, junio, septiembre, noviembre
    // tienen 30; febrero menos): había que calcularlo bien, no asumir "31"
    const finMes = ultimoDiaDeMes(fecha.slice(0, 7))
    const desde = [primeroMesAnterior(fecha), moverDia(hoy(), -29)].sort()[0]
    const hasta = [semFin, finMes, hoy()].sort().slice(-1)[0]
    supabase
      .from('turnos')
      .select('barbero, precio, fecha, servicio')
      .eq('estado', 'confirmado')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .then(({ data }) => {
        if (vigente) setStatsFilas(data || [])
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, fecha, refresco])

  // Mes que se está mirando en "Los números" (navegable, no depende del
  // día elegido en la Agenda) + el mes anterior, para la comparativa
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    supabase
      .from('turnos')
      .select('barbero, precio, fecha, servicio')
      .eq('estado', 'confirmado')
      .gte('fecha', primerDiaDeMes(mesMas(mesVisible, -1)))
      .lte('fecha', ultimoDiaDeMes(mesVisible))
      .then(({ data }) => {
        if (vigente) setStatsMesVisible(data || [])
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, mesVisible, refresco])

  // Registro de trabajos ya hechos (turnos pasados)
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    let q = supabase
      .from('turnos')
      .select('*')
      .eq('estado', 'confirmado')
      .lt('fecha', hoy())
      .order('fecha', { ascending: false })
      .order('hora', { ascending: false })
      .limit(60)
    if (!esAdmin) q = q.eq('barbero', acceso.barbero)
    q.then(({ data }) => {
      if (vigente) setHistorial(data || [])
    })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, acceso.barbero, refresco])

  // Teléfonos con al menos un turno marcado como "no asistió", para avisar
  // apenas ese cliente vuelve a agendar
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    supabase
      .from('turnos')
      .select('cliente_telefono')
      .eq('no_asistio', true)
      .then(({ data }) => {
        if (vigente) setTelefonosNoAsistieron(new Set((data || []).map((t) => t.cliente_telefono)))
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, refresco])

  // Pedidos de corte extra: pendientes de confirmar + las últimas resueltas
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    let q = supabase
      .from('turnos')
      .select('*')
      .eq('es_extra', true)
      .gte('fecha', moverDia(hoy(), -30))
      .order('fecha', { ascending: false })
      .order('hora', { ascending: false })
    if (!esAdmin) q = q.eq('barbero', acceso.barbero)
    q.then(({ data }) => {
      if (vigente) setSolicitudesExtra(data || [])
    })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, acceso.barbero, refresco])

  // Membresías activas + conflictos "a reubicar" (una membresía chocó con un
  // turno ya confirmado): el dueño ve todas, el barbero solo las suyas
  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    let q = supabase.from('membresias').select('*').eq('estado', 'activa').order('dia_semana')
    if (!esAdmin) q = q.eq('barbero', acceso.barbero)
    q.then(({ data }) => {
      if (vigente) setMembresiasActivas(data || [])
    })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, acceso.barbero, refresco])

  useEffect(() => {
    if (acceso.estado !== 'ok') return
    let vigente = true
    let q = supabase
      .from('turnos')
      .select('*')
      .eq('estado', 'reubicar')
      .gte('fecha', hoy())
      .order('fecha')
    if (!esAdmin) q = q.eq('barbero', acceso.barbero)
    q.then(({ data }) => {
      if (vigente) setConflictosMembresia(data || [])
    })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, acceso.barbero, refresco])

  async function cancelarMembresiaAdmin(m) {
    const seguro = window.confirm(
      `¿Cancelar la membresía de ${m.cliente_nombre} (${nombreBarbero(m.barbero)}, todos los ${['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][m.dia_semana]} a las ${m.hora.slice(0, 5)})? Se liberan sus horarios ya reservados.`,
    )
    if (!seguro) return
    const { data: cancelada, error: err } = await supabase.rpc('membresia_cancelar_admin', {
      p_id: m.id,
    })
    if (err || !cancelada) {
      setError('No se pudo cancelar la membresía.')
      return
    }
    setRefresco((r) => r + 1)
  }

  async function resolverConflicto(t) {
    const seguro = window.confirm(
      `¿Marcar como resuelto el conflicto de ${t.cliente_nombre} del ${fechaLinda(t.fecha)}? Esto solo borra el aviso: coordiná antes otro horario con el cliente.`,
    )
    if (!seguro) return
    const { error: err } = await supabase.from('turnos').delete().eq('id', t.id)
    if (err) {
      setError('No se pudo resolver el conflicto.')
      return
    }
    setRefresco((r) => r + 1)
  }

  async function cancelar(t) {
    const seguro = window.confirm(
      `¿Cancelar el turno de ${t.cliente_nombre} (${t.hora.slice(0, 5)} con ${nombreBarbero(t.barbero)})?`,
    )
    if (!seguro) return
    const { error: err } = await supabase.from('turnos').delete().eq('id', t.id)
    if (err) {
      setError('No se pudo cancelar el turno.')
      return
    }
    setRefresco((r) => r + 1)
  }

  async function marcarNoAsistio(t, valor) {
    const { error: err } = await supabase
      .from('turnos')
      .update({ no_asistio: valor })
      .eq('id', t.id)
    if (err) {
      setError('No se pudo guardar. Probá de nuevo.')
      return
    }
    setRefresco((r) => r + 1)
  }

  async function agregarTurnoManual(e) {
    e.preventDefault()
    setError('')
    if (
      filtro === 'todos' ||
      !turnoManual.cliente_nombre ||
      !turnoManual.cliente_telefono ||
      !turnoManual.servicio ||
      !turnoManual.hora
    ) {
      setError('Completá nombre, WhatsApp, servicio y hora para agregar el turno.')
      return
    }
    const servicioElegido = servicios.find((s) => s.id === turnoManual.servicio)
    const { error: err } = await supabase.from('turnos').insert({
      barbero: filtro,
      servicio: turnoManual.servicio,
      precio: Number(turnoManual.precio) || servicioElegido?.precio || 0,
      fecha,
      hora: turnoManual.hora,
      cliente_nombre: turnoManual.cliente_nombre,
      cliente_telefono: turnoManual.cliente_telefono.replace(/\D/g, ''),
    })
    if (err) {
      setError(
        err.code === '23505' ? 'Ese horario ya está ocupado.' : 'No se pudo guardar el turno.',
      )
      return
    }
    setTurnoManual({ cliente_nombre: '', cliente_telefono: '', servicio: '', hora: '', precio: '' })
    setTurnoManualAbierto(false)
    setRefresco((r) => r + 1)
  }

  async function responderSolicitudExtra(t, nuevoEstado) {
    if (nuevoEstado === 'rechazada' && !window.confirm('¿Rechazar este pedido de corte extra?')) return
    const { error: err } = await supabase.from('turnos').update({ estado: nuevoEstado }).eq('id', t.id)
    if (err) {
      setError(
        err.code === '23505'
          ? 'Ese horario ya quedó confirmado en otro turno. Rechazá este pedido.'
          : 'No se pudo guardar. Probá de nuevo.',
      )
      return
    }
    setRefresco((r) => r + 1)
  }

  async function salir() {
    await supabase.auth.signOut()
  }

  /* ---------- edición de contenido (solo dueño) ---------- */

  const [contenidoAbierto, setContenidoAbierto] = useState(false)
  const [edicion, setEdicion] = useState({})
  const [msgContenido, setMsgContenido] = useState(null)
  const [subiendo, setSubiendo] = useState(null)
  const [recargoExtraInput, setRecargoExtraInput] = useState(recargoExtra)

  useEffect(() => {
    setRecargoExtraInput(recargoExtra)
  }, [recargoExtra])

  const valorDe = (item, campo) => edicion[item.id]?.[campo] ?? (item[campo] ?? '')
  const editar = (id, campo, valor) =>
    setEdicion((e) => ({ ...e, [id]: { ...e[id], [campo]: valor } }))

  async function guardarRecargoExtra(e) {
    e.preventDefault()
    setMsgContenido(null)
    const valor = Math.max(0, Number(recargoExtraInput) || 0)
    const { error: err } = await supabase
      .from('configuracion_negocio')
      .update({ recargo_extra_porcentaje: valor })
      .eq('id', 1)
    setMsgContenido(
      err
        ? { tipo: 'error', texto: 'No se pudo guardar el recargo.' }
        : { tipo: 'ok', texto: 'Recargo actualizado ✓' },
    )
    if (!err) recargar()
  }

  async function alternarExtraActivo(e) {
    const valor = e.target.checked
    setMsgContenido(null)
    const { error: err } = await supabase
      .from('configuracion_negocio')
      .update({ extra_activo: valor })
      .eq('id', 1)
    setMsgContenido(
      err
        ? { tipo: 'error', texto: 'No se pudo guardar.' }
        : { tipo: 'ok', texto: valor ? 'Corte extra activado ✓' : 'Corte extra desactivado ✓' },
    )
    if (!err) recargar()
  }

  async function guardarFila(tabla, item, campos) {
    setMsgContenido(null)
    const cambios = {}
    for (const c of campos) {
      const v = valorDe(item, c)
      cambios[c] =
        c === 'precio'
          ? Number(v) || 0
          : c === 'precio_mensual'
            ? (v === '' ? null : Number(v) || 0)
            : c === 'whatsapp'
              ? v.replace(/\D/g, '') || null
              : v === ''
                ? null
                : v
    }
    const { error: err } = await supabase.from(tabla).update(cambios).eq('id', item.id)
    setMsgContenido(
      err
        ? { tipo: 'error', texto: 'No se pudo guardar. ¿Tu cuenta es la del dueño?' }
        : { tipo: 'ok', texto: 'Guardado ✓' },
    )
    if (!err) recargar()
  }

  const [nuevoServicio, setNuevoServicio] = useState({ nombre: '', precio: '', nota: '' })
  const [nuevoBarbero, setNuevoBarbero] = useState({ nombre: '', apodo: '', email: '' })

  // genera un id único a partir del nombre (agrega -2, -3... si ya existe)
  function idLibre(base, existentes) {
    let candidato = slug(base) || 'item'
    let n = 2
    while (existentes.some((x) => x.id === candidato)) {
      candidato = `${slug(base)}-${n}`
      n++
    }
    return candidato
  }

  async function agregarServicio(e) {
    e.preventDefault()
    if (!nuevoServicio.nombre || !nuevoServicio.precio) return
    setMsgContenido(null)
    const id = idLibre(nuevoServicio.nombre, servicios)
    const orden = Math.max(0, ...servicios.map((s) => s.orden || 0)) + 1
    const { error: err } = await supabase.from('servicios').insert({
      id,
      nombre: nuevoServicio.nombre,
      precio: Number(nuevoServicio.precio) || 0,
      nota: nuevoServicio.nota || null,
      orden,
    })
    if (err) {
      setMsgContenido({ tipo: 'error', texto: 'No se pudo agregar el servicio.' })
      return
    }
    setNuevoServicio({ nombre: '', precio: '', nota: '' })
    setMsgContenido({ tipo: 'ok', texto: 'Servicio agregado ✓' })
    recargar()
  }

  async function agregarBarbero(e) {
    e.preventDefault()
    if (!nuevoBarbero.nombre) return
    setMsgContenido(null)
    const id = idLibre(nuevoBarbero.nombre, barberos)
    const orden = Math.max(0, ...barberos.map((b) => b.orden || 0)) + 1
    const { error: err } = await supabase.from('barberos').insert({
      id,
      nombre: nuevoBarbero.nombre,
      apodo: nuevoBarbero.apodo || null,
      orden,
    })
    if (err) {
      setMsgContenido({ tipo: 'error', texto: 'No se pudo agregar el barbero.' })
      return
    }
    const email = (nuevoBarbero.email || '').trim().toLowerCase()
    if (email) {
      const { error: eAcc } = await supabase
        .from('barberos_acceso')
        .upsert({ email, barbero: id, es_admin: false })
      if (eAcc) {
        setNuevoBarbero({ nombre: '', apodo: '', email: '' })
        setMsgContenido({
          tipo: 'error',
          texto: 'Barbero agregado, pero no se pudo dar el acceso al panel.',
        })
        recargar()
        return
      }
    }
    setNuevoBarbero({ nombre: '', apodo: '', email: '' })
    setMsgContenido({
      tipo: 'ok',
      texto: email
        ? 'Barbero agregado ✓ — cuando se cree la cuenta con ese mail ya entra al panel'
        : 'Barbero agregado ✓',
    })
    setRefresco((r) => r + 1)
    recargar()
  }

  async function eliminarFila(tabla, item, nombreMostrado) {
    const seguro = window.confirm(
      `¿Eliminar "${nombreMostrado}"? Los turnos que ya tiene reservados no se borran, pero dejará de aparecer en la web.` +
        (tabla === 'barberos' ? ' Si tenía acceso al panel, también se le quita.' : ''),
    )
    if (!seguro) return
    setMsgContenido(null)
    const { error: err } = await supabase.from(tabla).delete().eq('id', item.id)
    if (!err && tabla === 'barberos') {
      // el acceso al panel va de la mano del barbero (sin tocar el del dueño)
      await supabase
        .from('barberos_acceso')
        .delete()
        .eq('barbero', item.id)
        .neq('email', usuario.email)
      setRefresco((r) => r + 1)
    }
    setMsgContenido(
      err
        ? { tipo: 'error', texto: 'No se pudo eliminar.' }
        : { tipo: 'ok', texto: 'Eliminado ✓' },
    )
    if (!err) recargar()
  }

  async function subirFoto(tabla, id, archivo) {
    if (!archivo) return
    setMsgContenido(null)
    setSubiendo(tabla + id)
    try {
      archivo = await comprimirImagen(archivo)
      const ext = (archivo.name.split('.').pop() || 'jpg').toLowerCase()
      const ruta = `${tabla}/${id}-${Date.now()}.${ext}`
      const { error: eSubida } = await supabase.storage
        .from('fotos')
        .upload(ruta, archivo, { upsert: true, contentType: archivo.type })
      if (eSubida) throw eSubida
      const { data } = supabase.storage.from('fotos').getPublicUrl(ruta)
      const { error: eUpdate } = await supabase
        .from(tabla)
        .update({ foto_url: data.publicUrl })
        .eq('id', id)
      if (eUpdate) throw eUpdate
      setMsgContenido({ tipo: 'ok', texto: 'Foto actualizada ✓' })
      recargar()
    } catch (err) {
      console.error(err)
      setMsgContenido({ tipo: 'error', texto: 'No se pudo subir la foto.' })
    } finally {
      setSubiendo(null)
    }
  }

  async function agregarFotoGaleria(archivo) {
    if (!archivo) return
    setMsgContenido(null)
    setSubiendo('galeria-nueva')
    try {
      archivo = await comprimirImagen(archivo)
      const ext = (archivo.name.split('.').pop() || 'jpg').toLowerCase()
      const ruta = `galeria/corte-${Date.now()}.${ext}`
      const { error: eSubida } = await supabase.storage
        .from('fotos')
        .upload(ruta, archivo, { upsert: true, contentType: archivo.type })
      if (eSubida) throw eSubida
      const { data } = supabase.storage.from('fotos').getPublicUrl(ruta)
      const orden = Math.max(0, ...galeria.map((g) => g.orden || 0)) + 1
      const { error: eInsert } = await supabase
        .from('galeria')
        .insert({ foto_url: data.publicUrl, orden })
      if (eInsert) throw eInsert
      setMsgContenido({ tipo: 'ok', texto: 'Foto agregada a la galería ✓' })
      recargar()
    } catch (err) {
      console.error(err)
      setMsgContenido({ tipo: 'error', texto: 'No se pudo subir la foto.' })
    } finally {
      setSubiendo(null)
    }
  }

  async function cambiarFotoGaleria(item, archivo) {
    if (!archivo) return
    setMsgContenido(null)
    setSubiendo('galeria' + item.id)
    try {
      archivo = await comprimirImagen(archivo)
      const ext = (archivo.name.split('.').pop() || 'jpg').toLowerCase()
      const ruta = `galeria/corte-${Date.now()}.${ext}`
      const { error: eSubida } = await supabase.storage
        .from('fotos')
        .upload(ruta, archivo, { upsert: true, contentType: archivo.type })
      if (eSubida) throw eSubida
      const { data } = supabase.storage.from('fotos').getPublicUrl(ruta)
      const { error: eUpdate } = await supabase
        .from('galeria')
        .update({ foto_url: data.publicUrl })
        .eq('id', item.id)
      if (eUpdate) throw eUpdate
      setMsgContenido({ tipo: 'ok', texto: 'Foto cambiada ✓' })
      recargar()
    } catch (err) {
      console.error(err)
      setMsgContenido({ tipo: 'error', texto: 'No se pudo subir la foto.' })
    } finally {
      setSubiendo(null)
    }
  }

  async function eliminarFotoGaleria(item) {
    const seguro = window.confirm('¿Sacar esta foto de la galería?')
    if (!seguro) return
    setMsgContenido(null)
    const { error: err } = await supabase.from('galeria').delete().eq('id', item.id)
    setMsgContenido(
      err
        ? { tipo: 'error', texto: 'No se pudo eliminar.' }
        : { tipo: 'ok', texto: 'Foto eliminada ✓' },
    )
    if (!err) recargar()
  }

  /* ---------- accesos al panel (solo dueño) ---------- */

  const [accesos, setAccesos] = useState([])
  const [nuevoAcceso, setNuevoAcceso] = useState({ email: '', barbero: '', esAdmin: false })
  const [msgAccesos, setMsgAccesos] = useState(null)

  // fila de acceso al panel asociada a un barbero, y el mail que se muestra en su editor
  const accesoDe = (b) => accesos.find((a) => a.barbero === b.id)
  const emailDe = (b) => edicion[b.id]?.email ?? accesoDe(b)?.email ?? ''

  async function sincronizarAccesoBarbero(b) {
    const fila = accesoDe(b)
    const escrito = emailDe(b).trim().toLowerCase()
    const actual = fila?.email || ''
    if (escrito === actual) return

    if (fila && fila.email === usuario.email) {
      window.alert('Tu propio mail de acceso se cambia desde "Accesos al panel".')
      return
    }

    let err = null
    if (!escrito && fila) {
      const seguro = window.confirm(`¿Quitar el acceso al panel de ${fila.email}?`)
      if (!seguro) return
      err = (await supabase.from('barberos_acceso').delete().eq('email', fila.email)).error
    } else if (fila) {
      err = (
        await supabase.from('barberos_acceso').update({ email: escrito }).eq('email', fila.email)
      ).error
    } else if (escrito) {
      err = (
        await supabase
          .from('barberos_acceso')
          .upsert({ email: escrito, barbero: b.id, es_admin: false })
      ).error
    }
    if (err) {
      setMsgContenido({ tipo: 'error', texto: 'No se pudo actualizar el acceso al panel.' })
      return
    }
    setMsgContenido({ tipo: 'ok', texto: 'Guardado ✓ (acceso al panel actualizado)' })
    setRefresco((r) => r + 1)
  }

  async function guardarBarbero(b) {
    await guardarFila('barberos', b, ['nombre', 'apodo', 'whatsapp', 'reserva_whatsapp'])
    await sincronizarAccesoBarbero(b)
  }

  useEffect(() => {
    if (acceso.estado !== 'ok' || !esAdmin) return
    let vigente = true
    supabase
      .from('barberos_acceso')
      .select('*')
      .then(({ data }) => {
        if (vigente) setAccesos(data || [])
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, refresco])

  async function agregarAcceso(e) {
    e.preventDefault()
    if (!nuevoAcceso.email || !nuevoAcceso.barbero) return
    setMsgAccesos(null)
    const { error: err } = await supabase.from('barberos_acceso').upsert({
      email: nuevoAcceso.email.trim().toLowerCase(),
      barbero: nuevoAcceso.barbero,
      es_admin: nuevoAcceso.esAdmin,
    })
    if (err) {
      setMsgAccesos({ tipo: 'error', texto: 'No se pudo dar de alta el acceso.' })
      return
    }
    setNuevoAcceso({ email: '', barbero: '', esAdmin: false })
    setMsgAccesos({ tipo: 'ok', texto: 'Acceso dado de alta ✓' })
    setRefresco((r) => r + 1)
  }

  async function quitarAcceso(fila) {
    if (fila.email === usuario.email) {
      window.alert('No podés quitarte el acceso a vos mismo desde acá.')
      return
    }
    const seguro = window.confirm(`¿Quitar el acceso al panel de ${fila.email}?`)
    if (!seguro) return
    setMsgAccesos(null)
    const { error: err } = await supabase.from('barberos_acceso').delete().eq('email', fila.email)
    setMsgAccesos(
      err
        ? { tipo: 'error', texto: 'No se pudo quitar el acceso.' }
        : { tipo: 'ok', texto: 'Acceso quitado ✓' },
    )
    if (!err) setRefresco((r) => r + 1)
  }

  /* ---------- bloqueo de teléfonos y límite de reservas (solo dueño) ---------- */

  const [telefonosBloqueados, setTelefonosBloqueados] = useState([])
  const [nuevoBloqueo, setNuevoBloqueo] = useState({ telefono: '', motivo: '' })
  const [msgSeguridad, setMsgSeguridad] = useState(null)
  const [limiteInput, setLimiteInput] = useState(limiteTurnosDiaTelefono)

  useEffect(() => {
    setLimiteInput(limiteTurnosDiaTelefono)
  }, [limiteTurnosDiaTelefono])

  useEffect(() => {
    if (acceso.estado !== 'ok' || !esAdmin) return
    let vigente = true
    supabase
      .from('telefonos_bloqueados')
      .select('*')
      .order('creado_en', { ascending: false })
      .then(({ data }) => {
        if (vigente) setTelefonosBloqueados(data || [])
      })
    return () => {
      vigente = false
    }
  }, [acceso.estado, esAdmin, refresco])

  async function agregarBloqueo(e) {
    e.preventDefault()
    const telefono = nuevoBloqueo.telefono.replace(/\D/g, '')
    if (!telefono) return
    setMsgSeguridad(null)
    const { error: err } = await supabase
      .from('telefonos_bloqueados')
      .upsert({ telefono, motivo: nuevoBloqueo.motivo.trim() || null })
    if (err) {
      setMsgSeguridad({ tipo: 'error', texto: 'No se pudo bloquear el número.' })
      return
    }
    setNuevoBloqueo({ telefono: '', motivo: '' })
    setMsgSeguridad({ tipo: 'ok', texto: 'Número bloqueado ✓' })
    setRefresco((r) => r + 1)
  }

  async function quitarBloqueo(fila) {
    const seguro = window.confirm(`¿Desbloquear el número ${fila.telefono}?`)
    if (!seguro) return
    setMsgSeguridad(null)
    const { error: err } = await supabase
      .from('telefonos_bloqueados')
      .delete()
      .eq('telefono', fila.telefono)
    setMsgSeguridad(
      err
        ? { tipo: 'error', texto: 'No se pudo desbloquear el número.' }
        : { tipo: 'ok', texto: 'Número desbloqueado ✓' },
    )
    if (!err) setRefresco((r) => r + 1)
  }

  async function guardarLimite(e) {
    e.preventDefault()
    setMsgSeguridad(null)
    const valor = Math.max(1, Number(limiteInput) || 1)
    const { error: err } = await supabase
      .from('configuracion_negocio')
      .update({ limite_turnos_dia_telefono: valor })
      .eq('id', 1)
    setMsgSeguridad(
      err
        ? { tipo: 'error', texto: 'No se pudo guardar el límite.' }
        : { tipo: 'ok', texto: 'Límite actualizado ✓' },
    )
    if (!err) recargar()
  }

  /* ---------- pantallas de acceso ---------- */

  if (acceso.estado === 'sin-sesion') {
    return (
      <div className="panel">
        <div className="panel-login">
          <span className="section-tag">Solo barberos</span>
          <h1 className="section-title">Panel de turnos</h1>
          <p className="panel-texto">
            Ingresá con tu cuenta para ver tus turnos, tus estadísticas y el registro de
            trabajos.
          </p>
          <button className="btn btn-primary" onClick={onCuenta}>
            Ingresar con mi cuenta
          </button>
          <a className="panel-volver" href="#">
            ← Volver a la web
          </a>
        </div>
      </div>
    )
  }

  if (acceso.estado === 'cargando') {
    return (
      <div className="panel">
        <div className="panel-login">
          <p className="panel-vacio">Verificando acceso…</p>
        </div>
      </div>
    )
  }

  if (acceso.estado === 'sin-acceso') {
    return (
      <div className="panel">
        <div className="panel-login">
          <span className="section-tag">Solo barberos</span>
          <h1 className="section-title">Sin acceso</h1>
          <p className="panel-texto">
            La cuenta <strong>{usuario.email}</strong> no está habilitada como barbero.
            Pedile al dueño que la habilite.
          </p>
          <div className="cuenta-acciones">
            <button className="btn btn-outline" onClick={salir}>
              Cerrar sesión
            </button>
          </div>
          <a className="panel-volver" href="#">
            ← Volver a la web
          </a>
        </div>
      </div>
    )
  }

  /* ---------- datos calculados ---------- */

  const visibles = filtro === 'todos' ? turnos : turnos.filter((t) => t.barbero === filtro)

  // pedidos de corte extra: los pendientes (para actuar) y los ya resueltos (historial)
  const solicitudesExtraVisibles =
    filtro === 'todos' ? solicitudesExtra : solicitudesExtra.filter((t) => t.barbero === filtro)
  const extraPendientes = solicitudesExtraVisibles.filter((t) => t.estado === 'solicitud_pendiente')
  const extraResueltas = solicitudesExtraVisibles
    .filter((t) => t.estado !== 'solicitud_pendiente')
    .slice(0, 20)
  const cantidadExtraPendiente = (
    esAdmin ? solicitudesExtra : solicitudesExtra.filter((t) => t.barbero === acceso.barbero)
  ).filter((t) => t.estado === 'solicitud_pendiente').length
  const filasFiltradas =
    filtro === 'todos' ? statsFilas : statsFilas.filter((t) => t.barbero === filtro)
  const membresiasVisibles =
    filtro === 'todos' ? membresiasActivas : membresiasActivas.filter((m) => m.barbero === filtro)
  const conflictosVisibles =
    filtro === 'todos' ? conflictosMembresia : conflictosMembresia.filter((t) => t.barbero === filtro)

  const [semIni, semFin] = rangoSemana(fecha)
  const [semAntIni, semAntFin] = [moverDia(semIni, -7), moverDia(semIni, -1)]
  const mesAntVisible = mesMas(mesVisible, -1)
  const esMesActualVisible = mesVisible === hoy().slice(0, 7)

  const enRango = (t, ini, fin) => t.fecha >= ini && t.fecha <= fin

  const statDia = resumen(visibles)
  const statSemana = resumen(filasFiltradas.filter((t) => enRango(t, semIni, semFin)))
  const statSemanaAnt = resumen(filasFiltradas.filter((t) => enRango(t, semAntIni, semAntFin)))

  // "Los números" del mes que se está mirando (navegable con mesVisible)
  const filasMesFiltradas =
    filtro === 'todos' ? statsMesVisible : statsMesVisible.filter((t) => t.barbero === filtro)
  const statMes = resumen(filasMesFiltradas.filter((t) => t.fecha.slice(0, 7) === mesVisible))
  const statMesAnt = resumen(filasMesFiltradas.filter((t) => t.fecha.slice(0, 7) === mesAntVisible))

  // gráfica: ingresos por día en el rango elegido (7, 14 o 30 días)
  const diasSerie = Array.from({ length: diasGrafica }, (_, i) =>
    moverDia(hoy(), i - (diasGrafica - 1)),
  )
  const serie = diasSerie.map((f) => resumen(filasFiltradas.filter((t) => t.fecha === f)).total)
  const maxSerie = Math.max(...serie, 1)
  const anchoVB = compacto ? 340 : 560
  const slot = anchoVB / diasGrafica
  const barAncho = Math.max(3, Math.round(slot * 0.7))
  // qué mostrar según el espacio disponible
  const conMontos = diasGrafica === 7 || (diasGrafica === 14 && !compacto)
  const cadaCuanto = diasGrafica === 30 ? (compacto ? 5 : 3) : diasGrafica === 14 && compacto ? 2 : 1

  // el mes por barbero (vista del dueño: siempre todos)
  const mesFilas = statsMesVisible.filter((t) => t.fecha.slice(0, 7) === mesVisible)
  const porBarbero = barberos.map((b) => ({
    ...b,
    ...resumen(mesFilas.filter((t) => t.barbero === b.id)),
  })).sort((a, b) => b.total - a.total)
  const maxBarbero = Math.max(...porBarbero.map((b) => b.total), 1)

  // servicios más pedidos del mes
  const conteoServicios = {}
  for (const t of mesFilas) conteoServicios[t.servicio] = (conteoServicios[t.servicio] || 0) + 1
  const topServicios = Object.entries(conteoServicios)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)

  // historial agrupado por día
  const historialVisible =
    esAdmin && filtro !== 'todos' ? historial.filter((t) => t.barbero === filtro) : historial
  const gruposHistorial = []
  for (const t of historialVisible) {
    const ultimo = gruposHistorial[gruposHistorial.length - 1]
    if (!ultimo || ultimo.fecha !== t.fecha) gruposHistorial.push({ fecha: t.fecha, items: [t] })
    else ultimo.items.push(t)
  }

  return (
    <div className="panel">
      <div className="container">
        <div className="panel-barra">
          <a className="panel-volver" href="#">
            ← Volver a la web
          </a>
          <div className="panel-barra-acciones">
            {(push === 'activo' || push === 'inactivo' || push === 'guardando') && (
              <button
                className={push === 'activo' ? 'panel-salir activo' : 'panel-salir'}
                onClick={alternarPush}
                disabled={push === 'guardando'}
              >
                {push === 'guardando'
                  ? 'Un momento…'
                  : push === 'activo'
                    ? compacto
                      ? '🔔 Avisos'
                      : '🔔 Avisos activados'
                    : compacto
                      ? '🔔 Avisarme'
                      : '🔔 Avisarme por turno nuevo'}
              </button>
            )}
            <button className="panel-salir" onClick={salir}>
              Cerrar sesión
            </button>
          </div>
        </div>

        <header className="panel-head">
          <span className="section-tag panel-bienvenida-anim">Panel · 7 Navajas</span>
          <h1 className="panel-bienvenido panel-bienvenida-anim retraso-1">
            Bienvenido,{' '}
            <span ref={nombreRef} className="panel-bienvenido-nombre">
              {nombreBarbero(acceso.barbero)}
            </span>
          </h1>
          <p className="panel-rol panel-bienvenida-anim retraso-2">
            {esAdmin ? 'Dueño · ves todo el negocio' : 'Tus turnos y tus números'}
          </p>
        </header>

        <div className="panel-vistas">
          <button className={vista === 'agenda' ? 'activo' : ''} onClick={() => setVista('agenda')}>
            Agenda de hoy
          </button>
          <button className={vista === 'extra' ? 'activo' : ''} onClick={() => setVista('extra')}>
            Solicitudes extra
            {cantidadExtraPendiente > 0 && (
              <span className="panel-vistas-badge">{cantidadExtraPendiente}</span>
            )}
          </button>
          <button className={vista === 'membresias' ? 'activo' : ''} onClick={() => setVista('membresias')}>
            Membresías
            {conflictosMembresia.length > 0 && (
              <span className="panel-vistas-badge">{conflictosMembresia.length}</span>
            )}
          </button>
          <button className={vista === 'numeros' ? 'activo' : ''} onClick={() => setVista('numeros')}>
            Números
          </button>
          <button className={vista === 'historial' ? 'activo' : ''} onClick={() => setVista('historial')}>
            Historial
          </button>
          {esAdmin && (
            <button className={vista === 'contenido' ? 'activo' : ''} onClick={() => setVista('contenido')}>
              Contenido
            </button>
          )}
          {esAdmin && (
            <button className={vista === 'accesos' ? 'activo' : ''} onClick={() => setVista('accesos')}>
              Accesos
            </button>
          )}
          {esAdmin && (
            <button className={vista === 'seguridad' ? 'activo' : ''} onClick={() => setVista('seguridad')}>
              Seguridad
            </button>
          )}
        </div>

        {esAdmin && ['agenda', 'extra', 'membresias', 'numeros', 'historial'].includes(vista) && (
          <div className="panel-tabs">
            <button className={tab === 'todos' ? 'activo' : ''} onClick={() => setTab('todos')}>
              Todos
            </button>
            {barberos.map((b) => (
              <button
                key={b.id}
                className={tab === b.id ? 'activo' : ''}
                onClick={() => setTab(b.id)}
              >
                {b.apodo || abreviar(b.nombre)}
              </button>
            ))}
          </div>
        )}

        {error && <p className="reserva-msg error">{error}</p>}

        {/* ---------- Agenda ---------- */}
        {vista === 'agenda' && (
        <section className="panel-seccion panel-seccion-agenda">
          <div className="panel-seccion-head">
            <h2 className="panel-sub">{fecha === hoy() ? 'Agenda de hoy' : 'Agenda'}</h2>
            <span className="panel-seccion-nota">
              {fechaLinda(fecha)} · {statDia.cantidad}{' '}
              {statDia.cantidad === 1 ? 'turno' : 'turnos'} · {plata(statDia.total)}
            </span>
          </div>

          <div className="panel-fecha">
            <button className="btn btn-outline btn-small" onClick={() => setFecha(moverDia(fecha, -1))}>
              ‹
            </button>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <button className="btn btn-outline btn-small" onClick={() => setFecha(moverDia(fecha, 1))}>
              ›
            </button>
            <button className="btn btn-outline btn-small" onClick={() => setFecha(hoy())}>
              Hoy
            </button>
          </div>

          {cargando ? (
            <p className="panel-vacio">Cargando turnos…</p>
          ) : visibles.length === 0 ? (
            <p className="panel-vacio">
              No hay turnos {filtro !== 'todos' ? `para ${nombreBarbero(filtro)} ` : ''}este día.
            </p>
          ) : (
            <ul className="panel-lista">
              {visibles.map((t) => {
                const avisoNoAsistio = !t.no_asistio && telefonosNoAsistieron.has(t.cliente_telefono)
                return (
                  <li className={avisoNoAsistio ? 'turno turno-alerta' : 'turno'} key={t.id}>
                    <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                    <div className="turno-datos">
                      <strong>
                        {t.cliente_nombre}
                        {t.es_extra && <span className="turno-estado-badge confirmada">Extra</span>}
                        {t.membresia_id && <span className="turno-estado-badge confirmada">Membresía</span>}
                      </strong>
                      <span>
                        {nombreServicio(t.servicio)} · con {nombreBarbero(t.barbero)}
                      </span>
                      <span className="turno-reservado">Reservó el {reservadoEl(t.created_at)}</span>
                      <TelefonoContacto telefono={t.cliente_telefono} />
                      {avisoNoAsistio && (
                        <span className="turno-alerta-aviso">
                          ⚠ No asistió a su turno anterior
                        </span>
                      )}
                    </div>
                    <span className="turno-precio">{plata(t.precio)}</span>
                    <div className="turno-acciones">
                      <button
                        className="turno-no-asistio"
                        onClick={() => marcarNoAsistio(t, true)}
                        title="Marcar que no vino a este turno"
                      >
                        No asistió
                      </button>
                      <button className="turno-cancelar" onClick={() => cancelar(t)}>
                        Cancelar
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {filtro !== 'todos' && (
            <div className="panel-turno-manual">
              {turnoManualAbierto ? (
                <form className="editor-nuevo" onSubmit={agregarTurnoManual}>
                  <input
                    placeholder="Nombre del cliente"
                    value={turnoManual.cliente_nombre}
                    onChange={(e) =>
                      setTurnoManual((f) => ({ ...f, cliente_nombre: e.target.value }))
                    }
                  />
                  <input
                    type="tel"
                    placeholder="WhatsApp del cliente"
                    value={turnoManual.cliente_telefono}
                    onChange={(e) =>
                      setTurnoManual((f) => ({ ...f, cliente_telefono: e.target.value }))
                    }
                  />
                  <select
                    value={turnoManual.servicio}
                    onChange={(e) => {
                      const s = servicios.find((x) => x.id === e.target.value)
                      setTurnoManual((f) => ({
                        ...f,
                        servicio: e.target.value,
                        precio: s ? String(s.precio) : f.precio,
                      }))
                    }}
                  >
                    <option value="">Servicio…</option>
                    {servicios.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={turnoManual.hora}
                    onChange={(e) => setTurnoManual((f) => ({ ...f, hora: e.target.value }))}
                  />
                  <input
                    type="number"
                    className="editor-precio"
                    placeholder="Precio"
                    value={turnoManual.precio}
                    onChange={(e) => setTurnoManual((f) => ({ ...f, precio: e.target.value }))}
                  />
                  <button type="submit" className="editor-agregar">
                    Agregar turno
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-small"
                    onClick={() => setTurnoManualAbierto(false)}
                  >
                    Cancelar
                  </button>
                </form>
              ) : (
                <button
                  className="btn btn-outline btn-small"
                  onClick={() => setTurnoManualAbierto(true)}
                >
                  + Agregar turno a mano
                </button>
              )}
            </div>
          )}
        </section>
        )}

        {/* ---------- Solicitudes de corte extra ---------- */}
        {vista === 'extra' && (
        <section className="panel-seccion">
          <div className="panel-seccion-head">
            <h2 className="panel-sub">Solicitudes extra</h2>
            <span className="panel-seccion-nota">pedidos fuera del horario normal</span>
          </div>

          {extraPendientes.length === 0 ? (
            <p className="panel-vacio">No hay pedidos de corte extra pendientes.</p>
          ) : (
            <ul className="panel-lista">
              {extraPendientes.map((t) => (
                <li className="turno" key={t.id}>
                  <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                  <div className="turno-datos">
                    <strong>{t.cliente_nombre}</strong>
                    <span>
                      {nombreServicio(t.servicio)} · {fechaLinda(t.fecha)}
                      {esAdmin ? ` · con ${nombreBarbero(t.barbero)}` : ''}
                    </span>
                    <span className="turno-reservado">Reservó el {reservadoEl(t.created_at)}</span>
                    <TelefonoContacto telefono={t.cliente_telefono} />
                  </div>
                  <span className="turno-precio">{plata(t.precio)}</span>
                  <div className="turno-acciones">
                    <button
                      className="turno-confirmar"
                      onClick={() => responderSolicitudExtra(t, 'confirmado')}
                    >
                      Confirmar
                    </button>
                    <button
                      className="turno-cancelar"
                      onClick={() => responderSolicitudExtra(t, 'rechazada')}
                    >
                      Rechazar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h3 className="editor-titulo">Resueltas últimamente</h3>
          {extraResueltas.length === 0 ? (
            <p className="panel-vacio">Todavía no hay pedidos resueltos.</p>
          ) : (
            <ul className="panel-lista">
              {extraResueltas.map((t) => (
                <li className="turno" key={t.id}>
                  <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                  <div className="turno-datos">
                    <strong>{t.cliente_nombre}</strong>
                    <span>
                      {nombreServicio(t.servicio)} · {fechaLinda(t.fecha)}
                      {esAdmin ? ` · con ${nombreBarbero(t.barbero)}` : ''}
                    </span>
                    <span className="turno-reservado">Reservó el {reservadoEl(t.created_at)}</span>
                    <span
                      className={`turno-estado-badge ${
                        t.estado === 'confirmado'
                          ? 'confirmada'
                          : t.estado === 'rechazada'
                            ? 'rechazada'
                            : 'vencida'
                      }`}
                    >
                      {t.estado === 'confirmado'
                        ? 'Confirmado'
                        : t.estado === 'rechazada'
                          ? 'Rechazado'
                          : 'Venció sin respuesta'}
                    </span>
                  </div>
                  <span className="turno-precio">{plata(t.precio)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {/* ---------- Membresías ---------- */}
        {vista === 'membresias' && (
        <section className="panel-seccion">
          <div className="panel-seccion-head">
            <h2 className="panel-sub">Membresías</h2>
            <span className="panel-seccion-nota">pagos mensuales con horario fijo</span>
          </div>

          {conflictosVisibles.length > 0 && (
            <>
              <h3 className="editor-titulo">⚠ Para reubicar</h3>
              <p className="panel-vacio">
                El horario fijo de una membresía chocó con un turno ya confirmado. Coordiná con
                el cliente de la membresía otro horario para ese día.
              </p>
              <ul className="panel-lista">
                {conflictosVisibles.map((t) => (
                  <li className="turno turno-alerta" key={t.id}>
                    <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                    <div className="turno-datos">
                      <strong>{t.cliente_nombre}</strong>
                      <span>
                        {nombreServicio(t.servicio)} · {fechaLinda(t.fecha)}
                        {esAdmin ? ` · con ${nombreBarbero(t.barbero)}` : ''}
                      </span>
                      <TelefonoContacto telefono={t.cliente_telefono} />
                    </div>
                    <button className="turno-cancelar" onClick={() => resolverConflicto(t)}>
                      Marcar resuelto
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 className="editor-titulo">Activas</h3>
          {membresiasVisibles.length === 0 ? (
            <p className="panel-vacio">
              No hay membresías activas {filtro !== 'todos' ? `para ${nombreBarbero(filtro)} ` : ''}
              todavía.
            </p>
          ) : (
            <ul className="panel-lista">
              {membresiasVisibles.map((m) => (
                <li className="turno" key={m.id}>
                  <span className="turno-hora">{m.hora.slice(0, 5)}</span>
                  <div className="turno-datos">
                    <strong>{m.cliente_nombre}</strong>
                    <span>
                      {nombreServicio(m.servicio)} · todos los{' '}
                      {['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][m.dia_semana]}
                      {esAdmin ? ` · con ${nombreBarbero(m.barbero)}` : ''}
                    </span>
                    <TelefonoContacto telefono={m.cliente_telefono} />
                  </div>
                  <span className="turno-precio">{plata(m.precio_mensual)}/mes</span>
                  <button className="turno-cancelar" onClick={() => cancelarMembresiaAdmin(m)}>
                    Cancelar membresía
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        )}

        {/* ---------- Los números ---------- */}
        {vista === 'numeros' && (
        <section className="panel-seccion">
          <div className="panel-seccion-head">
            <h2 className="panel-sub">Los números</h2>
            <span className="panel-seccion-nota">
              {filtro === 'todos' ? 'Toda la barbería' : nombreBarbero(filtro)}
            </span>
          </div>
          <div className="panel-stats">
            <div className="resumen-numeros">
              <div className="resumen-seg">
                <span className="stat-label">Día</span>
                <strong>{plata(statDia.total)}</strong>
                <span className="stat-detalle">
                  {statDia.cantidad} {statDia.cantidad === 1 ? 'turno' : 'turnos'}
                </span>
              </div>
              <div className="resumen-seg">
                <span className="stat-label">Semana</span>
                <strong>{plata(statSemana.total)}</strong>
                <span className="stat-detalle">
                  {statSemana.cantidad} {statSemana.cantidad === 1 ? 'turno' : 'turnos'}
                </span>
              </div>
              <div className="resumen-seg">
                <div className="resumen-mes-nav">
                  <button
                    type="button"
                    className="mes-nav-btn"
                    onClick={() => setMesVisible((m) => mesMas(m, -1))}
                    aria-label="Mes anterior"
                  >
                    ‹
                  </button>
                  <span className="stat-label">{mesLindo(mesVisible).split(' ')[0].slice(0, 3)}</span>
                  <button
                    type="button"
                    className="mes-nav-btn"
                    disabled={esMesActualVisible}
                    onClick={() => setMesVisible((m) => mesMas(m, 1))}
                    aria-label="Mes siguiente"
                  >
                    ›
                  </button>
                </div>
                <strong>{plata(statMes.total)}</strong>
                <span className="stat-detalle">
                  {statMes.cantidad} {statMes.cantidad === 1 ? 'turno' : 'turnos'}
                </span>
              </div>
            </div>
            {!esMesActualVisible && (
              <button
                type="button"
                className="mes-nav-hoy resumen-volver"
                onClick={() => setMesVisible(hoy().slice(0, 7))}
              >
                volver al mes actual
              </button>
            )}
          </div>

          <div className="tabla-marco comparativa">
            <button
              className="comp-toggle"
              onClick={() => setCompAbierta((a) => !a)}
              aria-expanded={compAbierta}
            >
              <span>Cómo venís contra el período anterior</span>
              <svg
                className={compAbierta ? 'chevron girado' : 'chevron'}
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <div className={compAbierta ? 'comp-despliegue abierto' : 'comp-despliegue'}>
              <div className="comp-inner">
                <div className="comp-fila">
                  <span className="comp-nombre">Semana</span>
                  <span className="comp-valores">
                    {plata(statSemanaAnt.total)} → <strong>{plata(statSemana.total)}</strong>
                  </span>
                  <Delta valor={variacion(statSemana.total, statSemanaAnt.total)} />
                </div>
                <div className="comp-fila">
                  <span className="comp-nombre">Mes</span>
                  <span className="comp-valores">
                    {plata(statMesAnt.total)} → <strong>{plata(statMes.total)}</strong>
                  </span>
                  <Delta valor={variacion(statMes.total, statMesAnt.total)} />
                </div>
              </div>
            </div>
          </div>

          {esAdmin && (
            <>
              <div className="grafica-marco">
                <div className="grafica-titulo">
                  <span>Ingresos · últimos {diasGrafica} días</span>
                  <strong>{plata(serie.reduce((a, b) => a + b, 0))}</strong>
                </div>
                <div className="grafica-rangos">
                  {[7, 14, 30].map((n) => (
                    <button
                      key={n}
                      className={diasGrafica === n ? 'activo' : ''}
                      onClick={() => setDiasGrafica(n)}
                    >
                      {n} días
                    </button>
                  ))}
                </div>
                <svg
                  className="grafica"
                  viewBox={`0 0 ${anchoVB} 175`}
                  role="img"
                  aria-label={`Ingresos de los últimos ${diasGrafica} días`}
                >
                  <line x1="0" y1="142" x2={anchoVB} y2="142" stroke="rgba(201,162,74,0.25)" strokeWidth="1" />
                  {serie.map((v, i) => {
                    const alto = Math.round((v / maxSerie) * 100)
                    const x = Math.round(i * slot + (slot - barAncho) / 2)
                    const centro = Math.round(i * slot + slot / 2)
                    const esHoy = diasSerie[i] === hoy()
                    const d = new Date(diasSerie[i] + 'T12:00:00')
                    const conLetra = diasGrafica <= 14 && !(diasGrafica === 14 && compacto)
                    const conFecha = i % cadaCuanto === 0 || esHoy
                    return (
                      <g key={diasSerie[i]}>
                        {v > 0 && conMontos && (
                          <text
                            x={centro}
                            y={136 - alto}
                            textAnchor="middle"
                            fontSize={compacto ? 10 : 9.5}
                            fill="#e3c57e"
                          >
                            {v.toLocaleString('es-UY')}
                          </text>
                        )}
                        <rect
                          x={x}
                          y={142 - Math.max(alto, v > 0 ? 4 : 0)}
                          width={barAncho}
                          height={Math.max(alto, v > 0 ? 4 : 0)}
                          rx="3"
                          fill={esHoy ? '#e3c57e' : '#c9a24a'}
                          opacity={v > 0 ? 0.95 : 0}
                        />
                        {v === 0 && (
                          <rect x={x} y={140} width={barAncho} height={2} rx="1" fill="rgba(201,162,74,0.18)" />
                        )}
                        {conLetra && (
                          <text
                            x={centro}
                            y={158}
                            textAnchor="middle"
                            fontSize={compacto ? 10 : 9.5}
                            fontWeight={esHoy ? '700' : '400'}
                            fill={esHoy ? '#e3c57e' : '#b8b1a3'}
                          >
                            {LETRA_DIA[d.getDay()]}
                          </text>
                        )}
                        {conFecha && (
                          <text
                            x={centro}
                            y={conLetra ? 169 : 158}
                            textAnchor="middle"
                            fontSize={compacto ? 9.5 : 9}
                            fontWeight={esHoy ? '700' : '400'}
                            fill={esHoy ? '#e3c57e' : '#8a857b'}
                          >
                            {diasSerie[i].slice(8, 10)}
                          </text>
                        )}
                      </g>
                    )
                  })}
                </svg>
              </div>

              <div className="admin-grid">
                <div className="tabla-marco">
                  <h3>
                    {esMesActualVisible ? 'El mes por barbero' : `Por barbero · ${mesLindo(mesVisible)}`}
                  </h3>
                  {porBarbero.map((b) => (
                    <div className="fila-barbero" key={b.id}>
                      <div className="fila-barbero-texto">
                        <span>{b.apodo || b.nombre}</span>
                        <strong>{plata(b.total)}</strong>
                      </div>
                      <div className="barra-pista">
                        <div className="barra" style={{ width: `${Math.round((b.total / maxBarbero) * 100)}%` }} />
                      </div>
                      <span className="fila-barbero-detalle">
                        {b.cantidad} {b.cantidad === 1 ? 'turno' : 'turnos'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="tabla-marco">
                  <h3>
                    {esMesActualVisible
                      ? 'Servicios más pedidos del mes'
                      : `Servicios más pedidos · ${mesLindo(mesVisible)}`}
                  </h3>
                  {topServicios.length === 0 ? (
                    <p className="panel-vacio">Todavía no hay turnos ese mes.</p>
                  ) : (
                    <table className="tabla-mes">
                      <tbody>
                        {topServicios.map(([id, n]) => (
                          <tr key={id}>
                            <td>{nombreServicio(id)}</td>
                            <td className="tabla-total">×{n}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
        )}

        {/* ---------- Registro de trabajos ---------- */}
        {vista === 'historial' && (
        <section className="panel-seccion">
          <div className="panel-seccion-head">
            <h2 className="panel-sub">
              {esAdmin ? 'Registro de trabajos' : 'Tus trabajos realizados'}
            </h2>
            <span className="panel-seccion-nota">últimos {historialVisible.length}</span>
          </div>

          <button
            className="servicios-toggle"
            onClick={() => setHistorialAbierto((a) => !a)}
            aria-expanded={historialAbierto}
          >
            <span>{historialAbierto ? 'Ocultar el registro' : 'Ver registro de trabajos'}</span>
            <svg
              className={historialAbierto ? 'chevron girado' : 'chevron'}
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          <div className={historialAbierto ? 'servicios-despliegue abierto' : 'servicios-despliegue'}>
            <div className="servicios-inner">
              {gruposHistorial.length === 0 ? (
                <p className="panel-vacio">Todavía no hay trabajos registrados.</p>
              ) : (
                gruposHistorial.map((g) => (
                  <div className="hist-grupo" key={g.fecha}>
                    <h3 className="hist-fecha">{fechaLinda(g.fecha)}</h3>
                    <ul className="panel-lista">
                      {g.items.map((t) => (
                        <li className={t.no_asistio ? 'turno historial no-asistio' : 'turno historial'} key={t.id}>
                          <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                          <div className="turno-datos">
                            <strong>{t.cliente_nombre}</strong>
                            <span>
                              {nombreServicio(t.servicio)}
                              {esAdmin ? ` · ${nombreBarbero(t.barbero)}` : ''}
                            </span>
                            <span className="turno-reservado">Reservó el {reservadoEl(t.created_at)}</span>
                            {t.no_asistio && <span className="turno-no-asistio-badge">No asistió</span>}
                          </div>
                          <span className="turno-precio">{plata(t.precio)}</span>
                          <button
                            className={t.no_asistio ? 'turno-no-asistio activo' : 'turno-no-asistio'}
                            onClick={() => marcarNoAsistio(t, !t.no_asistio)}
                          >
                            {t.no_asistio ? 'Sí asistió' : 'No asistió'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
        )}

        {/* ---------- Editar contenido (solo dueño) ---------- */}
        {esAdmin && vista === 'contenido' && (
          <section className="panel-seccion">
            <div className="panel-seccion-head">
              <h2 className="panel-sub">Editar contenido</h2>
              <span className="panel-seccion-nota">servicios, precios y fotos</span>
            </div>
            <button
              className="servicios-toggle"
              onClick={() => setContenidoAbierto((a) => !a)}
              aria-expanded={contenidoAbierto}
            >
              <span>{contenidoAbierto ? 'Cerrar el editor' : 'Abrir el editor'}</span>
              <svg
                className={contenidoAbierto ? 'chevron girado' : 'chevron'}
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {contenidoAbierto && (
              <div className="editor">
                {msgContenido && (
                  <p className={`reserva-msg ${msgContenido.tipo}`}>{msgContenido.texto}</p>
                )}

                <h3 className="editor-titulo">Corte extra fuera de horario</h3>
                <label className="acceso-checkbox">
                  <input type="checkbox" checked={Boolean(extraActivo)} onChange={alternarExtraActivo} />
                  Activar los horarios extra en la web (si está destildado, nadie los ve ni puede
                  pedirlos, aunque el servicio esté habilitado más abajo)
                </label>
                <form className="editor-nuevo" onSubmit={guardarRecargoExtra}>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    className="editor-precio"
                    value={recargoExtraInput}
                    onChange={(e) => setRecargoExtraInput(e.target.value)}
                    aria-label="Recargo de corte extra en porcentaje"
                  />
                  <span className="editor-ayuda">% de recargo sobre el precio normal</span>
                  <button type="submit" className="editor-agregar">
                    Guardar recargo
                  </button>
                </form>

                <h3 className="editor-titulo">Servicios</h3>
                <div className="editor-lista">
                  {servicios.map((s) => (
                    <div className="editor-fila" key={s.id}>
                      <img className="editor-thumb" src={fotoServicio(s)} alt="" />
                      <div className="editor-campos">
                        <input
                          value={valorDe(s, 'nombre')}
                          onChange={(e) => editar(s.id, 'nombre', e.target.value)}
                          aria-label="Nombre del servicio"
                        />
                        <div className="editor-linea2">
                          <input
                            type="number"
                            className="editor-precio"
                            value={valorDe(s, 'precio')}
                            onChange={(e) => editar(s.id, 'precio', e.target.value)}
                            aria-label="Precio"
                          />
                          <input
                            placeholder="Nota (opcional)"
                            value={valorDe(s, 'nota')}
                            onChange={(e) => editar(s.id, 'nota', e.target.value)}
                            aria-label="Nota"
                          />
                        </div>
                        <label className="acceso-checkbox">
                          <input
                            type="checkbox"
                            checked={Boolean(valorDe(s, 'disponible_extra'))}
                            onChange={(e) => editar(s.id, 'disponible_extra', e.target.checked)}
                          />
                          Se puede pedir como corte extra
                        </label>
                        <div className="editor-linea2">
                          <input
                            type="number"
                            className="editor-precio"
                            placeholder="Sin membresía"
                            value={valorDe(s, 'precio_mensual')}
                            onChange={(e) => editar(s.id, 'precio_mensual', e.target.value)}
                            aria-label="Precio mensual de membresía"
                          />
                          <span className="editor-ayuda">
                            $ por mes si tiene membresía (vacío = no se ofrece membresía)
                          </span>
                        </div>
                      </div>
                      <div className="editor-acciones">
                        <label className="editor-foto-btn">
                          {subiendo === 'servicios' + s.id ? 'Subiendo…' : 'Foto'}
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => subirFoto('servicios', s.id, e.target.files[0])}
                          />
                        </label>
                        <button
                          className="editor-guardar"
                          onClick={() =>
                            guardarFila('servicios', s, [
                              'nombre',
                              'precio',
                              'nota',
                              'disponible_extra',
                              'precio_mensual',
                            ])
                          }
                        >
                          Guardar
                        </button>
                        <button
                          className="editor-eliminar"
                          onClick={() => eliminarFila('servicios', s, s.nombre)}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form className="editor-nuevo" onSubmit={agregarServicio}>
                  <input
                    placeholder="Nombre del servicio nuevo"
                    value={nuevoServicio.nombre}
                    onChange={(e) => setNuevoServicio((f) => ({ ...f, nombre: e.target.value }))}
                  />
                  <input
                    type="number"
                    placeholder="Precio"
                    className="editor-precio"
                    value={nuevoServicio.precio}
                    onChange={(e) => setNuevoServicio((f) => ({ ...f, precio: e.target.value }))}
                  />
                  <input
                    placeholder="Nota (opcional)"
                    value={nuevoServicio.nota}
                    onChange={(e) => setNuevoServicio((f) => ({ ...f, nota: e.target.value }))}
                  />
                  <button type="submit" className="editor-agregar">
                    + Agregar servicio
                  </button>
                </form>

                <h3 className="editor-titulo">Barberos</h3>
                <div className="editor-lista">
                  {barberos.map((b) => (
                    <div className="editor-fila" key={b.id}>
                      {b.foto_url ? (
                        <img className="editor-thumb redonda" src={b.foto_url} alt="" />
                      ) : (
                        <span className="editor-thumb redonda editor-iniciales">
                          {iniciales(b.nombre)}
                        </span>
                      )}
                      <div className="editor-campos">
                        <input
                          value={valorDe(b, 'nombre')}
                          onChange={(e) => editar(b.id, 'nombre', e.target.value)}
                          aria-label="Nombre del barbero"
                        />
                        <div className="editor-linea2">
                          <input
                            placeholder="Apodo (opcional)"
                            value={valorDe(b, 'apodo')}
                            onChange={(e) => editar(b.id, 'apodo', e.target.value)}
                            aria-label="Apodo"
                          />
                          <input
                            type="email"
                            placeholder="Mail para entrar al panel"
                            value={emailDe(b)}
                            onChange={(e) => editar(b.id, 'email', e.target.value)}
                            aria-label="Mail de acceso al panel"
                          />
                          <input
                            type="tel"
                            placeholder="WhatsApp (ej. 099123456)"
                            value={valorDe(b, 'whatsapp')}
                            onChange={(e) => editar(b.id, 'whatsapp', e.target.value)}
                            aria-label="WhatsApp del barbero"
                          />
                        </div>
                        <label className="editor-checkbox">
                          <input
                            type="checkbox"
                            checked={Boolean(valorDe(b, 'reserva_whatsapp'))}
                            onChange={(e) => editar(b.id, 'reserva_whatsapp', e.target.checked)}
                          />
                          Arma su agenda por WhatsApp (no se reserva en la web con él)
                        </label>
                      </div>
                      <div className="editor-acciones">
                        <label className="editor-foto-btn">
                          {subiendo === 'barberos' + b.id ? 'Subiendo…' : 'Foto'}
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => subirFoto('barberos', b.id, e.target.files[0])}
                          />
                        </label>
                        <button
                          className="editor-guardar"
                          onClick={() => guardarBarbero(b)}
                        >
                          Guardar
                        </button>
                        <button
                          className="editor-eliminar"
                          onClick={() => eliminarFila('barberos', b, b.nombre)}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form className="editor-nuevo" onSubmit={agregarBarbero}>
                  <input
                    placeholder="Nombre del barbero nuevo"
                    value={nuevoBarbero.nombre}
                    onChange={(e) => setNuevoBarbero((f) => ({ ...f, nombre: e.target.value }))}
                  />
                  <input
                    placeholder="Apodo (opcional)"
                    value={nuevoBarbero.apodo}
                    onChange={(e) => setNuevoBarbero((f) => ({ ...f, apodo: e.target.value }))}
                  />
                  <input
                    type="email"
                    placeholder="Mail para entrar al panel (opcional)"
                    value={nuevoBarbero.email}
                    onChange={(e) => setNuevoBarbero((f) => ({ ...f, email: e.target.value }))}
                  />
                  <button type="submit" className="editor-agregar">
                    + Agregar barbero
                  </button>
                </form>

                <h3 className="editor-titulo">Galería de trabajos</h3>
                <div className="galeria-editor">
                  {galeria.map((g) => (
                    <div className="galeria-editor-item" key={g.id}>
                      <img src={g.foto_url} alt={g.alt || ''} loading="lazy" />
                      <div className="galeria-editor-acciones">
                        <label className="editor-foto-btn">
                          {subiendo === 'galeria' + g.id ? 'Subiendo…' : 'Cambiar'}
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => cambiarFotoGaleria(g, e.target.files[0])}
                          />
                        </label>
                        <button
                          className="editor-eliminar"
                          onClick={() => eliminarFotoGaleria(g)}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                  <label className="galeria-editor-nueva">
                    {subiendo === 'galeria-nueva' ? (
                      'Subiendo…'
                    ) : (
                      <>
                        <span className="galeria-editor-mas">+</span>
                        <span>Agregar foto</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => agregarFotoGaleria(e.target.files[0])}
                    />
                  </label>
                </div>

                <p className="editor-nota">
                  Las fotos se comprimen solas al subirlas, así que no importa si el archivo
                  original pesa mucho. Si alguna foto se subió hace tiempo y pesa varios MB,
                  conviene volver a subirla (el mismo archivo sirve) para que quede liviana.
                </p>
                <p className="editor-nota">
                  Los cambios se ven al instante en la web. Las fotos ideales: cuadradas o
                  verticales, de menos de 2&nbsp;MB. Eliminar un servicio o barbero no borra los
                  turnos que ya tiene reservados. Si a un barbero le ponés su mail, cuando él se
                  cree la cuenta con ese mail ya va a poder entrar al panel. Un servicio solo
                  aparece para pedir como corte extra si le tildás "Se puede pedir como corte
                  extra".
                </p>
              </div>
            )}
          </section>
        )}

        {/* ---------- Bloqueo de teléfonos y límite de reservas (solo dueño) ---------- */}
        {esAdmin && vista === 'seguridad' && (
          <section className="panel-seccion">
            <div className="panel-seccion-head">
              <h2 className="panel-sub">Teléfonos bloqueados</h2>
              <span className="panel-seccion-nota">no pueden reservar ni crear membresías</span>
            </div>

            {msgSeguridad && <p className={`reserva-msg ${msgSeguridad.tipo}`}>{msgSeguridad.texto}</p>}

            {telefonosBloqueados.length === 0 ? (
              <p className="panel-vacio">No hay números bloqueados.</p>
            ) : (
              <div className="editor-lista">
                {telefonosBloqueados.map((t) => (
                  <div className="acceso-fila" key={t.telefono}>
                    <div className="acceso-datos">
                      <strong>{t.telefono}</strong>
                      <span>{t.motivo || 'Sin motivo anotado'}</span>
                    </div>
                    <button className="editor-eliminar" onClick={() => quitarBloqueo(t)}>
                      Desbloquear
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form className="editor-nuevo acceso-nuevo" onSubmit={agregarBloqueo}>
              <input
                type="tel"
                placeholder="Teléfono a bloquear"
                value={nuevoBloqueo.telefono}
                onChange={(e) => setNuevoBloqueo((f) => ({ ...f, telefono: e.target.value }))}
              />
              <input
                type="text"
                placeholder="Motivo (opcional)"
                value={nuevoBloqueo.motivo}
                onChange={(e) => setNuevoBloqueo((f) => ({ ...f, motivo: e.target.value }))}
              />
              <button type="submit" className="editor-agregar">
                + Bloquear
              </button>
            </form>

            <p className="editor-nota">
              Escribí el número tal cual lo escriben tus clientes al reservar (con o sin el 0 y
              los espacios no importan). Una vez bloqueado, ese número no puede reservar ni crear
              una membresía nueva: le va a aparecer un aviso pidiéndole que se comunique con la
              barbería. No afecta los turnos que ya tenía reservados antes de bloquearlo; esos los
              podés borrar vos desde la agenda si hace falta.
            </p>

            <div className="panel-seccion-head" style={{ marginTop: '1.6rem' }}>
              <h2 className="panel-sub">Límite de turnos por teléfono</h2>
            </div>
            <form className="reserva-form" onSubmit={guardarLimite}>
              <div className="campo">
                <label htmlFor="limite-turnos">Turnos nuevos que admite un mismo número en 24hs</label>
                <input
                  id="limite-turnos"
                  type="number"
                  min="1"
                  value={limiteInput}
                  onChange={(e) => setLimiteInput(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                Guardar límite
              </button>
            </form>
            <p className="editor-nota">
              Si alguien intenta crear más turnos que este número en un día con el mismo
              teléfono, se le rechaza automáticamente (para frenar reservas fantasma en cadena).
              Dejalo alto si tus clientes suelen reservar varios turnos de una sola vez para su
              grupo de amigos.
            </p>
          </section>
        )}

        {/* ---------- Accesos al panel (solo dueño) ---------- */}
        {esAdmin && vista === 'accesos' && (
          <section className="panel-seccion">
            <div className="panel-seccion-head">
              <h2 className="panel-sub">Accesos al panel</h2>
              <span className="panel-seccion-nota">quién puede entrar</span>
            </div>

            {msgAccesos && <p className={`reserva-msg ${msgAccesos.tipo}`}>{msgAccesos.texto}</p>}

            {accesos.length === 0 ? (
              <p className="panel-vacio">Cargando accesos…</p>
            ) : (
              <div className="editor-lista">
                {accesos.map((a) => (
                  <div className="acceso-fila" key={a.email}>
                    <div className="acceso-datos">
                      <strong>{a.email}</strong>
                      <span>
                        {nombreBarbero(a.barbero)} · {a.es_admin ? 'Dueño (ve todo el negocio)' : 'Barbero'}
                      </span>
                    </div>
                    <button className="editor-eliminar" onClick={() => quitarAcceso(a)}>
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form className="editor-nuevo acceso-nuevo" onSubmit={agregarAcceso}>
              <input
                type="email"
                placeholder="Correo de la cuenta"
                value={nuevoAcceso.email}
                onChange={(e) => setNuevoAcceso((f) => ({ ...f, email: e.target.value }))}
              />
              <select
                value={nuevoAcceso.barbero}
                onChange={(e) => setNuevoAcceso((f) => ({ ...f, barbero: e.target.value }))}
              >
                <option value="">Es el/la…</option>
                {barberos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                  </option>
                ))}
              </select>
              <label className="acceso-checkbox">
                <input
                  type="checkbox"
                  checked={nuevoAcceso.esAdmin}
                  onChange={(e) => setNuevoAcceso((f) => ({ ...f, esAdmin: e.target.checked }))}
                />
                Es el dueño (ve todo el negocio)
              </label>
              <button type="submit" className="editor-agregar">
                + Dar acceso
              </button>
            </form>

            <p className="editor-nota">
              La persona tiene que crearse una cuenta en la web con este mismo correo (con
              contraseña o con Google) para poder entrar.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}
