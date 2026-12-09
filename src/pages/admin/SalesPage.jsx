import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Check, Plus, Minus, Store, ChevronDown, ChevronUp, AlertTriangle, ImageOff, CalendarDays } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import CommissionBadge from '../../components/ui/CommissionBadge'
import {
  splitServices, buildServiceItems, servicePct, hasCustomPct, enabledServices, overridesByBarber,
  splitProducts, buildProductItems, productCut, productOverridesByBarber, productGeneral,
  splitDrinks, buildDrinkItems, drinkCut, drinkOverridesByBarber, drinkGeneral,
} from '../../lib/earnings'
import { applyStockDelta, checkStock } from '../../lib/stock'
import { qAll } from '../../lib/query'
import PhotoLightbox from '../../components/ui/PhotoLightbox'
import toast from 'react-hot-toast'
import CustomerPicker from '../../components/ui/CustomerPicker'

const todayStr = () => format(new Date(), 'yyyy-MM-dd')
const dayLabel = (d) => format(new Date(d + 'T12:00:00'), "EEEE d 'de' MMMM", { locale: es })

// Fecha a la que se imputa el registro. '' = hoy (se resuelve al guardar, por si la app queda abierta pasada la medianoche)
function DatePickerCard({ value, onChange, accent = 'gold' }) {
  const today = todayStr()
  const isPast = !!value && value < today
  return (
    <div className={`card mb-3 ${isPast ? 'border-amber-400/50' : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <label className="label mb-0 flex items-center gap-1.5">
          <CalendarDays size={13} className={isPast ? 'text-amber-400' : accent === 'violet' ? 'text-violet-300' : 'text-gold'} />
          Fecha
        </label>
        <div className="flex items-center gap-2">
          {isPast && (
            <button onClick={() => onChange('')} className="text-xs text-cream/50 underline decoration-dotted underline-offset-2 hover:text-cream">
              Volver a hoy
            </button>
          )}
          <input
            type="date"
            className="input-dark w-auto py-1.5 text-sm"
            value={value || today}
            max={today}
            onChange={e => {
              const v = e.target.value
              // Vacío, hoy o futuro => hoy
              onChange(!v || v >= today ? '' : v)
            }}
          />
        </div>
      </div>
      {isPast ? (
        <p className="text-amber-400 text-xs mt-2 flex items-start gap-1.5">
          <AlertTriangle size={12} className="shrink-0 mt-0.5" />
          <span>Fecha pasada: se suma al cierre del {dayLabel(value)}, no al de hoy.</span>
        </p>
      ) : (
        <p className="text-cream/35 text-xs mt-2">Hoy. Si es de otro día, cambiá la fecha y se suma al cierre de ese día.</p>
      )}
    </div>
  )
}

function ItemPicker({ items, selected, onToggle, commissionOf, stockOf, showPhoto }) {
  const [zoom, setZoom] = useState(null)
  if (items.length === 0) return (
    <p className="text-cream/30 text-xs text-center py-2">Sin ítems configurados</p>
  )
  return (
    <div className="flex flex-col gap-1.5">
      {items.map(item => {
        const qty = selected[item.id] || 0
        const isSelected = qty > 0
        const stock = stockOf ? stockOf(item) : null   // número | null (null = no controlar)
        const out = stock != null && stock <= 0
        const atMax = stock != null && qty >= stock
        return (
          <div
            key={item.id}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${
              out ? 'border-dark-400/50 opacity-50' : isSelected ? 'border-gold bg-gold/8' : 'border-dark-400 hover:border-dark-500'
            }`}
          >
            {showPhoto && (
              <button
                type="button"
                onClick={() => item.image_url && setZoom(item.image_url)}
                className="w-12 h-12 rounded-lg bg-dark-300 border border-dark-400/70 overflow-hidden shrink-0 flex items-center justify-center"
              >
                {item.image_url
                  ? <img src={item.image_url} alt="" className="w-full h-full object-cover" />
                  : <ImageOff size={16} className="text-cream/20" />}
              </button>
            )}
            <button
              onClick={() => onToggle(item, -1)}
              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                qty > 0 ? 'bg-dark-300 text-cream/70 hover:bg-dark-400' : 'bg-dark-400/30 text-cream/20 cursor-default'
              }`}
              disabled={qty === 0}
            >
              <Minus size={12} />
            </button>
            <button onClick={() => !atMax && onToggle(item, 1)} disabled={atMax} className="flex-1 text-left min-w-0">
              <span className={`text-sm font-medium ${isSelected ? 'text-cream' : 'text-cream/70'}`}>{item.name}</span>
              {qty > 1 && <span className="text-gold text-xs ml-2">×{qty}</span>}
              {commissionOf?.(item) && (
                <span className="ml-2 align-middle inline-block"><CommissionBadge {...commissionOf(item)} /></span>
              )}
              {stock != null && (
                <span className={`ml-2 text-[11px] ${out || stock - qty <= 0 ? 'text-red-400' : 'text-emerald-400/80'}`}>
                  {out ? 'Sin stock' : `queda ${stock - qty}`}
                </span>
              )}
            </button>
            <span className={`text-sm shrink-0 ${isSelected ? 'text-gold' : 'text-cream/40'}`}>
              ${Number(item.price).toLocaleString('es-AR')}
            </span>
            <button
              onClick={() => onToggle(item, 1)}
              disabled={atMax}
              className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 disabled:opacity-30 ${
                isSelected ? 'bg-gold text-dark' : 'bg-dark-300 text-cream/60 hover:bg-dark-400'
              }`}
            >
              {isSelected ? <Check size={12} /> : <Plus size={12} />}
            </button>
          </div>
        )
      })}
      <PhotoLightbox src={zoom} onClose={() => setZoom(null)} />
    </div>
  )
}

function ShopBadge() {
  return (
    <span className="flex items-center gap-1 text-xs text-emerald-400/80 bg-emerald-400/10 border border-emerald-400/20 rounded-full px-2.5 py-0.5">
      <Store size={11} />
      100% local
    </span>
  )
}

export default function SalesPage() {
  const { tenant, stockEnabled, tenantConfig } = useAuth()
  const simple = tenant?.plan === 'saas' // versión simple para barberías nuevas; las de siempre ven todo
  const [tab, setTab] = useState('venta') // 'venta' | 'consumo'
  const [barbers, setBarbers] = useState([])
  const [services, setServices] = useState([])
  const [products, setProducts] = useState([])
  const [drinks, setDrinks] = useState([])
  const [paymentMethods, setPaymentMethods] = useState([])
  const [catalogReady, setCatalogReady] = useState(false)
  const [catalogError, setCatalogError] = useState(false)
  const [catalogKey, setCatalogKey] = useState(0)
  const [barberSvcs, setBarberSvcs] = useState({})
  const [barberPrds, setBarberPrds] = useState({})
  const [barberDrks, setBarberDrks] = useState({})

  const [selectedBarber, setSelectedBarber] = useState('')
  const [shopOnly, setShopOnly] = useState(false)
  const [selServices, setSelServices] = useState({})
  const [selProducts, setSelProducts] = useState({})
  const [selDrinks, setSelDrinks] = useState({})
  const [paymentMethod, setPaymentMethod] = useState('')
  const [tip, setTip] = useState('')
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showVitrina, setShowVitrina] = useState(false)
  const [showBebidas, setShowBebidas] = useState(false)
  const [saleDate, setSaleDate] = useState('') // '' = hoy
  const [customer, setCustomer] = useState(null) // opcional
  const [savedDate, setSavedDate] = useState('')

  // ── Consumo de barbero (compra personal, a precio especial) ──
  const [consBarber, setConsBarber] = useState('')
  const [consProducts, setConsProducts] = useState({})
  const [consDrinks, setConsDrinks] = useState({})
  const [consLoading, setConsLoading] = useState(false)
  const [consSaved, setConsSaved] = useState(false)
  const [consDate, setConsDate] = useState('') // '' = hoy

  useEffect(() => {
    if (!tenant?.id) return
    let alive = true
    setCatalogError(false)
    ;(async () => {
      try {
        const builds0 = [
          x => x.from('barbers').select('*').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
          x => x.from('services').select('*').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
          x => x.from('products').select('*').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
          x => x.from('drinks').select('*').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
          x => x.from('payment_methods').select('*').eq('tenant_id', tenant.id).eq('is_active', true).order('sort_order'),
          x => x.from('barber_services').select('*').eq('tenant_id', tenant.id),
          x => x.from('barber_products').select('*').eq('tenant_id', tenant.id),
          x => x.from('barber_drinks').select('*').eq('tenant_id', tenant.id),
        ]
        let results
        try {
          results = await qAll(builds0)
        } catch (e) {
          // barber_products / barber_drinks pueden no existir todavía (falta correr la migración)
          if (/barber_drinks/.test(e?.message || '')) {
            try {
              results = [...await qAll(builds0.slice(0, 7)), []]
            } catch (e2) {
              if (!/barber_products/.test(e2?.message || '')) throw e2
              results = [...await qAll(builds0.slice(0, 6)), [], []]
            }
          } else if (/barber_products/.test(e?.message || '')) {
            results = [...await qAll(builds0.slice(0, 6)), [], []]
          } else throw e
        }
        const [b, s, p, d, pm, bs, bp, bd] = results
        if (!alive) return
        setBarbers(b || [])
        setServices(s || [])
        setProducts(p || [])
        setDrinks(d || [])
        setPaymentMethods(pm || [])
        setBarberSvcs(overridesByBarber(bs || []))
        setBarberPrds(productOverridesByBarber(bp || []))
        setBarberDrks(drinkOverridesByBarber(bd || []))
        setCatalogReady(true)
      } catch {
        if (alive) setCatalogError(true)
      }
    })()
    return () => { alive = false }
  }, [tenant?.id, catalogKey])

  function retryCatalog() { setCatalogError(false); setCatalogKey(k => k + 1) }

  // Elegir barbero (o "solo local"): descarta los servicios que ese barbero no hace
  function chooseBarber(barberId) {
    const next = barbers.find(b => b.id === barberId) || null
    setSelectedBarber(next?.id || '')
    setShopOnly(!next)
    const allowed = next ? enabledServices(services, barberSvcs[next.id]) : services
    setSelServices(prev => Object.fromEntries(
      Object.entries(prev).filter(([id]) => allowed.some(s => s.id === id))
    ))
  }

  function toggle(setter, item, delta) {
    setter(prev => {
      const current = prev[item.id] || 0
      const next = Math.max(0, current + delta)
      if (next === 0) { const { [item.id]: _, ...rest } = prev; return rest }
      return { ...prev, [item.id]: next }
    })
  }

  function calcTotal(sel, catalog) {
    return Object.entries(sel).reduce((sum, [id, qty]) => {
      const item = catalog.find(i => i.id === id)
      return sum + (item ? Number(item.price) * qty : 0)
    }, 0)
  }

  const hasServices  = Object.keys(selServices).length > 0
  const hasShopItems = Object.keys(selProducts).length > 0 || Object.keys(selDrinks).length > 0
  const barber       = barbers.find(b => b.id === selectedBarber) || null
  const overrides    = barber ? barberSvcs[barber.id] : null
  // Comisión de vitrina y bebidas: general de la barbería (Configuración), igual para todos
  const prdGeneral = productGeneral(tenantConfig)
  const drkGeneral = drinkGeneral(tenantConfig)
  const chosen       = !!barber || shopOnly
  // Al barbero solo le aparecen los servicios que tiene habilitados
  const visibleServices = barber ? enabledServices(services, overrides) : services
  const split        = splitServices(selServices, services, barber, overrides)
  const productSplit = splitProducts(selProducts, products, barber, prdGeneral)
  const drinkSplit    = splitDrinks(selDrinks, drinks, barber, drkGeneral)
  const totalServices = calcTotal(selServices, services)
  const totalProducts = calcTotal(selProducts, products)
  const totalDrinks   = calcTotal(selDrinks, drinks)
  const tipAmt        = Number(tip) || 0
  const baseTotal     = totalServices + totalProducts + totalDrinks
  const selectedPm    = paymentMethods.find(p => p.id === paymentMethod)
  const surchargePct  = Number(selectedPm?.surcharge_pct) || 0
  const surchargeAmt  = surchargePct > 0 ? Math.round(baseTotal * surchargePct / 100) : 0
  const grandTotal    = baseTotal + tipAmt + surchargeAmt

  // Stock disponible de un ítem (null = no controlar / sistema apagado)
  const stockFn = stockEnabled
    ? (item) => (Number.isFinite(Number(item?.stock)) ? Number(item.stock) : null)
    : undefined

  function buildItems(sel, catalog, type) {
    return Object.entries(sel).map(([id, qty]) => {
      const item = catalog.find(i => i.id === id)
      return { item_type: type, item_id: id, name: item.name, price: item.price, quantity: qty }
    })
  }

  // ── Consumo de barbero: mismo catálogo, pero con el precio especial ──
  const barberProducts = products.map(p => ({ ...p, price: p.barber_price ?? p.price }))
  const barberDrinks   = drinks.map(d => ({ ...d, price: d.barber_price ?? d.price }))
  const consBarberObj  = barbers.find(b => b.id === consBarber) || null
  const hasConsItems   = Object.keys(consProducts).length > 0 || Object.keys(consDrinks).length > 0
  const consTotal      = calcTotal(consProducts, barberProducts) + calcTotal(consDrinks, barberDrinks)

  async function handleConsSubmit() {
    if (!consBarber) return toast.error('Elegí qué barbero consumió')
    if (!hasConsItems) return toast.error('Agregá al menos un ítem')
    const purchaseDate = consDate || todayStr()
    if (purchaseDate > todayStr()) return toast.error('La fecha no puede ser futura')
    setConsLoading(true)

    try {
      const items = [
        ...buildItems(consProducts, barberProducts, 'product'),
        ...buildItems(consDrinks, barberDrinks, 'drink'),
      ].map(i => ({
        ...i,
        tenant_id: tenant.id,
        barber_id: consBarber,
        purchase_date: purchaseDate,
      }))

      if (stockEnabled) {
        const bad = await checkStock(items)
        if (bad.length) { setConsLoading(false); return toast.error(`Sin stock: ${bad.map(b => `${b.name} (quedan ${b.stock})`).join(', ')}`) }
      }

      const { error } = await supabase.from('barber_purchases').insert(items)
      if (error) throw error
      if (stockEnabled) await applyStockDelta(items, -1)
      toast.success('¡Consumo registrado!')

      setSavedDate(purchaseDate)
      setConsSaved(true)
      setTimeout(() => {
        setConsProducts({}); setConsDrinks({}); setConsBarber(''); setConsDate('')
        setConsSaved(false)
      }, 1200)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setConsLoading(false)
    }
  }

  async function handleSubmit() {
    if (!chosen) return toast.error('Elegí quién atendió (o "Solo local")')
    if (!hasServices && !hasShopItems) return toast.error('Agregá al menos un ítem')
    if (!paymentMethod) return toast.error('Seleccioná el método de pago')
    const date = saleDate || todayStr()
    if (date > todayStr()) return toast.error('La fecha no puede ser futura')
    setLoading(true)

    try {
      // El reparto se calcula servicio por servicio (y producto/bebida por producto/bebida): cada uno puede tener su propio %
      const barberEarnings = barber ? split.barberAmt + productSplit.barberAmt + drinkSplit.barberAmt + tipAmt : 0
      // Sin barbero, la propina queda para el local
      const shopEarnings   = split.shopAmt + productSplit.shopAmt + drinkSplit.shopAmt + surchargeAmt + (barber ? 0 : tipAmt)

      const items = [
        ...buildServiceItems(selServices, services, barber, overrides),
        ...buildProductItems(selProducts, products, barber, prdGeneral),
        ...buildDrinkItems(selDrinks, drinks, barber, drkGeneral),
      ]

      if (stockEnabled) {
        const bad = await checkStock(items)
        if (bad.length) { setLoading(false); return toast.error(`Sin stock: ${bad.map(b => `${b.name} (quedan ${b.stock})`).join(', ')}`) }
      }

      const { data: sale, error } = await supabase.from('sales').insert({
        tenant_id: tenant.id,
        barber_id: selectedBarber || null,
        payment_method_id: paymentMethod,
        tip: tipAmt,
        total_services: totalServices,
        total_products: totalProducts,
        total_drinks: totalDrinks,
        barber_earnings: barberEarnings,
        shop_earnings: shopEarnings,
        surcharge_amt: surchargeAmt,
        sale_date: date,
        // Solo se manda si se eligió cliente: sin cliente, la venta queda igual que siempre
        ...(customer ? { customer_id: customer.id } : {}),
      }).select().single()
      if (error) throw error
      if (items.length) await supabase.from('sale_items').insert(items.map(i => ({ ...i, sale_id: sale.id })))
      if (stockEnabled) await applyStockDelta(items, -1)
      toast.success('¡Venta registrada!')

      setSavedDate(date)
      setSaved(true)
      setTimeout(() => {
        setSelServices({}); setSelProducts({}); setSelDrinks({})
        setPaymentMethod(''); setTip(''); setSelectedBarber(''); setShopOnly(false); setSaleDate(''); setCustomer(null)
        setSaved(false)
      }, 1200)
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  if (saved || consSaved) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="w-16 h-16 rounded-full bg-emerald-500/15 flex items-center justify-center mb-4">
          <Check size={32} className="text-emerald-400" />
        </div>
        <p className="font-display text-2xl text-cream">{saved ? '¡Venta registrada!' : '¡Consumo registrado!'}</p>
        {savedDate && savedDate !== todayStr() && (
          <p className="text-amber-400 text-sm mt-1">Cargado al {dayLabel(savedDate)}</p>
        )}
        <p className="text-cream/40 text-sm mt-1">Preparando nuevo registro...</p>
      </div>
    )
  }

  if (catalogError || !catalogReady) {
    return (
      <div className="pb-6">
        <h1 className="section-title mb-1">Nueva venta</h1>
        <p className="section-sub mb-5">Registro oficial de venta</p>
        {catalogError ? (
          <div className="card flex flex-col items-center text-center gap-3 py-10">
            <AlertTriangle size={22} className="text-amber-400" />
            <p className="text-cream/70 text-sm">No se pudo cargar. Puede ser la conexión.</p>
            <button onClick={retryCatalog} className="btn-outline-gold text-sm">Reintentar</button>
          </div>
        ) : (
          <div className="flex justify-center py-16">
            <div className="w-6 h-6 border-2 border-gold border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="pb-56 md:pb-6">
      <h1 className="section-title mb-1">Nueva venta</h1>
      <p className="section-sub mb-5">Registro oficial de venta</p>

      {/* ── Tabs: venta a cliente vs. consumo interno de barbero ── */}
      {!simple && <div className="flex gap-2 mb-4">
        <button
          onClick={() => setTab('venta')}
          className={`flex-1 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
            tab === 'venta' ? 'border-gold bg-gold/15 text-gold' : 'border-dark-400 text-cream/50 hover:border-dark-500'
          }`}
        >
          Venta
        </button>
        <button
          onClick={() => setTab('consumo')}
          className={`flex-1 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
            tab === 'consumo' ? 'border-violet-300/60 bg-violet-300/10 text-violet-300' : 'border-dark-400 text-cream/50 hover:border-dark-500'
          }`}
        >
          Consumo de barbero
        </button>
      </div>}

      {tab === 'consumo' ? (
        <div className="pb-24 md:pb-0">
          <DatePickerCard value={consDate} onChange={setConsDate} accent="violet" />

          <div className="card mb-3">
            <label className="label">¿Qué barbero consumió? *</label>
            <div className="flex flex-wrap gap-2 mt-1">
              {barbers.map(b => (
                <button
                  key={b.id}
                  onClick={() => setConsBarber(b.id)}
                  className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    consBarber === b.id
                      ? 'border-violet-300/60 bg-violet-300/15 text-violet-300'
                      : 'border-dark-400 text-cream/60 hover:border-dark-500'
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
            <p className="text-cream/35 text-xs mt-2">Se le descuenta de lo que se le paga en el cierre, a precio de barbero.</p>
          </div>

          <div className="card mb-3">
            <div className="flex items-center justify-between mb-3">
              <label className="label mb-0">Vitrina</label>
              {consTotal > 0 && Object.keys(consProducts).length > 0 && (
                <span className="text-violet-300 text-sm">${calcTotal(consProducts, barberProducts).toLocaleString('es-AR')}</span>
              )}
            </div>
            <ItemPicker items={barberProducts} selected={consProducts} onToggle={(item, d) => toggle(setConsProducts, item, d)} stockOf={stockFn} showPhoto />
          </div>

          <div className="card mb-3">
            <div className="flex items-center justify-between mb-3">
              <label className="label mb-0">Bebidas</label>
              {Object.keys(consDrinks).length > 0 && (
                <span className="text-violet-300 text-sm">${calcTotal(consDrinks, barberDrinks).toLocaleString('es-AR')}</span>
              )}
            </div>
            <ItemPicker items={barberDrinks} selected={consDrinks} onToggle={(item, d) => toggle(setConsDrinks, item, d)} stockOf={stockFn} showPhoto />
          </div>

          <div className="fixed bottom-[calc(4.5rem_+_env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 md:relative md:bottom-auto md:z-auto bg-dark-200 border-t border-dark-300 md:border md:rounded-xl p-3 sm:p-4 md:card">
            <div className="flex items-center justify-between mb-2 sm:mb-3 gap-2">
              <span className="text-cream/60 text-sm shrink-0">Total{consBarberObj ? ` — ${consBarberObj.name}` : ''}</span>
              <span className="font-display text-2xl sm:text-3xl text-violet-300 truncate">${consTotal.toLocaleString('es-AR')}</span>
            </div>
            <button onClick={handleConsSubmit} disabled={consLoading} className="w-full py-2.5 rounded-lg bg-violet-300/15 border border-violet-300/40 text-violet-300 text-sm font-medium hover:bg-violet-300/25 transition-colors">
              {consLoading ? 'Guardando...' : consDate ? `Confirmar consumo del ${format(new Date(consDate + 'T12:00:00'), 'dd/MM')}` : 'Confirmar consumo'}
            </button>
          </div>
        </div>
      ) : (
      <>

      {/* ── Fecha de la venta (por defecto hoy; se puede cargar un día pasado) ── */}
      <DatePickerCard value={saleDate} onChange={setSaleDate} />

      {/* ── 1. Quién atiende — define qué servicios se ven y con qué % ── */}
      <div className="card mb-3">
        <label className="label">¿Quién lo atendió? *</label>
        <div className="flex flex-wrap gap-2 mt-1">
          {barbers.map(b => (
            <button
              key={b.id}
              onClick={() => chooseBarber(b.id)}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                selectedBarber === b.id
                  ? 'border-gold bg-gold/15 text-gold'
                  : 'border-dark-400 text-cream/60 hover:border-dark-500'
              }`}
            >
              {b.name}
              {selectedBarber === b.id && (
                <span className="ml-2 text-gold/60 text-xs">{b.commission_pct}% gral.</span>
              )}
            </button>
          ))}
          <button
            onClick={() => chooseBarber(null)}
            className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
              shopOnly
                ? 'border-emerald-400/60 bg-emerald-400/12 text-emerald-400'
                : 'border-dark-400 text-cream/60 hover:border-dark-500'
            }`}
          >
            Solo local
          </button>
        </div>
        {shopOnly && (
          <p className="text-cream/35 text-xs mt-2">Venta sin barbero: todo lo que cargues va 100% al local.</p>
        )}
      </div>

      {/* ── Cliente (opcional) — sirve para la lista de clientes y contar los nuevos ── */}
      <div className="card mb-3">
        <label className="label">Cliente <span className="text-cream/30 normal-case font-normal">(opcional)</span></label>
        <CustomerPicker tenantId={tenant?.id} value={customer} onChange={setCustomer} />
      </div>

      {/* ── 2. Servicios ── */}
      <div className="card mb-3">
        {/* Header de sección */}
        <div className="flex items-center justify-between mb-3">
          <label className="label mb-0">Servicios</label>
          {totalServices > 0 && <span className="text-gold text-sm">${totalServices.toLocaleString('es-AR')}</span>}
        </div>

        {!chosen ? (
          <p className="text-cream/30 text-sm text-center py-4">Elegí primero quién atendió</p>
        ) : (
          <ItemPicker
            items={visibleServices}
            selected={selServices}
            onToggle={(item, d) => toggle(setSelServices, item, d)}
            // El % que le corresponde al barbero por cada servicio
            commissionOf={s => barber
              ? { pct: servicePct(s, barber, overrides), isDefault: !hasCustomPct(s, overrides), barberName: barber.name.split(' ')[0] }
              : null}
          />
        )}

        {barber && (hasServices || productSplit.lines.some(l => l.custom) || drinkSplit.lines.some(l => l.custom)) && (
          <div className="mt-4 pt-4 border-t border-dark-300">
            {/* Desglose de ganancias — servicio (y producto/bebida con % propio) por ítem */}
            <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-1 bg-dark-300/50 rounded-lg px-3 py-2">
                  {split.lines.map(l => (
                    <div key={`s-${l.service.id}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-cream/50 truncate">{l.service.name}{l.qty > 1 ? ` ×${l.qty}` : ''}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className={l.custom ? 'text-violet-300 font-semibold' : 'text-cream/35'}>{l.pct}%</span>
                        <span className="text-gold/80">${l.forBarber.toLocaleString('es-AR')}</span>
                      </span>
                    </div>
                  ))}
                  {productSplit.lines.filter(l => l.custom).map(l => (
                    <div key={`p-${l.product.id}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-cream/50 truncate">{l.product.name}{l.qty > 1 ? ` ×${l.qty}` : ''}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-violet-300 font-semibold">{l.amt != null ? `$${l.amt.toLocaleString('es-AR')} c/u` : `${l.pct}%`}</span>
                        <span className="text-gold/80">${l.forBarber.toLocaleString('es-AR')}</span>
                      </span>
                    </div>
                  ))}
                  {drinkSplit.lines.filter(l => l.custom).map(l => (
                    <div key={`d-${l.drink.id}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-cream/50 truncate">{l.drink.name}{l.qty > 1 ? ` ×${l.qty}` : ''}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-violet-300 font-semibold">{l.amt != null ? `$${l.amt.toLocaleString('es-AR')} c/u` : `${l.pct}%`}</span>
                        <span className="text-gold/80">${l.forBarber.toLocaleString('es-AR')}</span>
                      </span>
                    </div>
                  ))}
                  {tipAmt > 0 && (
                    <div className="flex items-center justify-between gap-2 text-xs border-t border-dark-400/40 pt-1 mt-0.5">
                      <span className="text-cream/50">Propina</span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-cream/35">100%</span>
                        <span className="text-gold/80">${tipAmt.toLocaleString('es-AR')}</span>
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex gap-3 text-xs">
                  <div className="flex-1 bg-dark-300 rounded-lg px-3 py-2">
                    <p className="text-cream/40 mb-0.5">Para {barber.name}</p>
                    <p className="text-gold font-medium">${(split.barberAmt + productSplit.barberAmt + drinkSplit.barberAmt + tipAmt).toLocaleString('es-AR')}</p>
                  </div>
                <div className="flex-1 bg-dark-300 rounded-lg px-3 py-2">
                  <p className="text-cream/40 mb-0.5">Para el local</p>
                  <p className="text-cream font-medium">${(split.shopAmt + productSplit.shopAmt + drinkSplit.shopAmt).toLocaleString('es-AR')}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Vitrina (100% local, salvo que el barbero tenga % en algún producto) ── */}
      <div className="card mb-3">
        <button className="flex items-center justify-between w-full" onClick={() => setShowVitrina(v => !v)}>
          <div className="flex items-center gap-2">
            <label className="label mb-0 pointer-events-none">Vitrina</label>
            {!barber && <ShopBadge />}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {totalProducts > 0 && <span className="text-gold text-sm">${totalProducts.toLocaleString('es-AR')}</span>}
            {showVitrina ? <ChevronUp size={14} className="text-cream/35" /> : <ChevronDown size={14} className="text-cream/35" />}
          </div>
        </button>
        {showVitrina && (
          <div className="mt-3">
            <ItemPicker
              items={products} selected={selProducts} onToggle={(item, d) => toggle(setSelProducts, item, d)} stockOf={stockFn}
              showPhoto
              commissionOf={p => {
                const cut = productCut(p, barber, prdGeneral)
                return cut ? { ...cut, isDefault: false, barberName: barber.name.split(' ')[0] } : null
              }}
            />
          </div>
        )}
      </div>

      {/* ── Bebidas (100% local, salvo que el barbero tenga % en alguna) ── */}
      <div className="card mb-3">
        <button className="flex items-center justify-between w-full" onClick={() => setShowBebidas(v => !v)}>
          <div className="flex items-center gap-2">
            <label className="label mb-0 pointer-events-none">Bebidas</label>
            {!barber && <ShopBadge />}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {totalDrinks > 0 && <span className="text-gold text-sm">${totalDrinks.toLocaleString('es-AR')}</span>}
            {showBebidas ? <ChevronUp size={14} className="text-cream/35" /> : <ChevronDown size={14} className="text-cream/35" />}
          </div>
        </button>
        {showBebidas && (
          <div className="mt-3">
            <ItemPicker
              items={drinks} selected={selDrinks} onToggle={(item, d) => toggle(setSelDrinks, item, d)} stockOf={stockFn}
              showPhoto
              commissionOf={d => {
                const cut = drinkCut(d, barber, drkGeneral)
                return cut ? { ...cut, isDefault: false, barberName: barber.name.split(' ')[0] } : null
              }}
            />
          </div>
        )}
      </div>

      {/* ── Propina — antes del método de pago ── */}
      {chosen && (
        <div className="card mb-3">
          <label className="label">
            Propina <span className="text-cream/30 font-normal normal-case tracking-normal">
              (opcional · 100% para {barber ? 'el barbero' : 'el local'})
            </span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-cream/40 text-sm">$</span>
            <input
              type="number" min="0"
              className="input-dark"
              placeholder="0"
              value={tip}
              onChange={e => setTip(e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Método de pago */}
      <div className="card mb-4">
        <label className="label">Método de pago *</label>
        <div className="flex flex-wrap gap-2 mt-1">
          {paymentMethods.map(pm => (
            <button
              key={pm.id}
              onClick={() => setPaymentMethod(pm.id)}
              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                paymentMethod === pm.id
                  ? 'border-gold bg-gold/15 text-gold'
                  : 'border-dark-400 text-cream/60 hover:border-dark-500'
              }`}
            >
              {pm.name}
              {Number(pm.surcharge_pct) > 0 && (
                <span className={`ml-1.5 text-xs font-bold ${paymentMethod === pm.id ? 'text-amber-400' : 'text-amber-400/50'}`}>
                  +{Number(pm.surcharge_pct)}%
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Footer sticky */}
      <div className="fixed bottom-[calc(4.5rem_+_env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 md:relative md:bottom-auto md:z-auto bg-dark-200 border-t border-dark-300 md:border md:rounded-xl p-3 sm:p-4 md:card">
        <div className="flex items-center justify-between mb-2 sm:mb-3 gap-2">
          <span className="text-cream/60 text-sm shrink-0">Total</span>
          <span className="font-display text-2xl sm:text-3xl text-gold truncate">${grandTotal.toLocaleString('es-AR')}</span>
        </div>
        {grandTotal > 0 && (
          <div className="text-[11px] sm:text-xs text-cream/30 mb-2 sm:mb-3 flex gap-x-3 gap-y-1 flex-wrap">
            {totalServices > 0 && <span>Servicios: ${totalServices.toLocaleString('es-AR')}</span>}
            {totalProducts > 0 && <span>Vitrina: ${totalProducts.toLocaleString('es-AR')}</span>}
            {totalDrinks > 0 && <span>Bebidas: ${totalDrinks.toLocaleString('es-AR')}</span>}
            {tipAmt > 0 && <span>Propina: ${tipAmt.toLocaleString('es-AR')}</span>}
            {surchargeAmt > 0 && <span className="text-amber-400/60">Recargo {surchargePct}%: +${surchargeAmt.toLocaleString('es-AR')}</span>}
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={handleSubmit} disabled={loading} className="btn-gold flex-1 text-sm">
            {loading ? 'Guardando...' : saleDate ? `Confirmar venta del ${format(new Date(saleDate + 'T12:00:00'), 'dd/MM')}` : 'Confirmar venta'}
          </button>
        </div>
      </div>
      </>
      )}
    </div>
  )
}
