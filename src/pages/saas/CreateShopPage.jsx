import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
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

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) return toast.error(ERRORS.falta_nombre)
    if (form.pin.length < 4) return toast.error(ERRORS.clave_corta)
    setLoading(true)
    try {
      const { error } = await supabase.rpc('saas_create_barbershop', {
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
      await loadProfile(session.user.id, { force: true })
      toast.success('¡Listo! Tu barbería está creada')
      navigate('/select')
    } finally {
      setLoading(false)
    }
  }

  async function handleLogout() {
    await signOut()
    navigate('/login')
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
