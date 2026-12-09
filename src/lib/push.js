import { supabase } from './supabase'

// par de claves VAPID regenerado (el anterior nunca tuvo su mitad privada
// cargada como secreto de las Edge Functions, así que el push nunca había
// funcionado); esta clave pública tiene que coincidir con VAPID_PRIVATE_KEY
// configurada del lado del servidor
export const VAPID_PUBLIC_KEY =
  'BAAq0SrV7lDHrjnqosfQzDNHZCig0i3rJ0L6F2ICrpmyO9tlG9luEimu8v3IbnTB8KZqjK4y6jiA2BjKzRfT_To'

export const pushDisponible = () =>
  'serviceWorker' in navigator && 'PushManager' in window

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const base64Seguro = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const bruto = window.atob(base64Seguro)
  return Uint8Array.from([...bruto].map((c) => c.charCodeAt(0)))
}

export async function suscripcionActual() {
  if (!pushDisponible()) return null
  const registro = await navigator.serviceWorker.register('/sw.js')
  return registro.pushManager.getSubscription()
}

// Pide permiso, se suscribe y guarda la suscripción vinculada a ese email
export async function activarPush(email) {
  await navigator.serviceWorker.register('/sw.js')
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('Permiso de notificaciones denegado.')

  // esperar a que el service worker esté activo: si se acaba de registrar
  // (primera vez), suscribirse antes de tiempo falla con "no active Service Worker"
  const registro = await navigator.serviceWorker.ready
  let sub = await registro.pushManager.getSubscription()
  if (!sub) {
    sub = await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }

  const json = sub.toJSON()
  const { error } = await supabase.from('push_subscripciones').upsert(
    {
      email,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
  return sub
}

export async function desactivarPush() {
  const sub = await suscripcionActual()
  if (!sub) return
  await supabase.from('push_subscripciones').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

// Recordatorio de un turno puntual: no hace falta cuenta, la suscripción
// queda ligada al turno (no a un email). Un cron en la base le avisa al
// cliente unas horas antes, con una notificación push.
export async function activarRecordatorioTurno(turnoId) {
  await navigator.serviceWorker.register('/sw.js')
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('Permiso de notificaciones denegado.')

  // esperar a que el service worker esté activo: si se acaba de registrar
  // (primera vez, justo después de reservar), suscribirse antes de tiempo
  // falla con "no active Service Worker"
  const registro = await navigator.serviceWorker.ready
  let sub = await registro.pushManager.getSubscription()
  if (!sub) {
    sub = await registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    })
  }

  const json = sub.toJSON()
  const { error } = await supabase.from('turno_push_subscripciones').upsert(
    {
      turno_id: turnoId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
}
