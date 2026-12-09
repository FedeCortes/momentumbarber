import { useEffect, useState } from 'react'
import { Moon, Share2, Download, Scissors, ShoppingBag, Droplets, ArrowRightLeft, Banknote, Minus, Equal, Percent, Coins, AlertTriangle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { customerStatsForRange } from '../../lib/customers'
import { useAuth } from '../../context/AuthContext'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import EmptyState from '../../components/ui/EmptyState'
import DateRangePicker, { dateRangeLabel } from '../../components/ui/DateRangePicker'
import Modal from '../../components/ui/Modal'
import { groupByPct, groupProductsByPct, groupDrinksByPct } from '../../lib/earnings'
import { qAll } from '../../lib/query'
import ClosingBookings from '../../components/booking/ClosingBookings'
import toast from 'react-hot-toast'

function fmt(n) { return Number(n || 0).toLocaleString('es-AR') }

function CountButton({ count, onClick }) {
  return (
    <button
      onClick={onClick}
      className="underline decoration-dotted underline-offset-2 hover:text-cream transition-colors"
    >
      {count} {count === 1 ? 'venta' : 'ventas'}
    </button>
  )
}

function SaleDetailRow({ sale, barbers, paymentMethods, showBarber, showDate }) {
  const pm     = paymentMethods.find(p => p.id === sale.payment_method_id)
  const barber = barbers.find(b => b.id === sale.barber_id)
  const items  = sale.sale_items || []
  const itemsLabel = items.map(it => it.quantity > 1 ? `${it.name} ×${it.quantity}` : it.name).join(', ')
  const total = Number(sale.total_services || 0) + Number(sale.total_products || 0) + Number(sale.total_drinks || 0) + Number(sale.tip || 0) + Number(sale.surcharge_amt || 0)

  return (
    <div className="flex items-center justify-between gap-3 py-3 border-b border-dark-400/30 last:border-0">
      <div className="min-w-0">
        <p className="text-cream text-sm truncate">{itemsLabel || 'Sin ítems'}</p>
        <div className="flex flex-wrap gap-x-2 text-cream/35 text-xs mt-0.5">
          {showDate && <span className="capitalize">{format(new Date(sale.sale_date + 'T12:00:00'), 'd MMM', { locale: es })}</span>}
          {format(new Date(sale.created_at), 'yyyy-MM-dd') === sale.sale_date
            ? <span>{format(new Date(sale.created_at), 'HH:mm')}</span>
            : <span className="text-amber-400/70">cargada el {format(new Date(sale.created_at), 'd MMM HH:mm', { locale: es })}</span>}
          {showBarber && barber && <span>· {barber.name}</span>}
          <span>· {pm?.name || '—'}</span>
          {Number(sale.tip) > 0 && <span className="text-gold/50">· propina ${fmt(sale.tip)}</span>}
        </div>
      </div>
      <span className="text-cream font-medium text-sm shrink-0">${fmt(total)}</span>
    </div>
  )
}

function SectionLabel({ children }) {
  return (
    <p className="text-cream/35 text-xs uppercase tracking-widest font-semibold mb-3">{children}</p>
  )
}

function ExcludedRow({ icon: Icon, label, amount }) {
  return (
    <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
      <div className="flex items-center gap-2 min-w-0">
        <Icon size={11} className="text-red-400/40 shrink-0" />
        <div className="min-w-0">
          <p className="text-cream/35 text-xs">{label}</p>
          <p className="text-cream/20 text-[11px]">No le corresponde, queda 100% en el local</p>
        </div>
      </div>
      <span className="text-red-400/60 text-sm shrink-0">-${fmt(amount)}</span>
    </div>
  )
}

// Comisión de servicios — una línea por cada % con el que se pagó
function CommissionRows({ rates, commission, svcs, barber }) {
  if (rates.length > 1) {
    return (
      <>
        {rates.map(r => (
          <div key={r.pct} className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
            <div className="flex items-center gap-2 min-w-0">
              <Percent size={11} className="text-violet-300/70 shrink-0" />
              <div className="min-w-0">
                <p className="text-cream/60 text-xs">Servicios al {r.pct}%</p>
                <p className="text-cream/25 text-[11px]">Sobre ${fmt(r.amount)}</p>
              </div>
            </div>
            <span className="text-cream/70 text-sm shrink-0">${fmt(r.barberAmt)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between px-4 py-3 border-b border-dark-400/30 bg-dark-400/25">
          <div className="flex items-center gap-2 min-w-0">
            <Equal size={12} className="text-cream/45 shrink-0" />
            <div className="min-w-0">
              <p className="text-cream font-medium text-xs">Comisión total</p>
              <p className="text-cream/30 text-[11px]">Sobre ${fmt(svcs)} en servicios</p>
            </div>
          </div>
          <span className="text-cream font-semibold text-sm shrink-0">${fmt(commission)}</span>
        </div>
      </>
    )
  }

  const pct = rates[0]?.pct ?? Number(barber.commission_pct)
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-dark-400/30 bg-dark-400/25">
      <div className="flex items-center gap-2 min-w-0">
        <Equal size={12} className="text-cream/45 shrink-0" />
        <div className="min-w-0">
          <p className="text-cream font-medium text-xs">Comisión ({pct}%)</p>
          <p className="text-cream/30 text-[11px]">Sobre ${fmt(svcs)} en servicios</p>
        </div>
      </div>
      <span className="text-cream font-semibold text-sm shrink-0">${fmt(commission)}</span>
    </div>
  )
}

// Detalle de Vitrina / Bebidas en «Para el local»: clientes + consumo de barberos
function shopSub(fromClients, fromBarbers, barberCut) {
  const parts = []
  if (fromBarbers > 0) parts.push(`Clientes $${fmt(fromClients)} + consumo de barberos $${fmt(fromBarbers)}`)
  if (barberCut > 0) parts.push(`$${fmt(barberCut)} pagado a barberos en comisiones`)
  return parts.length ? parts.join(' · ') : '100% local'
}

function MoneyRow({ label, sub, amount, highlight, icon: Icon }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-dark-400/40 last:border-0">
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && (
          <div className="w-7 h-7 rounded-lg bg-dark-300 flex items-center justify-center shrink-0">
            <Icon size={13} className="text-cream/40" />
          </div>
        )}
        <div className="min-w-0">
          <p className={`text-sm ${highlight ? 'text-cream font-medium' : 'text-cream/65'}`}>{label}</p>
          {sub && <p className="text-cream/30 text-xs">{sub}</p>}
        </div>
      </div>
      <span className={`font-medium text-sm ml-4 shrink-0 ${highlight ? 'text-gold' : 'text-cream/70'}`}>
        ${fmt(amount)}
      </span>
    </div>
  )
}

export default function DayClosingPage() {
  const { tenant } = useAuth()
  const simple = tenant?.plan === 'saas' // versión simple para barberías nuevas; las de siempre ven todo
  const today = format(new Date(), 'yyyy-MM-dd')
  const [from, setFrom] = useState(today)
  const [to, setTo]     = useState(today)
  const [sales, setSales]               = useState([])
  const [barberPurchases, setBarberPurchases] = useState([])
  const [barbers, setBarbers]           = useState([])
  const [paymentMethods, setPaymentMethods] = useState([])
  const [loading, setLoading]           = useState(true)
  const [loadError, setLoadError]       = useState(false)
  const [reloadKey, setReloadKey]       = useState(0)
  const [shared, setShared]             = useState(false)
  const [detail, setDetail]             = useState(null) // { title, sales, showBarber }
  const [custStats, setCustStats]       = useState(null) // { attended, newIds, customers } | null si no cargó

  // Una sola carga con reintento (antes: dos cargas sueltas, sin manejo de error)
  useEffect(() => {
    if (!tenant?.id) return
    let alive = true
    setLoading(true)
    setLoadError(false)
    ;(async () => {
      try {
        const [b, pm, salesData, purchasesData] = await qAll([
          s => s.from('barbers').select('*').eq('tenant_id', tenant.id),
          s => s.from('payment_methods').select('*').eq('tenant_id', tenant.id),
          s => s.from('sales').select('*, sale_items(*)').eq('tenant_id', tenant.id)
                .gte('sale_date', from).lte('sale_date', to).order('sale_date', { ascending: false }),
          s => s.from('barber_purchases').select('*').eq('tenant_id', tenant.id)
                .gte('purchase_date', from).lte('purchase_date', to),
        ])
        if (!alive) return
        setBarbers(b || [])
        setPaymentMethods(pm || [])
        setSales(salesData || [])
        setBarberPurchases(purchasesData || [])
      } catch {
        if (alive) setLoadError(true)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [tenant?.id, from, to, reloadKey])

  function load() { setReloadKey(k => k + 1) }

  // Clientes atendidos y nuevos del período. Va aparte: si falla, el cierre se ve igual.
  useEffect(() => {
    if (!tenant?.id) return
    let alive = true
    setCustStats(null)
    customerStatsForRange(tenant.id, sales, from)
      .then(r => { if (alive) setCustStats(r) })
      .catch(() => {})
    return () => { alive = false }
  }, [tenant?.id, sales, from])

  // ── Totales globales ── (incluye recargo: es plata que efectivamente cobró el local al cliente)
  const saleTotal = s => Number(s.total_services || 0) + Number(s.total_products || 0) + Number(s.total_drinks || 0) + Number(s.tip || 0) + Number(s.surcharge_amt || 0)
  // Consumo personal de barberos (precio especial) — entra al local, se descuenta a cada barbero
  const totalConsumption = barberPurchases.reduce((sum, p) => sum + Number(p.subtotal || 0), 0)
  // Separado por tipo: lo que consumen los barberos se suma a Bebidas / Vitrina del local
  const isDrinkPurchase = p => p.item_type === 'drink'
  const consumptionDrinks   = barberPurchases.filter(isDrinkPurchase).reduce((sum, p) => sum + Number(p.subtotal || 0), 0)
  const consumptionProducts = totalConsumption - consumptionDrinks
  const grandTotal     = sales.reduce((sum, s) => sum + saleTotal(s), 0) + totalConsumption
  // Ventas que vinieron de un turno reservado online (ya pagadas por adelantado)
  const reservedSales = sales.filter(x => x.booking_id)
  const reservedTotal = reservedSales.reduce((a, x) => a + saleTotal(x), 0)
  const totalProducts  = sales.reduce((sum, s) => sum + Number(s.total_products || 0), 0)
  const totalDrinks    = sales.reduce((sum, s) => sum + Number(s.total_drinks || 0), 0)
  const totalTips      = sales.reduce((sum, s) => sum + Number(s.tip || 0), 0)
  const totalSurcharge = sales.reduce((sum, s) => sum + Number(s.surcharge_amt || 0), 0)
  const totalShop      = sales.reduce((sum, s) => sum + Number(s.shop_earnings || 0), 0) + totalConsumption
  const totalServicesAll = sales.reduce((sum, s) => sum + Number(s.total_services || 0), 0)
  // Propinas de ventas sin barbero: quedan para el local
  const shopTips = sales.filter(s => !s.barber_id).reduce((sum, s) => sum + Number(s.tip || 0), 0)
  // Comisión pagada a barberos por productos de vitrina con % propio (por defecto, vitrina es 100% local)
  const productBarberCut = groupProductsByPct(sales.flatMap(s => s.sale_items || [])).reduce((sum, g) => sum + g.barberAmt, 0)
  const shopFromProducts = totalProducts - productBarberCut
  // Comisión pagada a barberos por bebidas con % propio (por defecto, bebidas es 100% local)
  const drinkBarberCut = groupDrinksByPct(sales.flatMap(s => s.sale_items || [])).reduce((sum, g) => sum + g.barberAmt, 0)
  const shopFromDrinks = totalDrinks - drinkBarberCut
  // Lo que muestra el cierre en Vitrina / Bebidas: ventas a clientes + consumo de barberos
  const localProducts = shopFromProducts + consumptionProducts
  const localDrinks   = shopFromDrinks + consumptionDrinks
  // Lo que retiene el local de los servicios: su % de comisión + servicios de ventas sin barbero (100% local)
  const shopFromServices = totalShop - shopFromProducts - shopFromDrinks - totalSurcharge - shopTips - totalConsumption
  // Lo que efectivamente se les pagó a los barberos por comisión de servicios (sin contar propinas)
  const totalBarberServiceCommission = totalServicesAll - shopFromServices

  // ── Métodos de pago ──
  const byPayment = paymentMethods.map(pm => {
    const pmSales = sales.filter(s => s.payment_method_id === pm.id)
    return { name: pm.name, total: pmSales.reduce((sum, s) => sum + saleTotal(s), 0), count: pmSales.length, sales: pmSales }
  }).filter(p => p.count > 0)

  const surchargeMethods = paymentMethods.filter(pm =>
    Number(pm.surcharge_pct) > 0 && sales.some(s => s.payment_method_id === pm.id && Number(s.surcharge_amt) > 0)
  )

  // ── Por barbero ──
  const byBarber = barbers.map(b => {
    const bSales = sales.filter(s => s.barber_id === b.id)
    const bPurchases   = barberPurchases.filter(p => p.barber_id === b.id)
    const consumption  = bPurchases.reduce((sum, p) => sum + Number(p.subtotal || 0), 0)
    const consDrinks   = bPurchases.filter(isDrinkPurchase).reduce((sum, p) => sum + Number(p.subtotal || 0), 0)
    const consProducts = consumption - consDrinks
    if (!bSales.length && !consumption) return null
    const svcs      = bSales.reduce((sum, s) => sum + Number(s.total_services || 0), 0)
    const products  = bSales.reduce((sum, s) => sum + Number(s.total_products || 0), 0)
    const drinks    = bSales.reduce((sum, s) => sum + Number(s.total_drinks || 0), 0)
    const tips      = bSales.reduce((sum, s) => sum + Number(s.tip || 0), 0)
    const earnings  = bSales.reduce((sum, s) => sum + Number(s.barber_earnings || 0), 0)
    const surcharge = bSales.reduce((sum, s) => sum + Number(s.surcharge_amt || 0), 0)
    // Desglose por % aplicado; la comisión sale de lo guardado, no se recalcula
    const bItems = bSales.flatMap(s => s.sale_items || [])
    const rates      = groupByPct(bItems, b)
    // Comisión de vitrina y bebidas (si tiene % propio en algún ítem) — aparte de la de servicios
    const productCommission = groupProductsByPct(bItems).reduce((sum, g) => sum + g.barberAmt, 0)
    const drinkCommission   = groupDrinksByPct(bItems).reduce((sum, g) => sum + g.barberAmt, 0)
    const commission = earnings - tips - productCommission - drinkCommission
    // Lo que efectivamente se le paga: comisión + propinas, menos lo que consumió a precio de barbero
    const netEarnings = earnings - consumption
    return { barber: b, count: bSales.length, svcs, products, drinks, tips, earnings, surcharge, rates, commission, productCommission, drinkCommission, consumption, consDrinks, consProducts, netEarnings, sales: bSales }
  }).filter(Boolean)

  // ── Ventas sin barbero ──
  const noBarberSales = sales.filter(s => !s.barber_id)
  const noBarberTotal = noBarberSales.reduce((sum, s) => sum + Number(s.total_services || 0), 0)

  const isSingle = from === to

  // ── Resumen de texto para copiar ──
  function buildText() {
    const isSingle = from === to
    const label = isSingle
      ? format(new Date(from + 'T12:00:00'), "EEEE d 'de' MMMM yyyy", { locale: es })
      : `${format(new Date(from + 'T12:00:00'), "d MMM", { locale: es })} → ${format(new Date(to + 'T12:00:00'), "d MMM yyyy", { locale: es })}`

    const lines = [
      `✂️ CIERRE — ${label.toUpperCase()}`,
      `📍 ${tenant?.name}`,
      ``,
      `💰 TOTAL: $${fmt(grandTotal)}  (${sales.length} ${sales.length === 1 ? 'venta' : 'ventas'})`,
    ]

    if (byPayment.length) {
      byPayment.forEach(p => lines.push(`   ${p.name}: $${fmt(p.total)}`))
    }
    if (reservedSales.length) {
      lines.push(`   📅 Turnos reservados (ya pagados): ${reservedSales.length} · $${fmt(reservedTotal)}`)
    }

    if (byBarber.length) {
      lines.push(``, `👤 A PAGAR:`)
      byBarber.forEach(({ barber, count, svcs, tips, earnings, rates, commission, productCommission, drinkCommission, consumption, consDrinks, consProducts, netEarnings }) => {
        const rateLabel = rates.length > 1
          ? `comisión mixta: ${rates.map(r => `${r.pct}%`).join(' / ')}`
          : `${rates[0]?.pct ?? barber.commission_pct}% comisión`
        lines.push(``, `${barber.name} (${rateLabel})`)
        lines.push(`   Servicios (${count}): $${fmt(svcs)}`)
        if (rates.length > 1) rates.forEach(r => lines.push(`      ${r.pct}% sobre $${fmt(r.amount)} → $${fmt(r.barberAmt)}`))
        lines.push(`   Comisión:         $${fmt(commission)}`)
        if (productCommission > 0) lines.push(`   Comisión vitrina: $${fmt(productCommission)}`)
        if (drinkCommission > 0) lines.push(`   Comisión bebidas: $${fmt(drinkCommission)}`)
        if (tips > 0) lines.push(`   Propinas:         $${fmt(tips)}`)
        if (consumption > 0) lines.push(`   Consumo propio:   -$${fmt(consumption)}${consDrinks > 0 && consProducts > 0 ? ` (bebidas $${fmt(consDrinks)} · vitrina $${fmt(consProducts)})` : consDrinks > 0 ? ' (bebidas)' : ' (vitrina)'}`)
        lines.push(`   → COBRAR:          $${fmt(netEarnings)}`)
      })
    }

    lines.push(
      ``, `🏪 LOCAL: $${fmt(totalShop)}`,
      shopFromServices > 0 ? `   Servicios (comisión${noBarberSales.length ? ' + sin barbero' : ''}): $${fmt(shopFromServices)}` : null,
      shopTips > 0 ? `   Propinas sin barbero: $${fmt(shopTips)}` : null,
      (totalProducts > 0 || consumptionProducts > 0) ? `   Vitrina:            $${fmt(localProducts)}${consumptionProducts > 0 ? ` (incluye $${fmt(consumptionProducts)} consumo barberos)` : ''}${productBarberCut > 0 ? ` (+ $${fmt(productBarberCut)} a barberos)` : ''}` : null,
      (totalDrinks > 0 || consumptionDrinks > 0)     ? `   Bebidas:            $${fmt(localDrinks)}${consumptionDrinks > 0 ? ` (incluye $${fmt(consumptionDrinks)} consumo barberos)` : ''}${drinkBarberCut > 0 ? ` (+ $${fmt(drinkBarberCut)} a barberos)` : ''}` : null,
      totalSurcharge > 0 ? `   Recargo pagos:      $${fmt(totalSurcharge)}` : null,
    )

    if (custStats && custStats.attended.length > 0 && !simple) {
      lines.push(``, `👥 CLIENTES: ${custStats.attended.length} con nombre · ${custStats.newIds.size} nuevo${custStats.newIds.size === 1 ? '' : 's'}`)
    }

    return lines.filter(l => l !== null).join('\n')
  }

  function downloadText(text, filename) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleShare() {
    const text     = buildText()
    const isSingle = from === to
    const label    = isSingle
      ? format(new Date(from + 'T12:00:00'), "dd-MM-yyyy", { locale: es })
      : `${format(new Date(from + 'T12:00:00'), "dd-MM", { locale: es })}_${format(new Date(to + 'T12:00:00'), "dd-MM-yyyy", { locale: es })}`
    const filename = `cierre_${label}.txt`

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Cierre de caja', text })
        setShared(true)
        setTimeout(() => setShared(false), 2500)
        return
      } catch {
        // usuario canceló o falla → fallback a descarga
      }
    }

    downloadText(text, filename)
    setShared(true)
    setTimeout(() => setShared(false), 2500)
    toast.success('Resumen descargado')
  }

  return (
    <div className="pb-8">
      {/* Header */}
      <div className="mb-5">
        <h1 className="section-title mb-0.5">Cierre</h1>
        <p className="section-sub capitalize">{dateRangeLabel(from, to)}</p>
      </div>
      <DateRangePicker from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t) }} />

      {/* Turnos reservados online: detalle y carga a ventas (no aparece si no hay) */}
      {!loading && !loadError && (
        <div className="mt-5">
          <ClosingBookings tenantId={tenant?.id} tenantSlug={tenant?.slug} tenantName={tenant?.name} from={from} to={to} sales={sales} onChanged={load} />
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 border-2 border-gold border-t-transparent rounded-full animate-spin mt-6" />
        </div>
      ) : loadError ? (
        <div className="card flex flex-col items-center text-center gap-3 py-10 mt-5">
          <AlertTriangle size={22} className="text-amber-400" />
          <p className="text-cream/70 text-sm">No se pudo cargar. Puede ser la conexión.</p>
          <button onClick={load} className="btn-outline-gold text-sm">Reintentar</button>
        </div>
      ) : sales.length === 0 && barberPurchases.length === 0 ? (
        <EmptyState
          icon={Moon}
          title="Sin ventas registradas"
          description="No hay ventas oficiales para este período"
        />
      ) : (
        <div className="mt-5 flex flex-col gap-5">

          {/* ── TOTAL RECAUDADO ── */}
          <div className="card">
            <p className="text-cream/40 text-xs uppercase tracking-wider mb-1">Total recaudado</p>
            <p className="font-display text-4xl text-gold">${fmt(grandTotal)}</p>
            <p className="text-cream/30 text-xs mt-1">
              <CountButton count={sales.length} onClick={() => setDetail({ title: 'Todas las ventas', sales, showBarber: true })} />
            </p>
            {reservedSales.length > 0 && (
              <p className="text-gold/80 text-xs mt-1.5">
                Incluye <CountButton count={reservedSales.length} onClick={() => setDetail({ title: 'Turnos reservados', sales: reservedSales, showBarber: true })} />{' '}
                de turnos reservados: ${fmt(reservedTotal)} cobrados por adelantado
              </p>
            )}

            {byPayment.length > 0 && (
              <div className="flex gap-3 pt-4 mt-4 border-t border-dark-400/40">
                {byPayment.map(pm => {
                  const isCash = pm.name.toLowerCase().includes('efectivo')
                  return (
                    <div key={pm.name} className="flex-1 bg-dark-300/60 rounded-xl px-3 py-2.5">
                      <div className="flex items-center gap-1.5 mb-1">
                        {isCash
                          ? <Banknote size={12} className="text-emerald-400/70" />
                          : <ArrowRightLeft size={12} className="text-blue-400/70" />
                        }
                        <span className="text-cream/40 text-xs">{pm.name}</span>
                      </div>
                      <p className="font-medium text-cream text-base">${fmt(pm.total)}</p>
                      <p className="text-cream/25 text-xs">
                        <CountButton count={pm.count} onClick={() => setDetail({ title: pm.name, sales: pm.sales, showBarber: true })} />
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ── A PAGARLE A CADA BARBERO ── */}
          {byBarber.length > 0 && (
            <div>
              <SectionLabel>A pagarle a cada barbero</SectionLabel>
              <div className="flex flex-col gap-3">
                {byBarber.map(({ barber, count, svcs, products, drinks, tips, earnings, surcharge, rates, commission, productCommission, drinkCommission, consumption, consDrinks, consProducts, netEarnings, sales: bSales }) => (
                  <div key={barber.id} className="card">
                    {/* Encabezado */}
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full bg-gold/15 border border-gold/25 flex items-center justify-center font-display text-gold text-lg shrink-0">
                        {barber.name[0].toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-cream text-sm">{barber.name}</p>
                        <p className="text-cream/35 text-xs">
                          {count > 0
                            ? <CountButton count={count} onClick={() => setDetail({ title: barber.name, sales: bSales, showBarber: false })} />
                            : 'Sin ventas'}
                          {' '}· {rates.length > 1
                            ? <span className="text-violet-300/80">comisión mixta ({rates.map(r => `${r.pct}%`).join(' / ')})</span>
                            : `${rates[0]?.pct ?? barber.commission_pct}% comisión`}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-cream/35 text-xs mb-0.5">a cobrar</p>
                        <p className="font-display text-2xl text-gold">${fmt(netEarnings)}</p>
                      </div>
                    </div>

                    {/* Por qué le pagás eso */}
                    <div className="bg-dark-300/40 rounded-xl overflow-hidden">
                      {(surcharge > 0 || products > 0 || drinks > 0) && (
                        <>
                          {/* Pasos intermedios: de acá sale la base de la comisión, no suman aparte */}
                          <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
                            <div className="flex items-center gap-2 min-w-0">
                              <Scissors size={11} className="text-cream/20 shrink-0" />
                              <span className="text-cream/35 text-xs">Generado en sus ventas</span>
                            </div>
                            <span className="text-cream/40 text-sm shrink-0">${fmt(svcs + products + drinks + surcharge)}</span>
                          </div>
                          {products - productCommission > 0 && (
                            <ExcludedRow icon={ShoppingBag} label="Vitrina vendida" amount={products - productCommission} />
                          )}
                          {productCommission > 0 && (
                            <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
                              <div className="flex items-center gap-2 min-w-0">
                                <Percent size={11} className="text-violet-300/70 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-cream/60 text-xs">Comisión de vitrina</p>
                                  <p className="text-cream/25 text-[11px]">% o monto por producto</p>
                                </div>
                              </div>
                              <span className="text-cream/70 text-sm shrink-0">${fmt(productCommission)}</span>
                            </div>
                          )}
                          {drinks - drinkCommission > 0 && (
                            <ExcludedRow icon={Droplets} label="Bebidas vendidas" amount={drinks - drinkCommission} />
                          )}
                          {drinkCommission > 0 && (
                            <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
                              <div className="flex items-center gap-2 min-w-0">
                                <Percent size={11} className="text-violet-300/70 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-cream/60 text-xs">Comisión de bebidas</p>
                                  <p className="text-cream/25 text-[11px]">% o monto por bebida</p>
                                </div>
                              </div>
                              <span className="text-cream/70 text-sm shrink-0">${fmt(drinkCommission)}</span>
                            </div>
                          )}
                          {surcharge > 0 && <ExcludedRow icon={ArrowRightLeft} label="Recargo método de pago" amount={surcharge} />}
                        </>
                      )}

                      {/* Sin servicios en el período (solo vitrina/bebidas) no se muestra "comisión sobre $0" */}
                      {svcs > 0 && <CommissionRows rates={rates} commission={commission} svcs={svcs} barber={barber} />}
                      {tips > 0 && (
                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-dark-400/30">
                          <div className="flex items-center gap-2">
                            <span className="text-gold/50 text-xs">+</span>
                            <span className="text-cream/55 text-xs">Propinas (100% para él)</span>
                          </div>
                          <span className="text-gold/80 text-sm font-medium">+${fmt(tips)}</span>
                        </div>
                      )}
                      {consumption > 0 && (
                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-dark-400/30">
                          <div className="flex items-center gap-2 min-w-0">
                            <Coins size={11} className="text-violet-300/60 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-cream/55 text-xs">Consumo propio</p>
                              <p className="text-cream/25 text-[11px]">
                                A precio de barbero
                                {consDrinks > 0 && consProducts > 0
                                  ? ` · bebidas $${fmt(consDrinks)} · vitrina $${fmt(consProducts)}`
                                  : consDrinks > 0 ? ' · bebidas' : ' · vitrina'}
                              </p>
                            </div>
                          </div>
                          <span className="text-red-400/60 text-sm font-medium shrink-0">-${fmt(consumption)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between px-4 py-2.5 bg-gold/5">
                        <span className="text-gold/70 text-xs font-semibold uppercase tracking-wider">Total a pagarle</span>
                        <span className="text-gold font-display text-lg">${fmt(netEarnings)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── CLIENTES ── */}
          {custStats && !simple && (
            <div>
              <SectionLabel>Clientes</SectionLabel>
              <div className="card">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-dark-300/60 rounded-xl px-3 py-2.5">
                    <p className="text-cream/40 text-[11px] uppercase tracking-wider">Nuevos</p>
                    <p className="font-display text-3xl text-emerald-400">{custStats.newIds.size}</p>
                  </div>
                  <div className="bg-dark-300/60 rounded-xl px-3 py-2.5">
                    <p className="text-cream/40 text-[11px] uppercase tracking-wider">Atendidos con nombre</p>
                    <p className="font-display text-3xl text-cream">{custStats.attended.length}</p>
                  </div>
                </div>
                {custStats.newIds.size > 0 && (
                  <p className="text-cream/50 text-xs mt-3">
                    Primera vez: {[...custStats.newIds].map(id => custStats.customers[id]?.name || 'Sin nombre').join(', ')}
                  </p>
                )}
                <p className="text-cream/25 text-[11px] mt-3">
                  {sales.filter(s => !s.customer_id).length > 0
                    ? `${sales.filter(s => !s.customer_id).length} venta${sales.filter(s => !s.customer_id).length === 1 ? '' : 's'} sin cliente cargado no entra${sales.filter(s => !s.customer_id).length === 1 ? '' : 'n'} en la cuenta. `
                    : ''}
                  <Link to="/admin/customers" className="text-gold/70 hover:text-gold">Ver clientes</Link>
                </p>
              </div>
            </div>
          )}

          {/* ── PARA EL LOCAL ── */}
          <div>
            <SectionLabel>Para el local</SectionLabel>
            <div className="card">
              <p className="text-cream/40 text-xs uppercase tracking-wider mb-1">Total para el local</p>
              <p className="font-display text-3xl text-cream mb-4">${fmt(totalShop)}</p>

              <div>
                {shopFromServices > 0 && (
                  totalBarberServiceCommission > 0 ? (
                    <>
                      <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
                        <div className="flex items-center gap-2 min-w-0">
                          <Scissors size={11} className="text-cream/20 shrink-0" />
                          <span className="text-cream/35 text-xs">Servicios generados</span>
                        </div>
                        <span className="text-cream/40 text-sm shrink-0">${fmt(totalServicesAll)}</span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-2 border-b border-dark-400/15">
                        <div className="flex items-center gap-2 min-w-0">
                          <Minus size={11} className="text-red-400/40 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-cream/35 text-xs">Pagado a los barberos</p>
                            <p className="text-cream/20 text-[11px]">Comisión sobre servicios</p>
                          </div>
                        </div>
                        <span className="text-red-400/60 text-sm shrink-0">-${fmt(totalBarberServiceCommission)}</span>
                      </div>
                      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-400/30 bg-dark-400/25">
                        <div className="flex items-center gap-2 min-w-0">
                          <Equal size={12} className="text-cream/45 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-cream font-medium text-xs">Neto servicios para el local</p>
                            {noBarberSales.length > 0 && (
                              <p className="text-cream/30 text-[11px]">Incluye ${fmt(noBarberTotal)} sin barbero asignado</p>
                            )}
                          </div>
                        </div>
                        <span className="text-cream font-semibold text-sm shrink-0">${fmt(shopFromServices)}</span>
                      </div>
                    </>
                  ) : (
                    <MoneyRow
                      icon={Scissors}
                      label="Servicios"
                      sub={noBarberSales.length > 0 ? `$${fmt(noBarberTotal)} sin barbero asignado` : 'Ventas de servicios'}
                      amount={shopFromServices}
                    />
                  )
                )}
                {shopTips > 0 && (
                  <MoneyRow icon={Coins} label="Propinas sin barbero" sub="Quedan para el local" amount={shopTips} />
                )}
                {(totalProducts > 0 || consumptionProducts > 0) && (
                  <MoneyRow
                    icon={ShoppingBag}
                    label="Vitrina"
                    sub={shopSub(shopFromProducts, consumptionProducts, productBarberCut)}
                    amount={localProducts}
                  />
                )}
                {(totalDrinks > 0 || consumptionDrinks > 0) && (
                  <MoneyRow
                    icon={Droplets}
                    label="Bebidas"
                    sub={shopSub(shopFromDrinks, consumptionDrinks, drinkBarberCut)}
                    amount={localDrinks}
                  />
                )}
                {totalSurcharge > 0 && (
                  <MoneyRow
                    icon={ArrowRightLeft}
                    label="Recargo por método de pago"
                    sub={surchargeMethods.length === 1
                      ? `${surchargeMethods[0].name} +${Number(surchargeMethods[0].surcharge_pct)}% · 100% local`
                      : 'Cargo extra a clientes que pagaron con recargo · 100% local'}
                    amount={totalSurcharge}
                  />
                )}
              </div>
            </div>
          </div>

          {/* ── COMPARTIR / DESCARGAR ── */}
          <button
            onClick={handleShare}
            className="btn-outline-gold w-full flex items-center justify-center gap-2 text-sm"
          >
            {shared
              ? <Download size={15} className="text-emerald-400" />
              : navigator.share
                ? <Share2 size={15} />
                : <Download size={15} />
            }
            {shared
              ? 'Listo!'
              : navigator.share
                ? 'Compartir resumen'
                : 'Descargar resumen'
            }
          </button>
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.title || ''} size="md">
        {detail && (
          detail.sales.length === 0
            ? <p className="text-cream/30 text-sm text-center py-4">Sin ventas</p>
            : <div className="flex flex-col">
                {[...detail.sales]
                  .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                  .map(s => (
                    <SaleDetailRow
                      key={s.id}
                      sale={s}
                      barbers={barbers}
                      paymentMethods={paymentMethods}
                      showBarber={detail.showBarber}
                      showDate={!isSingle}
                    />
                  ))}
              </div>
        )}
      </Modal>
    </div>
  )
}
