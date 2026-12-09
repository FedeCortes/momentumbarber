// POST /.netlify/functions/mp-webhook  (lo llama Mercado Pago)
// No se confía en lo que manda el aviso: con el id se consulta la suscripción a la API de MP
// y según su estado se activa o pausa la barbería. Nunca toca barberías que no son del plan SaaS.
import crypto from 'node:crypto'
import { env, json, sbGet, sbPatch, mp } from './_shared.mjs'

const STATUS = { authorized: 'active', paused: 'past_due', cancelled: 'cancelled' }

function validSignature(req, dataId) {
  const secret = env('MP_WEBHOOK_SECRET')
  if (!secret) return true // sin clave configurada igual es seguro: los datos se leen de la API de MP
  const sig = req.headers.get('x-signature') || ''
  const reqId = req.headers.get('x-request-id') || ''
  const parts = Object.fromEntries(sig.split(',').map(p => p.trim().split('=')))
  if (!parts.ts || !parts.v1) return false
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${reqId};ts:${parts.ts};`
  const hmac = crypto.createHmac('sha256', secret).update(manifest).digest('hex')
  return hmac.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(parts.v1))
}

// Al darse de baja sigue entrando hasta el final de lo que ya pagó (o de su prueba):
// queda como «trial» hasta esa fecha y después la app lo bloquea sola.
export function accessAfterCancel(tenant, pre) {
  const ends = [tenant?.subscription_status === 'trial' ? tenant.trial_ends_at : null, pre?.next_payment_date]
    .filter(Boolean).map(d => new Date(d).getTime()).filter(t => t > Date.now())
  const until = ends.length ? Math.max(...ends) : null
  return until
    ? { subscription_status: 'trial', trial_ends_at: new Date(until).toISOString(), mp_preapproval_id: null }
    : { subscription_status: 'cancelled', mp_preapproval_id: null }
}

export async function applyPreapproval(pre) {
  const tenantId = pre?.external_reference
  const next = STATUS[pre?.status]
  if (!tenantId || !next || !/^[0-9a-f-]{36}$/i.test(tenantId)) return 'ignorado'
  const [tenant] = await sbGet(`tenants?id=eq.${tenantId}&select=id,plan,subscription_status,trial_ends_at,mp_preapproval_id`)
  if (!tenant || tenant.plan !== 'saas') return 'ignorado'
  // Un aviso viejo (de otra suscripción del mismo local) no puede pausar la que está pagando
  if (next !== 'active' && tenant.mp_preapproval_id !== pre.id) return 'ignorado'
  if (next === 'cancelled') {
    const patch = accessAfterCancel(tenant, pre)
    await sbPatch(`tenants?id=eq.${tenantId}&plan=eq.saas`, patch)
    return patch.subscription_status
  }
  await sbPatch(`tenants?id=eq.${tenantId}&plan=eq.saas`, { subscription_status: next, mp_preapproval_id: pre.id })
  return next
}

export default async (req) => {
  if (req.method !== 'POST') return json(200, { ok: true })
  const url = new URL(req.url)
  let body = {}
  try { body = await req.json() } catch {}
  const type = body.type || body.topic || url.searchParams.get('type') || url.searchParams.get('topic') || ''
  const dataId = body?.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id')
  if (!dataId) return json(200, { ok: true })
  if (!validSignature(req, dataId)) return json(401, { error: 'firma' })

  try {
    let preId = null
    if (type.includes('subscription_preapproval') || type === 'preapproval') preId = dataId
    else if (type.includes('authorized_payment')) preId = (await mp(`/authorized_payments/${dataId}`))?.preapproval_id
    if (!preId) return json(200, { ok: true, ignorado: type })
    const pre = await mp(`/preapproval/${preId}`)
    const result = await applyPreapproval(pre)
    return json(200, { ok: true, result })
  } catch (e) {
    console.error('mp-webhook', e.message)
    return json(500, { error: 'reintentar' }) // MP reintenta solo
  }
}
