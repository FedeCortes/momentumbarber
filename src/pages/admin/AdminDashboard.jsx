import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingBag, Users, TrendingUp, Moon, FileText, ArrowRight, AlertCircle, ReceiptText, Contact } from 'lucide-react'
import { customerGrowth } from '../../lib/customers'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import SetupGuide from '../../components/saas/SetupGuide'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

// Reintenta una consulta ante fallos transitorios de red
async function withRetry(build, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await build()
      if (!res.error) return res
    } catch { /* red */ }
    if (i < tries - 1) await new Promise(r => setTimeout(r, 500 * (i + 1)))
  }
  return { data: null, count: 0, error: true }
}

export default function AdminDashboard() {
  const { tenant } = useAuth()
  const simple = tenant?.plan === 'saas' // versión simple para barberías nuevas; las de siempre ven todo
  const [stats, setStats] = useState({ todaySales: 0, todayTotal: 0, monthTotal: 0, barberCount: 0, todayDrafts: 0, todayShop: 0, monthExpenses: 0 })
  const [loading, setLoading] = useState(true)
  const [growth, setGrowth] = useState(null) // clientes nuevos; null = cargando o falló (no se muestra)
  const today = format(new Date(), 'yyyy-MM-dd')
  const month = format(new Date(), 'yyyy-MM')

  const loadStats = useCallback(async () => {
    setLoading(true)
    try {
      const [salesDay, salesMonth, barbers, drafts, expensesMonth] = await Promise.all([
        withRetry(() => supabase.from('sales').select('total, shop_earnings').eq('tenant_id', tenant.id).eq('sale_date', today)),
        withRetry(() => supabase.from('sales').select('total').eq('tenant_id', tenant.id).gte('sale_date', month + '-01')),
        withRetry(() => supabase.from('barbers').select('id', { count: 'exact' }).eq('tenant_id', tenant.id).eq('is_active', true)),
        withRetry(() => supabase.from('drafts').select('id', { count: 'exact' }).eq('tenant_id', tenant.id).eq('draft_date', today)),
        withRetry(() => supabase.from('expenses').select('total_price').eq('tenant_id', tenant.id).gte('expense_date', month + '-01')),
      ])

      const todayTotal = (salesDay.data || []).reduce((s, r) => s + Number(r.total), 0)
      const todayShop  = (salesDay.data || []).reduce((s, r) => s + Number(r.shop_earnings), 0)
      const monthTotal = (salesMonth.data || []).reduce((s, r) => s + Number(r.total), 0)
      const monthExpenses = (expensesMonth.data || []).reduce((s, r) => s + Number(r.total_price), 0)

      setStats({
        todaySales:    salesDay.data?.length || 0,
        todayTotal,
        todayShop,
        monthTotal,
        barberCount:  barbers.count || 0,
        todayDrafts:  drafts.count || 0,
        monthExpenses,
      })
    } finally {
      setLoading(false)
    }
  }, [tenant?.id, today, month])

  useEffect(() => {
    if (!tenant?.id) return
    loadStats()
  }, [tenant?.id, loadStats])

  // Clientes nuevos: carga aparte, si falla el dashboard se ve igual
  useEffect(() => {
    if (!tenant?.id) return
    let alive = true
    customerGrowth(tenant.id, month + '-01')
      .then(g => { if (alive) setGrowth(g) })
      .catch(() => {})
    return () => { alive = false }
  }, [tenant?.id, month])

  const todayLabel = format(new Date(), "EEEE d 'de' MMMM", { locale: es })

  return (
    <div>
      {/* Header */}
      <div className="mb-7">
        <p className="page-eyebrow capitalize">{todayLabel}</p>
        <h1 className="section-title">{tenant?.name}</h1>
      </div>

      {/* Guía de arranque (solo barberías nuevas; las de siempre no la ven) */}
      {simple && <SetupGuide tenant={tenant} />}

      {/* Aviso de registros de barberos hoy */}
      {stats.todayDrafts > 0 && (
        <Link to="/admin/drafts" className="flex items-center gap-3 bg-amber-500/8 border border-amber-500/20 rounded-2xl px-4 py-3 mb-5 hover:border-amber-500/40 transition-colors group">
          <AlertCircle size={18} className="text-amber-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-amber-400 text-sm font-medium">{stats.todayDrafts} registro{stats.todayDrafts > 1 ? 's' : ''} de barberos hoy</p>
            <p className="text-amber-400/50 text-xs">Tocar para comparar con lo oficial</p>
          </div>
          <ArrowRight size={15} className="text-amber-400/40 group-hover:text-amber-400/80 transition-colors" />
        </Link>
      )}

      {/* KPIs del día */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 mb-6">
          {[...Array(3)].map((_, i) => (
            <div key={i} className={`stat-card ${i === 0 ? 'col-span-2' : ''} animate-pulse`}>
              <div className="h-3 bg-dark-400/60 rounded w-20 mb-2" />
              <div className="h-8 bg-dark-400/40 rounded w-32" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 mb-7">
          {/* Hero stat */}
          <div className="stat-card col-span-2 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-gold/4 rounded-full -translate-y-12 translate-x-12 pointer-events-none" />
            <span className="stat-label">Recaudado hoy</span>
            <span className="stat-value text-4xl">${stats.todayTotal.toLocaleString('es-AR')}</span>
            <div className="flex items-center gap-4 mt-1">
              <span className="text-cream/30 text-xs">{stats.todaySales} venta{stats.todaySales !== 1 ? 's' : ''}</span>
              {stats.todayShop > 0 && (
                <span className="text-cream/30 text-xs">Local: <span className="text-cream/50">${stats.todayShop.toLocaleString('es-AR')}</span></span>
              )}
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-label">Este mes</span>
            <span className="font-display text-2xl text-cream">${stats.monthTotal.toLocaleString('es-AR')}</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Gastos mes</span>
            <span className="font-display text-2xl text-red-400/85">${stats.monthExpenses.toLocaleString('es-AR')}</span>
          </div>
        </div>
      )}

      {/* Clientes nuevos */}
      {growth && !simple && (
        <Link to="/admin/customers" className="card-hover flex items-center gap-4 mb-7 group">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center border text-emerald-400 bg-emerald-500/12 border-emerald-500/20 shrink-0">
            <Contact size={18} />
          </div>
          {growth.since ? (
            <div className="flex-1 grid grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <p className="stat-label">Clientes nuevos este mes</p>
                <p className="font-display text-2xl text-emerald-400">{growth.newMonth}</p>
              </div>
              <div className="min-w-0">
                <p className="stat-label">Nuevos desde el {format(new Date(growth.since + 'T12:00:00'), 'd/M/yy')}</p>
                <p className="font-display text-2xl text-cream">{growth.newTotal}</p>
              </div>
            </div>
          ) : (
            <div className="flex-1 min-w-0">
              <p className="text-cream font-medium text-sm">Clientes</p>
              <p className="text-cream/35 text-xs leading-snug">Cargá el cliente en cada venta y acá vas a ver cuántos nuevos se suman.</p>
            </div>
          )}
          <ArrowRight size={13} className="text-cream/15 group-hover:text-cream/35 transition-colors shrink-0" />
        </Link>
      )}

      {/* Acceso rápido */}
      <p className="page-eyebrow mb-3">Acceso rápido</p>
      <div className="grid grid-cols-2 gap-3">
        {[
          { to: '/admin/sales',   label: 'Nueva venta',     sub: 'Registrar un servicio', icon: ShoppingBag, accent: 'text-gold bg-gold/12 border-gold/20' },
          { to: '/admin/drafts',  label: 'Registros',       sub: 'Ventas oficiales del día', icon: FileText,   accent: 'text-amber-400 bg-amber-500/12 border-amber-500/20' },
          { to: '/admin/expenses', label: 'Gastos',          sub: 'Egresos separados del cierre', icon: ReceiptText, accent: 'text-red-400 bg-red-500/12 border-red-500/20' },
          { to: '/admin/closing', label: 'Cierre',          sub: 'Resumen y distribución', icon: Moon,       accent: 'text-purple-400 bg-purple-500/12 border-purple-500/20' },
          { to: '/admin/stats',   label: 'Estadísticas',    sub: 'Análisis de ventas',     icon: TrendingUp,  accent: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/20' },
          { to: '/admin/barbers', label: 'Barberos',        sub: `${stats.barberCount} activos`, icon: Users, accent: 'text-blue-400 bg-blue-500/12 border-blue-500/20' },
        ].map(({ to, label, sub, icon: Icon, accent }) => (
          <Link key={to} to={to} className="card-hover flex flex-col gap-3 group">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${accent}`}>
              <Icon size={18} />
            </div>
            <div className="flex-1">
              <p className="text-cream font-medium text-sm mb-0.5">{label}</p>
              <p className="text-cream/35 text-xs leading-snug">{sub}</p>
            </div>
            <ArrowRight size={13} className="text-cream/15 group-hover:text-cream/35 transition-colors self-end" />
          </Link>
        ))}
      </div>
    </div>
  )
}
