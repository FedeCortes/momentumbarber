import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import BarberPoleMark from '../../components/ui/BarberPoleMark'
import { supabase } from '../../lib/supabase'
import { supportLink } from '../../lib/subscription'
import toast from 'react-hot-toast'

// Llega acá desde el link del mail «Restablecer contraseña». Supabase ya inició la sesión de recuperación.
export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [ready, setReady] = useState(null) // null = verificando · true · false (link vencido)
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let alive = true
    // El link trae la sesión en la URL; Supabase la procesa al cargar. Damos un momento.
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getSession()
      if (alive) setReady(!!data?.session)
    }, 800)
    return () => { alive = false; clearTimeout(t) }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (pass.length < 6) return toast.error('La contraseña tiene que tener al menos 6 caracteres')
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: pass })
      if (error) throw error
      toast.success('Listo, contraseña cambiada')
      navigate('/select')
    } catch {
      toast.error('No se pudo cambiar. Pedí un link nuevo.')
    } finally {
      setLoading(false)
    }
  }

  const sup = supportLink('hola! necesito ayuda para recuperar mi contraseña de Momentum')

  return (
    <div className="barber-bg min-h-screen flex items-center justify-center bg-dark-100 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <BarberPoleMark size={56} className="mb-4" />
          <h1 className="font-display text-3xl text-cream tracking-tight">Nueva contraseña</h1>
        </div>
        <div className="card">
          {ready === null && <p className="text-cream/50 text-sm text-center">Verificando el link...</p>}
          {ready === false && (
            <div className="text-center">
              <p className="text-cream/70 text-sm mb-4">El link venció o ya se usó. Pedí uno nuevo desde «¿Olvidaste tu contraseña?».</p>
              <button onClick={() => navigate('/login')} className="btn-gold w-full">Volver a iniciar sesión</button>
            </div>
          )}
          {ready && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="label">Elegí tu nueva contraseña</label>
                <div className="relative">
                  <input type={show ? 'text' : 'password'} className="input-dark pr-11" placeholder="Mínimo 6 caracteres"
                         value={pass} onChange={e => setPass(e.target.value)} autoComplete="new-password" autoFocus />
                  <button type="button" onClick={() => setShow(v => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-cream/40 hover:text-cream/70">
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-gold w-full">
                {loading ? 'Guardando...' : 'Guardar y entrar'}
              </button>
            </form>
          )}
        </div>
        {sup && (
          <a href={sup} target="_blank" rel="noreferrer" className="block text-center text-cream/40 hover:text-cream text-xs mt-5">
            ¿Problemas? Hablar con soporte
          </a>
        )}
      </div>
    </div>
  )
}
