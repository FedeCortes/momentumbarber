import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock, MessageCircle, CheckCircle2, Sparkles } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { useAuth } from '../../context/AuthContext'
import { SAAS_PRICE, SAAS_WHATSAPP, subscriptionState, startSubscription, cancelSubscription } from '../../lib/subscription'
import toast from 'react-hot-toast'

// Pago del plan (barberías del plan SaaS). Si terminó la prueba o dejó de pagar, es lo único que ve.
// Sus datos NO se borran: apenas Mercado Pago confirma el pago, vuelve a entrar con todo como estaba.
export default function SubscriptionPage() {
  const { tenant, session, signOut, loadProfile } = useAuth()
  const navigate = useNavigate()
  const st = subscriptionState(tenant)
  const [email, setEmail] = useState(session?.user?.email || tenant?.email || '')
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  const title = st.kind === 'active' ? 'Tu plan está activo'
    : st.kind === 'trial' ? 'Activá tu plan'
    : st.kind === 'trial_over' ? 'Terminó tu prueba gratis'
    : 'Tu suscripción está pausada'

  const waText = encodeURIComponent(`hola! quiero activar Momentum para ${tenant?.name || 'mi barbería'} (@${tenant?.slug || ''})`)
  const waLink = SAAS_WHATSAPP ? `https://wa.me/${SAAS_WHATSAPP.replace(/\D/g, '')}?text=${waText}` : ''

  async function handlePay() {
    if (!email.includes('@')) return toast.error('Poné el email de tu cuenta de Mercado Pago')
    setLoading(true)
    try {
      const url = await startSubscription(email.trim().toLowerCase())
      window.location.href = url
    } catch {
      toast.error('No pudimos abrir Mercado Pago. Probá de nuevo en un rato.')
      setLoading(false)
    }
  }

  // Al volver de Mercado Pago el aviso puede tardar unos segundos
  async function handleCheck() {
    setChecking(true)
    try {
      await loadProfile(session.user.id, { force: true })
    } finally {
      setChecking(false)
    }
  }

  async function handleCancel() {
    setCancelling(true)
    try {
      const res = await cancelSubscription()
      await loadProfile(session.user.id, { force: true })
      toast.success(res.trial_ends_at
        ? `Listo, no se te cobra más. Seguís entrando hasta el ${new Date(res.trial_ends_at).toLocaleDateString('es-AR')}.`
        : 'Listo, tu suscripción quedó dada de baja.')
      setConfirmCancel(false)
    } catch {
      toast.error('No pudimos darla de baja. Escribinos y lo hacemos nosotros.')
    } finally {
      setCancelling(false)
    }
  }

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <BarberPoleMark size={52} className="mx-auto mb-4" />
        <div className="card">
          {st.kind === 'active'
            ? <CheckCircle2 size={30} className="text-emerald-400 mx-auto mb-3" />
            : st.kind === 'trial'
              ? <Sparkles size={30} className="text-gold mx-auto mb-3" />
              : <Lock size={30} className="text-gold mx-auto mb-3" />}
          <h1 className="font-display text-2xl text-cream mb-2">{title}</h1>

          {st.kind === 'active' ? (
            <>
              <p className="text-cream/55 text-sm mb-6">Gracias por confiar en Momentum. El cobro es automático todos los meses.</p>
              <button onClick={() => navigate('/')} className="btn-gold w-full">Volver a la app</button>
              {tenant?.mp_preapproval_id && (
                confirmCancel ? (
                  <div className="mt-5 text-left border border-red-400/30 rounded-xl p-3">
                    <p className="text-cream/70 text-sm mb-3">¿Seguro? No se te cobra más y seguís entrando hasta el final del mes que ya pagaste.</p>
                    <div className="flex gap-2">
                      <button onClick={handleCancel} disabled={cancelling}
                              className="flex-1 text-sm px-3 py-2 rounded-lg border border-red-400/50 text-red-400 hover:bg-red-400/10">
                        {cancelling ? 'Dando de baja...' : 'Sí, dar de baja'}
                      </button>
                      <button onClick={() => setConfirmCancel(false)} className="flex-1 text-sm px-3 py-2 rounded-lg border border-dark-400 text-cream/60">
                        No, sigo
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setConfirmCancel(true)} className="mt-4 text-xs text-cream/35 hover:text-red-400">
                    Dar de baja la suscripción
                  </button>
                )
              )}
            </>
          ) : (
            <>
              {st.kind === 'trial' ? (
                <p className="text-cream/55 text-sm mb-6">
                  {st.daysLeft === 1 ? 'Te queda 1 día' : `Te quedan ${st.daysLeft} días`}.
                  Dejalo activado ahora: <span className="text-cream">hoy no se cobra nada</span> y el primer cobro es
                  el {st.endsAt.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}.
                </p>
              ) : (
                <p className="text-cream/55 text-sm mb-6">
                  Todo lo que cargaste en <span className="text-cream">{tenant?.name}</span> sigue guardado.
                  Activá tu plan y seguís donde lo dejaste.
                </p>
              )}

              <p className="font-display text-3xl text-gold">{SAAS_PRICE}<span className="text-cream/40 text-base"> /mes</span></p>
              <p className="text-cream/35 text-xs mb-5">Se cobra solo cada mes. Sin permanencia, cancelás cuando quieras.</p>

              <div className="text-left mb-4">
                <label className="label">Email de tu cuenta de Mercado Pago</label>
                <input
                  type="email"
                  className="input-dark"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  autoCapitalize="none"
                />
              </div>

              <button onClick={handlePay} disabled={loading} className="btn-gold w-full">
                {loading ? 'Abriendo Mercado Pago...' : 'Pagar con Mercado Pago'}
              </button>

              <button onClick={handleCheck} disabled={checking}
                      className="mt-3 text-sm text-cream/50 hover:text-cream">
                {checking ? 'Revisando...' : 'Ya pagué, revisar'}
              </button>

              {waLink && (
                <a href={waLink} target="_blank" rel="noreferrer"
                   className="mt-3 flex items-center justify-center gap-2 text-sm text-cream/50 hover:text-cream">
                  <MessageCircle size={15} /> ¿Dudas? Escribinos
                </a>
              )}
              {st.kind === 'trial' && (
                <button onClick={() => navigate('/')} className="mt-3 block mx-auto text-xs text-cream/35 hover:text-cream/60">
                  Seguir probando
                </button>
              )}
            </>
          )}
        </div>
        <button onClick={handleLogout} className="text-cream/30 hover:text-cream/60 text-xs mt-6">Cerrar sesión</button>
      </div>
    </div>
  )
}
