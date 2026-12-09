import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import LoginPage from './pages/auth/LoginPage'
import ProfileSelectPage from './pages/auth/ProfileSelectPage'
import RootLayout from './components/layout/RootLayout'
import AdminLayout from './components/layout/AdminLayout'
import BarberLayout from './components/layout/BarberLayout'

import RootDashboard from './pages/root/RootDashboard'
import TenantForm from './pages/root/TenantForm'

import AdminDashboard from './pages/admin/AdminDashboard'
import BarbersPage from './pages/admin/BarbersPage'
import ConfigPage from './pages/admin/ConfigPage'
import SalesPage from './pages/admin/SalesPage'
import DraftsPage from './pages/admin/DraftsPage'
import DayClosingPage from './pages/admin/DayClosingPage'
import ExpensesPage from './pages/admin/ExpensesPage'
import CustomersPage from './pages/admin/CustomersPage'
import BookingsPage from './pages/admin/BookingsPage'

import BookingPage from './pages/booking/BookingPage'

import BarberDraftPage from './pages/barber/BarberDraftPage'
import BarberHistoryPage from './pages/barber/BarberHistoryPage'
import BarberAgendaPage from './pages/barber/BarberAgendaPage'

import ManualPage from './pages/ManualPage'

import SignupPage from './pages/saas/SignupPage'
import CreateShopPage from './pages/saas/CreateShopPage'
import SubscriptionPage from './pages/saas/SubscriptionPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import { subscriptionState } from './lib/subscription'

// Solo Estadísticas se carga aparte: se lleva recharts (~370 kB), que no hace
// falta descargar para usar el resto de la app.
const StatsPage = lazy(() => import('./pages/admin/StatsPage'))

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-dark-100">
      <div className="flex flex-col items-center gap-3">
        <span className="font-display text-3xl text-gold tracking-tight">Momentum</span>
        <div className="w-5 h-5 border-2 border-gold border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  )
}

function RequireRoot({ children }) {
  const { session, isRoot, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  if (!isRoot) return <Navigate to="/select" replace />
  return children
}

function RequireAdminOrBarber({ children }) {
  const { session, isAdmin, isBarber, loading, tenant } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  if (subscriptionState(tenant).blocked) return <Navigate to="/suscripcion" replace />
  if (!isAdmin && !isBarber) return <Navigate to="/select" replace />
  return children
}

function RequireBarber({ children }) {
  const { session, isBarber, loading, tenant } = useAuth()
  if (loading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace />
  if (subscriptionState(tenant).blocked) return <Navigate to="/suscripcion" replace />
  if (!isBarber) return <Navigate to="/select" replace />
  return children
}

export default function App() {
  const { session, profile, profileMissing, tenant, isRoot, isAdmin, isBarber, loading } = useAuth()
  if (loading) return <LoadingScreen />
  const blocked = subscriptionState(tenant).blocked

  return (
    <Suspense fallback={<LoadingScreen />}>
    <Routes>
      {/* PÚBLICO: reservas online de cada barbería (sin login) */}
      <Route path="/reservar/:slug" element={<BookingPage />} />

      {/* Link del mail «Restablecer contraseña» */}
      <Route path="/nueva-clave" element={<ResetPasswordPage />} />

      {/* SaaS: registro propio, alta de la barbería y pantalla de pago */}
      <Route path="/registrarse" element={
        session ? <Navigate to="/" replace /> : <SignupPage />
      } />
      <Route path="/crear-barberia" element={
        !session ? <Navigate to="/login" replace />
          : profile ? <Navigate to="/select" replace />
          : <CreateShopPage />
      } />
      <Route path="/suscripcion" element={
        !session ? <Navigate to="/login" replace />
          : (blocked || tenant?.plan === 'saas') ? <SubscriptionPage />
          : <Navigate to="/" replace />
      } />

      <Route path="/login" element={
        session
          ? profileMissing ? <Navigate to="/crear-barberia" replace />
          : isRoot ? <Navigate to="/root" replace />
          : <Navigate to="/select" replace />
          : <LoginPage />
      } />

      <Route path="/select" element={
        !session ? <Navigate to="/login" replace />
          : profileMissing ? <Navigate to="/crear-barberia" replace />
          : blocked ? <Navigate to="/suscripcion" replace />
          : <ProfileSelectPage />
      } />

      {/* ROOT */}
      <Route path="/root" element={<RequireRoot><RootLayout /></RequireRoot>}>
        <Route index element={<RootDashboard />} />
        <Route path="tenant/new" element={<TenantForm />} />
        <Route path="tenant/:id/edit" element={<TenantForm />} />
      </Route>

      {/* ADMIN */}
      <Route path="/admin" element={<RequireAdminOrBarber><AdminLayout /></RequireAdminOrBarber>}>
        <Route index element={<AdminDashboard />} />
        <Route path="barbers" element={<BarbersPage />} />
        <Route path="config" element={<ConfigPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="drafts" element={<DraftsPage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="closing" element={<DayClosingPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="turnos" element={<BookingsPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="manual" element={<ManualPage />} />
      </Route>

      {/* BARBER */}
      <Route path="/barber" element={<RequireBarber><BarberLayout /></RequireBarber>}>
        <Route index element={<BarberDraftPage />} />
        <Route path="history" element={<BarberHistoryPage />} />
        <Route path="agenda" element={<BarberAgendaPage />} />
        <Route path="manual" element={<ManualPage compact />} />
      </Route>

      <Route path="/" element={
        !session ? <Navigate to="/login" replace />
          : profileMissing ? <Navigate to="/crear-barberia" replace />
          : isRoot ? <Navigate to="/root" replace />
          : isBarber ? <Navigate to="/barber" replace />
          : isAdmin ? <Navigate to="/admin" replace />
          : <Navigate to="/select" replace />
      } />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}
