import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, Copy, MessageCircle, Rocket } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'

// Guía de arranque para barberías nuevas (plan SaaS): 6 pasos cortos para dejarla andando en ~20 minutos.
// Cada paso se tilda solo cuando el dato ya está cargado. Desaparece cuando está todo listo.
const SHARED_KEY = 'mb_link_compartido'

export default function SetupGuide({ tenant }) {
  const [st, setSt] = useState(null)
  const [shared, setShared] = useState(() => {
    try { return localStorage.getItem(SHARED_KEY) === tenant?.id } catch { return false }
  })

  useEffect(() => {
    if (!tenant?.id) return
    let alive = true
    ;(async () => {
      const [services, barbers, cfg, hours] = await Promise.all([
        supabase.from('services').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true),
        supabase.from('barbers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id).eq('is_active', true),
        supabase.from('tenant_config').select('logo_url, rsv_enabled, rsv_alias, rsv_cbu, rsv_pay_link').eq('tenant_id', tenant.id).maybeSingle(),
        supabase.from('rsv_hours').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant.id),
      ])
      if (!alive) return
      const c = cfg.data || {}
      setSt({
        logo: !!c.logo_url,
        services: (services.count || 0) > 0,
        barbers: (barbers.count || 0) > 0,
        hours: (hours.count || 0) > 0,
        payment: !!(c.rsv_alias?.trim() || c.rsv_cbu?.trim() || c.rsv_pay_link?.trim()),
        live: !!c.rsv_enabled,
      })
    })().catch(() => {})
    return () => { alive = false }
  }, [tenant?.id])

  if (!st) return null

  const link = `${window.location.origin}/reservar/${tenant.slug}`
  const steps = [
    { done: st.logo, title: 'Subí tu logo', time: '2 min', to: '/admin/config',
      how: 'Configuración → «Logo de la barbería». Una foto del cartel o del Instagram sirve.' },
    { done: st.services, title: 'Cargá tus servicios y precios', time: '5 min', to: '/admin/config',
      how: 'Configuración → Servicios. Ej.: Corte $9.000, Corte + barba $12.000.' },
    { done: st.barbers, title: 'Sumá a tus barberos', time: '5 min', to: '/admin/barbers',
      how: 'Barberos → «Nuevo». Nombre y qué % se lleva de cada corte. Si atendés solo, cargate a vos.' },
    { done: st.hours, title: 'Poné los horarios de cada barbero', time: '3 min', to: '/admin/turnos?tab=agenda',
      how: 'Reservas → Agenda → tocá cada barbero y marcá qué días y horas atiende.' },
    { done: st.payment && st.live, title: 'Activá los turnos online con seña', time: '3 min', to: '/admin/turnos?tab=settings',
      how: 'Reservas → Ajustes: cargá tu alias o link de pago para la seña y prendé «Reservas online».' },
    { done: shared, title: 'Compartí tu link de turnos', time: '2 min', share: true,
      how: 'Ponelo en la bio de Instagram y en tu estado de WhatsApp. Desde ahí los turnos entran solos.' },
  ]
  const doneCount = steps.filter(s => s.done).length
  if (doneCount === steps.length) return null
  const next = steps.findIndex(s => !s.done)

  function markShared() {
    setShared(true)
    try { localStorage.setItem(SHARED_KEY, tenant.id) } catch {}
  }
  function copyLink() {
    navigator.clipboard?.writeText(link)
    toast.success('Link copiado')
    markShared()
  }
  const waShare = `https://wa.me/?text=${encodeURIComponent(`Sacá tu turno en ${tenant.name} acá 👉 ${link}`)}`

  return (
    <div className="card mb-7 border border-gold/25">
      <div className="flex items-center gap-3 mb-1">
        <Rocket size={18} className="text-gold shrink-0" />
        <p className="text-cream font-semibold">Dejá tu barbería andando</p>
        <span className="ml-auto text-xs text-cream/45">{doneCount} de {steps.length}</span>
      </div>
      <p className="text-cream/45 text-xs mb-3">6 pasos cortos · unos 20 minutos en total</p>
      <div className="h-1.5 rounded-full bg-dark-400/60 mb-4 overflow-hidden">
        <div className="h-full bg-gold rounded-full transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      <ol className="flex flex-col gap-2">
        {steps.map((s, i) => {
          const isNext = i === next
          const body = (
            <div className={`flex items-start gap-3 rounded-xl px-3 py-2.5 border transition-colors ${
              s.done ? 'border-transparent opacity-55' : isNext ? 'border-gold/40 bg-gold/8' : 'border-dark-400/50'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                s.done ? 'bg-emerald-500/20 text-emerald-400' : isNext ? 'bg-gold text-dark-100' : 'bg-dark-400/60 text-cream/50'}`}>
                {s.done ? <Check size={13} /> : i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${s.done ? 'text-cream/60 line-through' : 'text-cream'}`}>
                  {s.title} <span className="text-cream/35 font-normal text-xs">· {s.time}</span>
                </p>
                {!s.done && (isNext || s.share) && <p className="text-cream/50 text-xs mt-0.5">{s.how}</p>}
                {!s.done && s.share && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button onClick={copyLink} className="text-xs px-3 py-1.5 rounded-lg border border-dark-400 text-cream/70 hover:text-cream flex items-center gap-1.5">
                      <Copy size={12} /> Copiar link
                    </button>
                    <a href={waShare} target="_blank" rel="noreferrer" onClick={markShared}
                       className="text-xs px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 flex items-center gap-1.5">
                      <MessageCircle size={12} /> Mandar por WhatsApp
                    </a>
                  </div>
                )}
              </div>
              {!s.done && s.to && <ChevronRight size={16} className="text-cream/30 shrink-0 mt-1" />}
            </div>
          )
          return <li key={s.title}>{!s.done && s.to ? <Link to={s.to}>{body}</Link> : body}</li>
        })}
      </ol>
    </div>
  )
}
