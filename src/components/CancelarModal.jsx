import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCatalogo } from '../lib/catalogo'
import { NOMBRES_DIA } from '../data/negocio'

// fecha local (no UTC, que cambia de día a las 21:00 de Uruguay)
const hoy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const soloDigitos = (t) => t.replace(/\D/g, '')

function fechaLinda(fechaStr) {
  return new Date(fechaStr + 'T12:00:00').toLocaleDateString('es-UY', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

// estado de un pedido de corte extra (los turnos normales son siempre "confirmado")
function estadoExtra(t) {
  if (!t.es_extra) return null
  if (t.estado === 'solicitud_pendiente') return { texto: 'Pendiente de confirmación', clase: 'pendiente' }
  if (t.estado === 'rechazada') return { texto: 'No se pudo confirmar', clase: 'rechazada' }
  if (t.estado === 'vencida') return { texto: 'Venció sin respuesta', clase: 'vencida' }
  return { texto: 'Corte extra confirmado', clase: 'confirmada' }
}

export default function CancelarModal({ abierto, usuario, onCerrar }) {
  const { servicios, barberos } = useCatalogo()
  const nombreServicio = (id) => servicios.find((s) => s.id === id)?.nombre || id
  const nombreBarbero = (id) => {
    const b = barberos.find((x) => x.id === id)
    return b ? b.apodo || b.nombre : id
  }
  const [telefono, setTelefono] = useState('')
  const [turnos, setTurnos] = useState(null) // null = todavía no se buscó
  const [membresias, setMembresias] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    if (!abierto) return
    // con sesión iniciada, el teléfono viene solo de la cuenta
    setTelefono(usuario?.user_metadata?.telefono || '')
    setTurnos(null)
    setMembresias([])
    setMsg(null)
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [abierto, usuario, onCerrar])

  if (!abierto) return null

  async function buscar(e) {
    e.preventDefault()
    setMsg(null)
    setBuscando(true)
    const [{ data, error }, { data: dataMembresias }] = await Promise.all([
      supabase.rpc('turnos_por_telefono', { p_telefono: soloDigitos(telefono), p_desde: hoy() }),
      supabase.rpc('membresias_por_telefono', { p_telefono: soloDigitos(telefono) }),
    ])
    setBuscando(false)
    if (error) {
      setMsg({ tipo: 'error', texto: 'No pudimos buscar tus turnos. Probá de nuevo.' })
      return
    }
    setTurnos(data || [])
    setMembresias(dataMembresias || [])
  }

  async function cancelarMembresia(m) {
    const seguro = window.confirm(
      `¿Cancelar tu membresía de los ${NOMBRES_DIA[m.dia_semana]} a las ${m.hora.slice(0, 5)}? Se van a liberar los turnos ya reservados de las próximas semanas.`,
    )
    if (!seguro) return
    const { data: cancelada, error } = await supabase.rpc('membresia_cancelar', {
      p_id: m.id,
      p_telefono: soloDigitos(telefono),
    })
    if (error || !cancelada) {
      setMsg({ tipo: 'error', texto: 'No se pudo cancelar la membresía. Probá de nuevo.' })
      return
    }
    setMembresias((lista) => lista.filter((x) => x.id !== m.id))
    setMsg({ tipo: 'ok', texto: 'Membresía cancelada. Los horarios quedaron libres.' })
  }

  async function cancelar(t) {
    const codigo = window.prompt(
      `Para cancelar el turno del ${fechaLinda(t.fecha)} a las ${t.hora.slice(0, 5)}, ingresá el código de 4 dígitos que te dimos al reservarlo:`,
    )
    if (!codigo) return
    const { data: cancelado, error } = await supabase.rpc('turnos_cancelar', {
      p_id: t.id,
      p_telefono: soloDigitos(telefono),
      p_codigo: codigo.trim(),
    })
    if (error || !cancelado) {
      setMsg({
        tipo: 'error',
        texto: 'No se pudo cancelar: revisá el código. Si no lo tenés, escribinos por Instagram.',
      })
      return
    }
    setTurnos((lista) => lista.filter((x) => x.id !== t.id))
    setMsg({ tipo: 'ok', texto: 'Turno cancelado. El horario quedó libre, ¡gracias por avisar!' })
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="Cancelar un turno">
        <button className="modal-close" onClick={onCerrar} aria-label="Cerrar">
          ×
        </button>
        <span className="section-tag">¿No podés venir?</span>
        <h2 className="section-title">Cancelar un turno</h2>
        <p className="paso-nota">
          Acá también podés ver si tu pedido de corte extra ya fue confirmado.
        </p>
        <form className="reserva-form" onSubmit={buscar}>
          <div className="campo">
            <label htmlFor="c-telefono">Teléfono con el que reservaste</label>
            <input
              id="c-telefono"
              type="tel"
              required
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="099 123 456"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={buscando}>
            {buscando ? 'Buscando…' : 'Buscar mis turnos'}
          </button>
        </form>

        {msg && <p className={`reserva-msg ${msg.tipo}`}>{msg.texto}</p>}

        {membresias.length > 0 && (
          <div className="membresias-lista">
            <h3 className="editor-titulo">Tu membresía</h3>
            {membresias.map((m) => (
              <div className="turno membresia-fila" key={m.id}>
                <div className="turno-datos">
                  <strong>
                    Todos los {NOMBRES_DIA[m.dia_semana]} a las {m.hora.slice(0, 5)}
                  </strong>
                  <span>{nombreServicio(m.servicio)} · con {nombreBarbero(m.barbero)}</span>
                </div>
                <button className="turno-cancelar" onClick={() => cancelarMembresia(m)}>
                  Cancelar membresía
                </button>
              </div>
            ))}
          </div>
        )}

        {turnos && turnos.length === 0 && !msg && (
          <p className="cancelar-vacio">
            No encontramos turnos próximos con ese teléfono. Fijate de escribirlo igual que
            cuando reservaste.
          </p>
        )}

        {turnos && turnos.length > 0 && (
          <ul className="cancelar-lista">
            {turnos.map((t) => {
              const estadoInfo = estadoExtra(t)
              const sePuedeCancelar = t.estado === 'confirmado' || t.estado === 'solicitud_pendiente'
              return (
                <li className="turno" key={t.id}>
                  <span className="turno-hora">{t.hora.slice(0, 5)}</span>
                  <div className="turno-datos">
                    <strong>{fechaLinda(t.fecha)}</strong>
                    <span>
                      {nombreServicio(t.servicio)} · con {nombreBarbero(t.barbero)}
                    </span>
                    {estadoInfo && (
                      <span className={`turno-estado-badge ${estadoInfo.clase}`}>{estadoInfo.texto}</span>
                    )}
                  </div>
                  {sePuedeCancelar && (
                    <button className="turno-cancelar" onClick={() => cancelar(t)}>
                      Cancelar
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
