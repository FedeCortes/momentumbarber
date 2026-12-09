import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Sun, Moon } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { supabase } from '../../lib/supabase'
import toast from 'react-hot-toast'
import { supportLink } from '../../lib/subscription'

export default function LoginPage() {
  const { signIn } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  const [form, setForm] = useState({ identifier: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [forgot, setForgot] = useState(false)       // modo «¿Olvidaste tu contraseña?»
  const [resetSent, setResetSent] = useState('')     // email al que se mandó el link

  // Manda el link para crear una contraseña nueva (acepta email o usuario/slug)
  async function handleForgot(e) {
    e.preventDefault()
    let email = form.identifier.trim()
    if (!email) return toast.error('Poné tu email o tu usuario')
    setLoading(true)
    try {
      if (!email.includes('@')) {
        const { data: tenantEmail } = await supabase.rpc('get_tenant_email_by_slug', { p_slug: email.toLowerCase() })
        if (!tenantEmail) { toast.error('No encontramos ese usuario'); return }
        email = tenantEmail
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nueva-clave` })
      if (error) throw error
      setResetSent(email)
    } catch {
      toast.error('No pudimos mandar el mail ahora. Probá en un rato o escribinos.')
    } finally {
      setLoading(false)
    }
  }
  const sup = supportLink('hola! necesito ayuda para entrar a Momentum')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.identifier || !form.password) return toast.error('Completá todos los campos')
    setLoading(true)

    try {
      let email = form.identifier.trim()

      // Si no tiene @ es un slug → buscar el email via RPC (bypasa RLS)
      if (!email.includes('@')) {
        const { data: tenantEmail, error } = await supabase
          .rpc('get_tenant_email_by_slug', { p_slug: email.toLowerCase() })

        if (error || !tenantEmail) {
          toast.error('Usuario no encontrado')
          return
        }
        email = tenantEmail
      }

      await signIn(email, form.password)
      navigate('/select')
    } catch (err) {
      toast.error('Credenciales incorrectas')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 relative">
      <button
        onClick={toggle}
        className="absolute top-4 right-4 p-2 rounded-xl text-cream/35 hover:text-cream hover:bg-dark-300/60 transition-all"
        title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
      >
        {theme === 'dark' ? <Sun size={17} strokeWidth={1.8} /> : <Moon size={17} strokeWidth={1.8} />}
      </button>
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <BarberPoleMark size={60} className="mb-5 shadow-[0_10px_30px_rgba(0,0,0,0.45)]" />
          <h1 className="font-display text-4xl text-cream tracking-tight">Momentum</h1>
          <p className="text-[11px] text-gold/60 uppercase tracking-widest font-semibold mt-1.5">Barber Management</p>
          <div className="barber-rule mt-4 w-full max-w-[10rem]" aria-hidden="true">
            <span className="text-[10px] tracking-[0.3em]">✦</span>
          </div>
        </div>

        {/* Card */}
        <div className="card">
          <h2 className="font-display text-xl text-cream mb-6">{forgot ? 'Recuperar contraseña' : 'Iniciar sesión'}</h2>
          {forgot ? (
            resetSent ? (
              <div className="flex flex-col gap-4">
                <p className="text-cream/70 text-sm">
                  Te mandamos un mail a <span className="text-cream">{resetSent}</span> con un link para crear tu contraseña nueva.
                  Mirá también en spam o promociones.
                </p>
                <button onClick={() => { setForgot(false); setResetSent('') }} className="btn-gold w-full">Volver</button>
              </div>
            ) : (
              <form onSubmit={handleForgot} className="flex flex-col gap-4">
                <div>
                  <label className="label">Tu email o usuario</label>
                  <input type="text" className="input-dark" placeholder="mi-barberia  o  email@ejemplo.com"
                         value={form.identifier} onChange={e => setForm(f => ({ ...f, identifier: e.target.value }))}
                         autoCapitalize="none" autoFocus />
                </div>
                <button type="submit" disabled={loading} className="btn-gold w-full">
                  {loading ? 'Enviando...' : 'Mandarme el link'}
                </button>
                <button type="button" onClick={() => setForgot(false)} className="text-cream/45 hover:text-cream text-xs">
                  Volver a iniciar sesión
                </button>
              </form>
            )
          ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="label">Usuario o email</label>
              <input
                type="text"
                className="input-dark"
                placeholder="mi-barberia  o  email@ejemplo.com"
                value={form.identifier}
                onChange={e => setForm(f => ({ ...f, identifier: e.target.value }))}
                autoComplete="username"
                autoCapitalize="none"
              />
              <p className="text-cream/30 text-xs mt-1">
                Podés ingresar con tu usuario (slug) o con tu email
              </p>
            </div>
            <div>
              <label className="label">Contraseña</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  className="input-dark pr-11"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-cream/40 hover:text-cream/70 transition-colors"
                >
                  {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-gold w-full mt-2">
              {loading ? 'Ingresando...' : 'Ingresar'}
            </button>
            <button type="button" onClick={() => setForgot(true)} className="text-cream/45 hover:text-cream text-xs">
              ¿Olvidaste tu contraseña?
            </button>
          </form>
          )}
        </div>

        <p className="text-center text-cream/45 text-sm mt-6">
          ¿Tenés una barbería? <Link to="/registrarse" className="text-gold hover:underline">Probá Momentum 7 días gratis</Link>
        </p>
        {sup && (
          <p className="text-center mt-3">
            <a href={sup} target="_blank" rel="noreferrer" className="text-cream/40 hover:text-cream text-xs">¿Necesitás ayuda? Hablar con soporte</a>
          </p>
        )}
        <p className="text-center text-cream/20 text-xs mt-3">Momentum Barber · gestión para barberías</p>
      </div>
    </div>
  )
}
