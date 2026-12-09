import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Check, MailCheck } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { supabase } from '../../lib/supabase'
import { SAAS_PRICE, rememberAccessCode } from '../../lib/subscription'
import toast from 'react-hot-toast'

const PERKS = [
  'Turnos online con el link de tu barbería',
  'Agenda por barbero, caja y cierre del día',
  'Clientes, productos, stock y estadísticas',
  'Tu logo y tu marca, no la nuestra',
]

export default function SignupPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [accessCode] = useState(() => rememberAccessCode()) // compró el primer mes

  async function handleSubmit(e) {
    e.preventDefault()
    const email = form.email.trim().toLowerCase()
    if (!email.includes('@')) return toast.error('Poné un email válido')
    if (form.password.length < 6) return toast.error('La contraseña tiene que tener al menos 6 caracteres')
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: form.password,
        options: {
          // De dónde vino (guía, landing, anuncio): queda en los datos del usuario para medir qué trae registros
          data: (() => {
            try {
              const q = new URLSearchParams(window.location.search)
              const o = {}
              ;['utm_source', 'utm_medium', 'utm_campaign'].forEach(k => { const v = q.get(k); if (v) o[k] = v.slice(0, 80) })
              return o
            } catch { return {} }
          })(),
          emailRedirectTo: `${window.location.origin}/crear-barberia${accessCode ? `?acceso=${encodeURIComponent(accessCode)}` : ''}` },
      })
      if (error) throw error
      // Supabase no avisa si el mail ya existe cuando pide confirmación: devuelve un usuario sin identidades
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        toast.error('Ese email ya tiene cuenta. Iniciá sesión.')
        return
      }
      if (data?.session) navigate('/crear-barberia')
      else setSentTo(email)
    } catch (err) {
      const msg = err?.message || ''
      if (/registered|already/i.test(msg)) toast.error('Ese email ya tiene cuenta. Iniciá sesión.')
      else toast.error(msg || 'No se pudo crear la cuenta')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <BarberPoleMark size={56} className="mb-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)]" />
          <h1 className="font-display text-4xl text-cream tracking-tight">Momentum</h1>
          <p className="text-[11px] text-gold/60 uppercase tracking-widest font-semibold mt-1.5">Barber Management</p>
        </div>

        {sentTo ? (
          <div className="card text-center">
            <MailCheck size={36} className="text-gold mx-auto mb-3" />
            <h2 className="font-display text-xl text-cream mb-2">Revisá tu mail</h2>
            <p className="text-cream/55 text-sm">
              Te mandamos un link a <span className="text-cream">{sentTo}</span>. Tocalo y seguís armando tu barbería.
            </p>
            <p className="text-cream/30 text-xs mt-4">¿No llegó? Mirá en spam o promociones.</p>
          </div>
        ) : (
          <div className="card">
            {accessCode ? (
              <>
                <h2 className="font-display text-xl text-cream mb-1">Tu primer mes ya está pago 🙌</h2>
                <p className="text-cream/45 text-sm mb-5">Creá tu cuenta y en un minuto tenés tu barbería andando.</p>
              </>
            ) : (
              <>
                <h2 className="font-display text-xl text-cream mb-1">Probalo 7 días gratis</h2>
                <p className="text-cream/45 text-sm mb-5">Sin tarjeta. Si te sirve, después {SAAS_PRICE} por mes.</p>
              </>
            )}

            <ul className="flex flex-col gap-2 mb-6">
              {PERKS.map(p => (
                <li key={p} className="flex items-start gap-2 text-sm text-cream/70">
                  <Check size={15} className="text-gold mt-0.5 shrink-0" /> {p}
                </li>
              ))}
            </ul>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="label">Tu email</label>
                <input
                  type="email"
                  className="input-dark"
                  placeholder="vos@ejemplo.com"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  autoComplete="email"
                  autoCapitalize="none"
                />
              </div>
              <div>
                <label className="label">Elegí una contraseña</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    className="input-dark pr-11"
                    placeholder="Mínimo 6 caracteres"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-cream/40 hover:text-cream/70 transition-colors"
                  >
                    {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-gold w-full mt-1">
                {loading ? 'Creando cuenta...' : accessCode ? 'Crear mi cuenta' : 'Empezar prueba gratis'}
              </button>
            </form>
          </div>
        )}

        <p className="text-center text-cream/40 text-sm mt-6">
          ¿Ya tenés cuenta? <Link to="/login" className="text-gold hover:underline">Iniciá sesión</Link>
        </p>
      </div>
    </div>
  )
}
