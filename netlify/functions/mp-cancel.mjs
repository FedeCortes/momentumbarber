// POST /.netlify/functions/mp-cancel
// El dueño da de baja su suscripción desde la app (botón de baja, obligatorio por ley).
// Se cancela en Mercado Pago y sigue entrando hasta el final de lo que ya pagó (o de su prueba).
import { env, json, userFromToken, sbGet, sbPatch, mp } from './_shared.mjs'
import { accessAfterCancel } from './mp-webhook.mjs'

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method' })
  if (!env('MP_ACCESS_TOKEN') || !env('SUPABASE_SERVICE_ROLE_KEY')) return json(500, { error: 'cobro_no_configurado' })

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const user = await userFromToken(token)
  if (!user?.id) return json(401, { error: 'no_session' })

  const rows = await sbGet(`profiles?id=eq.${user.id}&select=tenant_id,tenants(id,plan,subscription_status,trial_ends_at,mp_preapproval_id)`)
  const tenant = rows?.[0]?.tenants
  if (!tenant || tenant.plan !== 'saas') return json(400, { error: 'no_es_saas' })
  if (!tenant.mp_preapproval_id) return json(400, { error: 'sin_suscripcion' })

  try {
    const pre = await mp(`/preapproval/${tenant.mp_preapproval_id}`, { method: 'PUT', body: { status: 'cancelled' } })
    const patch = accessAfterCancel(tenant, pre)
    await sbPatch(`tenants?id=eq.${tenant.id}&plan=eq.saas`, patch)
    return json(200, { ok: true, ...patch })
  } catch (e) {
    console.error('mp-cancel', e.message, JSON.stringify(e.mp || {}))
    return json(502, { error: 'mp_error' })
  }
}
