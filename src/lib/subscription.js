// Estado de la suscripción de una barbería.
// Las barberías creadas a mano (plan 'legacy' o sin la columna todavía) NUNCA se bloquean.
export const SAAS_PRICE = import.meta.env.VITE_SAAS_PRICE || '$15.000'
export const SAAS_SUBSCRIBE_URL = import.meta.env.VITE_MP_SUBSCRIBE_URL || ''
export const SAAS_WHATSAPP = import.meta.env.VITE_SAAS_WHATSAPP || ''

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
