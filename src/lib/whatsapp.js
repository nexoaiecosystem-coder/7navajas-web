// teléfonos guardados en formato local (ej. "099123456"): para WhatsApp hay
// que sacar el 0 inicial y anteponer el código de país de Uruguay
export function whatsappUrl(telefono) {
  const digitos = (telefono || '').replace(/\D/g, '')
  const sinCero = digitos.startsWith('0') ? digitos.slice(1) : digitos
  const conPais = sinCero.startsWith('598') ? sinCero : `598${sinCero}`
  return `https://wa.me/${conPais}`
}

export const telefonoLindo = (t) => (t || '').replace(/(\d{3})(\d{3})(\d+)/, '$1 $2 $3')
