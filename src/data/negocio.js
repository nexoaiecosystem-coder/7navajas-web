// Temática de fin de año
export const TEMA_NAVIDAD = false

export const NEGOCIO = {
  nombre: '7 Navajas Barber',
  instagram: '7navajas.barber',
  instagramUrl: 'https://instagram.com/7navajas.barber',
  direccion: 'Wilson Ferreira Aldunate n°51, Paso Carrasco, Montevideo',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('Wilson Ferreira Aldunate 51, Paso Carrasco, Montevideo'),
}

// Horarios: [horaApertura, horaCierre] en formato 24h. null = cerrado.
// Índice = getDay(): 0 domingo ... 6 sábado
export const HORARIOS = [
  null,      // domingo: cerrado
  [12, 19],  // lunes
  [11, 20],  // martes
  [11, 20],  // miércoles
  [11, 20],  // jueves
  [11, 20],  // viernes
  [11, 20],  // sábado
]

// Cuántos turnos extra (de 45 min) se ofrecen después del cierre normal,
// cualquier día que la barbería ya trabaje
export const SLOTS_EXTRA = 4

// Recargo escalonado de fin de año, calculado a partir de la referencia que
// dio el dueño sobre el corte degradé (precio normal: $350):
//   20, 21, 22 y 23/12 -> $450
//   24, 25 y 26/12     -> $500
// El mismo % de cada tramo se aplica a todos los servicios, no solo al
// degradé.
const PRECIO_REFERENCIA_NORMAL = 350
const TRAMOS_FESTIVOS = [
  { fechas: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'], precioReferencia: 450 },
  { fechas: ['2026-12-24', '2026-12-25', '2026-12-26'], precioReferencia: 500 },
].map((tramo) => ({
  ...tramo,
  porcentaje: ((tramo.precioReferencia - PRECIO_REFERENCIA_NORMAL) / PRECIO_REFERENCIA_NORMAL) * 100,
}))

export const FECHAS_FESTIVAS = TRAMOS_FESTIVOS.flatMap((t) => t.fechas)

// % de recargo para una fecha puntual (0 si no es festiva)
export function recargoFestivoDe(fechaStr) {
  const tramo = TRAMOS_FESTIVOS.find((t) => t.fechas.includes(fechaStr))
  return tramo ? tramo.porcentaje : 0
}

export const esFechaFestiva = (fechaStr) => recargoFestivoDe(fechaStr) > 0

// "del 20 al 26 de diciembre" (rango contiguo) o "el 24 y 25 de diciembre"
// (fechas sueltas), a partir de FECHAS_FESTIVAS, con la preposición incluida
export function fechasFestivasLindas() {
  if (FECHAS_FESTIVAS.length === 0) return ''
  const fechas = FECHAS_FESTIVAS.map((f) => new Date(f + 'T12:00:00'))
  const dias = fechas.map((d) => d.getDate())
  const mes = fechas[fechas.length - 1].toLocaleDateString('es-UY', { month: 'long' })
  const esRangoContinuo = dias.length > 2 && dias.every((d, i) => i === 0 || d === dias[i - 1] + 1)
  if (esRangoContinuo) {
    return `del ${dias[0]} al ${dias[dias.length - 1]} de ${mes}`
  }
  const listaDias =
    dias.length === 1 ? `${dias[0]}` : `${dias.slice(0, -1).join(', ')} y ${dias[dias.length - 1]}`
  return `el ${listaDias} de ${mes}`
}

// Fidelidad: hace falta venir semana tras semana, sin faltar ninguna, para
// que el último de la tanda salga gratis. Si se salta una semana, la racha
// se corta y arranca de cero.
export const CICLO_FIDELIDAD = 6

// Lunes (inicio de semana) de la semana que contiene esa fecha
export function inicioSemana(fechaStr) {
  const d = new Date(fechaStr + 'T12:00:00')
  const diasDesdeLunes = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - diasDesdeLunes)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function semanaAnterior(semanaStr) {
  const d = new Date(semanaStr + 'T12:00:00')
  d.setDate(d.getDate() - 7)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Cuántas semanas seguidas (contando hacia atrás desde "semanaInicial",
// incluida) tienen al menos un corte confirmado. Corta en la primera semana
// sin corte: ahí se rompe la racha.
export function rachaDesde(semanasConCorte, semanaInicial) {
  let racha = 0
  let cursor = semanaInicial
  while (semanasConCorte.has(cursor)) {
    racha++
    cursor = semanaAnterior(cursor)
  }
  return racha
}

// Nombres de día para la membresía (el mismo índice que HORARIOS: getDay())
export const NOMBRES_DIA = [
  'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado',
]

export const HORARIOS_TEXTO = [
  { dias: 'Lunes', horas: '12:00 – 19:00' },
  { dias: 'Martes a sábado', horas: '11:00 – 20:00' },
  { dias: 'Domingo', horas: 'Cerrado' },
]

export const BARBEROS = [
  { id: 'mathias-alegre', nombre: 'Mathias Alegre', apodo: null },
  { id: 'juanca', nombre: 'Juan Carlos', apodo: 'Juanca' },
  { id: 'mathias-fonseca', nombre: 'Mathias Fonseca', apodo: null },
]

// REEMPLAZAR por reseñas reales de Google cuando las haya
export const RESENIAS = [
  {
    nombre: 'Martín R.',
    texto: 'Corte impecable y te atienden como en casa. Juanca es un crack con la máquina.',
    estrellas: 5,
  },
  {
    nombre: 'Sebastián P.',
    texto: 'Llevo a mi hijo y salimos los dos cortados en una hora. La reserva online anda de diez.',
    estrellas: 5,
  },
  {
    nombre: 'Agustín M.',
    texto: 'Le pedí mechas y quedaron tal cual la foto que llevé. Volvés seguro.',
    estrellas: 5,
  },
]

export const SERVICIOS = [
  { id: 'corte-jubilado', nombre: 'Corte jubilado', precio: 240, nota: null },
  { id: 'corte-clasico', nombre: 'Corte clásico', precio: 280, nota: null },
  { id: 'corte-degrade', nombre: 'Corte degradé', precio: 350, nota: null },
  { id: 'corte-barba', nombre: 'Corte + barba', precio: 420, nota: null },
  { id: 'corte-barba-cejas', nombre: 'Corte + barba + cejas', precio: 450, nota: null },
  { id: 'barba', nombre: 'Barba', precio: 150, nota: null },
  { id: 'cejas', nombre: 'Cejas', precio: 80, nota: null },
  { id: 'mechas', nombre: 'Mechas + corte', precio: 1300, nota: 'sin corte: $1150' },
  { id: 'full-color', nombre: 'Full color + corte', precio: 1700, nota: 'sin corte: $1550' },
  { id: 'franja', nombre: 'Franja + corte', precio: 1200, nota: 'sin corte: $1050' },
]
