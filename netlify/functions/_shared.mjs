// Utilidades compartidas por las funciones del cobro (corren en Netlify, del lado del servidor).
// Variables de entorno (se cargan en Netlify, NUNCA en el código):
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY   (ya existen)
//   SUPABASE_SERVICE_ROLE_KEY                   (Supabase → Settings → API → service_role)
//   MP_ACCESS_TOKEN                             (Mercado Pago → Tus integraciones → Credenciales de producción)
//   SAAS_PRICE_AMOUNT                           (número, ej. 15000)
//   MP_WEBHOOK_SECRET                           (opcional: clave secreta del webhook de MP)
export const env = k => process.env[k] || ''

export const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' },
})

const SB = () => env('VITE_SUPABASE_URL').replace(/\/$/, '')
const service = () => ({
  apikey: env('SUPABASE_SERVICE_ROLE_KEY'),
  authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`,
  'content-type': 'application/json',
})

// Usuario de Supabase a partir del token de la sesión (valida que el token sea real)
export async function userFromToken(token) {
  if (!token) return null
  const r = await fetch(`${SB()}/auth/v1/user`, {
    headers: { apikey: env('VITE_SUPABASE_ANON_KEY'), authorization: `Bearer ${token}` },
  })
  if (!r.ok) return null
  return r.json()
}

export async function sbGet(path) {
  const r = await fetch(`${SB()}/rest/v1/${path}`, { headers: service() })
  if (!r.ok) throw new Error(`supabase ${r.status}`)
  return r.json()
}

export async function sbPatch(path, body) {
  const r = await fetch(`${SB()}/rest/v1/${path}`, {
    method: 'PATCH', headers: { ...service(), prefer: 'return=representation' }, body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`supabase ${r.status}`)
  return r.json()
}

export async function mp(path, { method = 'GET', body } = {}) {
  const r = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { authorization: `Bearer ${env('MP_ACCESS_TOKEN')}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) { const e = new Error(data?.message || `mp ${r.status}`); e.mp = data; throw e }
  return data
}
