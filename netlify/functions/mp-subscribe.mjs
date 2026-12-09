// POST /.netlify/functions/mp-subscribe  { payer_email? }
// El dueño logueado pide suscribirse → se crea la suscripción mensual en Mercado Pago
// y se devuelve el link de pago. Solo para barberías del plan SaaS.
import { env, json, userFromToken, sbGet, sbPatch, mp } from './_shared.mjs'

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method' })
  if (!env('MP_ACCESS_TOKEN') || !env('SUPABASE_SERVICE_ROLE_KEY')) return json(500, { error: 'cobro_no_configurado' })

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const user = await userFromToken(token)
  if (!user?.id) return json(401, { error: 'no_session' })

  const rows = await sbGet(`profiles?id=eq.${user.id}&select=tenant_id,tenants(id,name,slug,email,plan,subscription_status,trial_ends_at)`)
  const tenant = rows?.[0]?.tenants
  if (!tenant) return json(404, { error: 'sin_barberia' })
  if (tenant.plan !== 'saas') return json(400, { error: 'no_es_saas' })

  let body = {}
  try { body = await req.json() } catch {}
  const payerEmail = String(body.payer_email || user.email || tenant.email).trim().toLowerCase()
  const amount = Number(env('SAAS_PRICE_AMOUNT') || 15000)
  const origin = new URL(req.url).origin
  // Si le quedan días (prueba o primer mes pago), el primer cobro es cuando se terminan: no paga dos veces
  const trialEnd = tenant.subscription_status === 'trial' && tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : null
  const startDate = trialEnd && trialEnd.getTime() > Date.now() + 3600000 ? trialEnd.toISOString() : null

  try {
    const pre = await mp('/preapproval', {
      method: 'POST',
      body: {
        reason: `Momentum · ${tenant.name}`,
        external_reference: tenant.id,
        payer_email: payerEmail,
        back_url: `${origin}/admin`,
        status: 'pending',
        auto_recurring: {
          frequency: 1, frequency_type: 'months', transaction_amount: amount, currency_id: 'ARS',
          ...(startDate ? { start_date: startDate } : {}),
        },
      },
    })
    await sbPatch(`tenants?id=eq.${tenant.id}`, { mp_preapproval_id: pre.id })
    return json(200, { url: pre.init_point })
  } catch (e) {
    console.error('mp-subscribe', e.message, JSON.stringify(e.mp || {}))
    return json(502, { error: 'mp_error', detail: e.message })
  }
}
