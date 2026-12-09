import { useNavigate } from 'react-router-dom'
import { Lock, MessageCircle } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { useAuth } from '../../context/AuthContext'
import { SAAS_PRICE, SAAS_SUBSCRIBE_URL, SAAS_WHATSAPP, subscriptionState } from '../../lib/subscription'

// Pantalla que ve una barbería del plan SaaS cuando terminó la prueba o dejó de pagar.
// Sus datos NO se borran: apenas paga, vuelve a entrar con todo como estaba.
export default function SubscriptionPage() {
  const { tenant, signOut } = useAuth()
  const navigate = useNavigate()
  const st = subscriptionState(tenant)
  const title = st.kind === 'trial_over' ? 'Terminó tu prueba gratis' : 'Tu suscripción está pausada'

  const waText = encodeURIComponent(`hola! quiero activar Momentum para ${tenant?.name || 'mi barbería'} (@${tenant?.slug || ''})`)
  const waLink = SAAS_WHATSAPP ? `https://wa.me/${SAAS_WHATSAPP.replace(/\D/g, '')}?text=${waText}` : ''

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <BarberPoleMark size={52} className="mx-auto mb-4" />
        <div className="card">
          <Lock size={30} className="text-gold mx-auto mb-3" />
          <h1 className="font-display text-2xl text-cream mb-2">{title}</h1>
          <p className="text-cream/55 text-sm mb-1">
            Todo lo que cargaste en <span className="text-cream">{tenant?.name}</span> sigue guardado.
          </p>
          <p className="text-cream/55 text-sm mb-6">Activá tu plan y seguís donde lo dejaste.</p>

          <p className="font-display text-3xl text-gold">{SAAS_PRICE}<span className="text-cream/40 text-base"> /mes</span></p>
          <p className="text-cream/35 text-xs mb-6">Sin permanencia. Cancelás cuando quieras.</p>

          {SAAS_SUBSCRIBE_URL && (
            <a href={SAAS_SUBSCRIBE_URL} target="_blank" rel="noreferrer" className="btn-gold w-full block">
              Suscribirme con Mercado Pago
            </a>
          )}
          {waLink && (
            <a href={waLink} target="_blank" rel="noreferrer"
               className="mt-3 flex items-center justify-center gap-2 text-sm text-cream/60 hover:text-cream">
              <MessageCircle size={15} /> Hablar por WhatsApp
            </a>
          )}
        </div>
        <button onClick={handleLogout} className="text-cream/30 hover:text-cream/60 text-xs mt-6">Cerrar sesión</button>
      </div>
    </div>
  )
}
