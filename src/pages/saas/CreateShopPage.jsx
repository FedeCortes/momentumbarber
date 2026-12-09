import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Copy, MessageCircle, CheckCircle2 } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { rememberAccessCode, clearAccessCode } from '../../lib/subscription'
import toast from 'react-hot-toast'

const ERRORS = {
  ya_tiene_barberia: 'Esta cuenta ya tiene una barbería.',
  email_en_uso: 'Ese email ya está usado por otra barbería.',
  clave_corta: 'La clave del dueño tiene que tener al menos 4 caracteres.',
  falta_nombre: 'Poné el nombre de tu barbería.',
  no_session: 'Se cerró la sesión. Volvé a iniciar sesión.',
}

export default function CreateShopPage() {
  const { session, loadProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', phone: '', pin: '' })
  const [showPin, setShowPin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [accessCode] = useState(() => rememberAccessCode())
  const [created, setCreated] = useState(null) // { slug } cuando ya se creó: pantalla «Guardá estos datos»

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) return toast.error(ERRORS.falta_nombre)
    if (form.pin.length < 4) return toast.error(ERRORS.clave_corta)
    setLoading(true)
    try {
      const { data: slug, error } = await supabase.rpc('saas_create_barbershop', {
        p_name: form.name.trim(),
        p_phone: form.phone.trim(),
        p_admin_pin: form.pin,
        p_code: accessCode || null,
      })
      if (error) {
        const key = Object.keys(ERRORS).find(k => (error.message || '').includes(k))
        toast.error(key ? ERRORS[key] : 'No se pudo crear la barbería')
        if (key === 'ya_tiene_barberia') {
          await loadProfile(session.user.id, { force: true })
          navigate('/select')
        }
        return
      }
      clearAccessCode()
      setCreated({ slug })
    } finally {
      setLoading(false)
    }
  }

  async function enterShop() {
    await loadProfile(session.user.id, { force: true })
    navigate('/select')
  }

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  if (created) {
    const origin = window.location.origin
    const email = session?.user?.email || ''
    const bookingLink = `${origin}/reservar/${created.slug}`
    const summary = [
      `Momentum · ${form.name.trim()}`,
      `Entrar: ${origin}/login`,
      `Usuario: ${email} (o ${created.slug})`,
      `Contraseña: la que elegiste al registrarte`,
      `Clave del dueño: ${form.pin}`,
      `Link de turnos para tus clientes: ${bookingLink}`,
    ].join('\n')
    const wa = `https://wa.me/?text=${encodeURIComponent(summary)}`
    const rows = [
      ['Entrás en', `${origin.replace(/^https?:\/\//, '')}/login`],
      ['Usuario', `${email} (o ${created.slug})`],
      ['Contraseña', 'la que elegiste al registrarte'],
      ['Clave del dueño', form.pin],
      ['Link de turnos', bookingLink.replace(/^https?:\/\//, '')],
    ]
    return (
      <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center mb-6 text-center">
            <CheckCircle2 size={44} className="text-emerald-400 mb-3" />
            <h1 className="font-display text-3xl text-cream tracking-tight">¡Tu barbería está creada!</h1>
            <p className="text-cream/45 text-sm mt-1">Guardá estos datos antes de seguir. Te los podés mandar a tu WhatsApp.</p>
          </div>
          <div className="card">
            <dl className="flex flex-col gap-3 mb-5">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-cream/40 text-[11px] uppercase tracking-wider">{k}</dt>
                  <dd className="text-cream text-sm break-all">{v}</dd>
                </div>
              ))}
            </dl>
            <a href={wa} target="_blank" rel="noreferrer"
               className="btn-gold w-full flex items-center justify-center gap-2">
              <MessageCircle size={16} /> Mandármelo por WhatsApp
            </a>
            <button onClick={() => { navigator.clipboard?.writeText(summary); toast.success('Copiado') }}
                    className="w-full mt-2 text-sm text-cream/60 hover:text-cream flex items-center justify-center gap-2 py-2">
              <Copy size={14} /> Copiar todo
            </button>
          </div>
          <button onClick={enterShop} className="block mx-auto mt-5 text-gold hover:underline text-sm font-semibold">
            Entrar a mi barbería →
          </button>
          <p className="text-center text-cream/30 text-xs mt-2">Adentro te espera una guía de 6 pasos para dejarla andando.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <BarberPoleMark size={56} className="mb-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)]" />
          <h1 className="font-display text-3xl text-cream tracking-tight">Armemos tu barbería</h1>
          <p className="text-cream/40 text-sm mt-1">Un minuto y ya estás adentro. {accessCode ? 'Tu primer mes ya está pago.' : 'Tenés 7 días gratis.'}</p>
        </div>

        <div className="card">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="label">Nombre de la barbería</label>
              <input
                className="input-dark"
                placeholder="Ej. Barber Club"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              />
              <p className="text-cream/30 text-xs mt-1">Con esto armamos el link de reservas para tus clientes.</p>
            </div>
            <div>
              <label className="label">WhatsApp del local (opcional)</label>
              <input
                className="input-dark"
                placeholder="+54 9 11 ..."
                inputMode="tel"
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">Clave del dueño</label>
              <div className="relative">
                <input
                  type={showPin ? 'text' : 'password'}
                  className="input-dark pr-11"
                  placeholder="Mínimo 4 caracteres"
                  value={form.pin}
                  onChange={e => setForm(f => ({ ...f, pin: e.target.value }))}
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowPin(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cream/40 hover:text-cream/70 transition-colors"
                >
                  {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <p className="text-cream/30 text-xs mt-1">
                Tus barberos usan la app en el mismo equipo; esta clave protege la parte de plata y ajustes.
              </p>
            </div>
            <button type="submit" disabled={loading} className="btn-gold w-full mt-1">
              {loading ? 'Creando...' : 'Crear mi barbería'}
            </button>
          </form>
        </div>

        <button onClick={handleLogout} className="block mx-auto text-cream/30 hover:text-cream/60 text-xs mt-6">
          Salir
        </button>
      </div>
    </div>
  )
}
