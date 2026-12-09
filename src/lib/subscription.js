// Estado de la suscripción de una barbería.
// Las barberías creadas a mano (plan 'legacy' o sin la columna todavía) NUNCA se bloquean.
export const SAAS_PRICE = import.meta.env.VITE_SAAS_PRICE || '$15.000'
export const SAAS_WHATSAPP = import.meta.env.VITE_SAAS_WHATSAPP || ''

// Link de WhatsApp a soporte de Momentum con el mensaje armado ('' si no hay número cargado)
export function supportLink(text = 'hola! necesito ayuda con Momentum') {
  return SAAS_WHATSAPP ? `https://wa.me/${SAAS_WHATSAPP.replace(/\D/g, '')}?text=${encodeURIComponent(text)}` : ''
}

import { supabase } from './supabase'

// Crea la suscripción mensual en Mercado Pago (función del servidor) y devuelve el link de pago
export async function startSubscription(payerEmail) {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/mp-subscribe', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` },
    body: JSON.stringify({ payer_email: payerEmail }),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok || !data.url) throw new Error(data.error || 'error')
  return data.url
}

// Código de acceso que trae quien compró el primer mes (link del mail de compra: /registrarse?acceso=MES1)
const CODE_KEY = 'mb_access_code'
export function rememberAccessCode() {
  try {
    const code = new URLSearchParams(window.location.search).get('acceso')
    if (code) localStorage.setItem(CODE_KEY, code.trim().toUpperCase())
    return localStorage.getItem(CODE_KEY) || ''
  } catch { return '' }
}
export function getAccessCode() {
  try { return localStorage.getItem(CODE_KEY) || '' } catch { return '' }
}
export function clearAccessCode() {
  try { localStorage.removeItem(CODE_KEY) } catch {}
}

// Baja de la suscripción (botón de baja): sigue entrando hasta el final de lo pagado
export async function cancelSubscription() {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/mp-cancel', {
    method: 'POST',
    headers: { authorization: `Bearer ${session?.access_token || ''}` },
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'error')
  return data
}

export function subscriptionState(tenant) {
  if (!tenant || tenant.plan !== 'saas') return { kind: 'legacy', blocked: false }
  const status = tenant.subscription_status
  if (status === 'active') return { kind: 'active', blocked: false }
  if (status === 'trial') {
    const end = tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : null
    const ms = end ? end.getTime() - Date.now() : -1
    if (ms > 0) return { kind: 'trial', blocked: false, daysLeft: Math.ceil(ms / 86400000), endsAt: end }
    return { kind: 'trial_over', blocked: true }
  }
  return { kind: status || 'cancelled', blocked: true }
}
