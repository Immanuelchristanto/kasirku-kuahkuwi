import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import LoginPage from './pages/Login'
import CustomerPage from './pages/Customer'
import KasirTransaksi from './pages/KasirTransaksi'
import KasirVerifikasi from './pages/KasirVerifikasi'
import KasirRiwayat from './pages/KasirRiwayat'
import KdsPage from './pages/Kds'
import OwnerMenu from './pages/OwnerMenu'
import OwnerLaporan from './pages/OwnerLaporan'
import OwnerPegawai from './pages/OwnerPegawai'
import OwnerQr from './pages/OwnerQr'
import { Error500Page, NotFoundPage } from './pages/Errors'
import { SessionExpireFallback } from './components/Shell'
import { DemoDock } from './components/DemoDock'
import { Toaster } from './components/Toaster'
import { isSessionExpired, logout, markExpired, touchSession, useSession } from './lib/auth'
import { roleHome } from './lib/format'
import { useStore } from './lib/store'
import type { Role } from './lib/types'

const KASIR_ROLES: Role[] = ['kasir']
const KDS_ROLES: Role[] = ['dapur', 'produksi']
const OWNER_ROLES: Role[] = ['owner']

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const session = useSession()
  const store = useStore()
  const navigate = useNavigate()
  const location = useLocation()
  const emp = store.employees.find((e) => e.id === session?.empId)
  const expired = !!session && isSessionExpired(session)
  const inactive = !!session && (!emp || emp.status !== 'aktif')
  const wrongRole = !!session && !!emp && !expired && !inactive && !roles.includes(emp.role)

  useEffect(() => {
    if (!session) return
    if (isSessionExpired(session)) {
      markExpired()
      navigate('/staf?expired=1', { replace: true })
      return
    }
    if (!emp || emp.status !== 'aktif') {
      logout()
      navigate('/staf', { replace: true })
      return
    }
    if (!roles.includes(emp.role)) navigate(roleHome(emp.role), { replace: true })
  }, [session, emp, navigate, location.pathname, roles])

  if (!session) return <Navigate to="/staf" replace />
  if (expired || inactive || wrongRole) return <SessionExpireFallback />
  return <>{children}</>
}

/** Idle session expiry: touch lastActive on activity, redirect to login when > 60 minutes idle. */
function AuthWatcher() {
  const session = useSession()
  const navigate = useNavigate()
  useEffect(() => {
    const activity = () => touchSession()
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((ev) => window.addEventListener(ev, activity, { passive: true }))
    return () => events.forEach((ev) => window.removeEventListener(ev, activity))
  }, [])
  useEffect(() => {
    if (!session) return
    const check = () => {
      if (isSessionExpired(session)) {
        markExpired()
        navigate('/staf?expired=1', { replace: true })
      }
    }
    check()
    const id = window.setInterval(check, 10000)
    return () => window.clearInterval(id)
  }, [session, navigate])
  return null
}

interface BoundaryProps { children: ReactNode; resetKey: string }
interface BoundaryState { error: Error | null; stack: string | null }

class RouteBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, stack: null }

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('KASIRKU render error:', error, info)
    this.setState({ stack: info.componentStack || null })
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null, stack: null })
    }
  }

  render() {
    if (this.state.error) return <Error500Page error={this.state.error} componentStack={this.state.stack} />
    return this.props.children
  }
}

function AppErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  return <RouteBoundary resetKey={location.key}>{children}</RouteBoundary>
}

/** Old QR codes pointed at /order/:tableId — forward them to the customer-only URL. */
function LegacyOrderRedirect() {
  const { tableId } = useParams()
  const location = useLocation()
  return <Navigate to={`/pelanggan/${tableId}${location.search}`} replace />
}

function RoutedApp() {
  return (
    <AppErrorBoundary>
      <AuthWatcher />
      <Routes>
        {/* Dua pintu masuk: /staf (owner, kasir, dapur) dan /pelanggan/:meja (QR meja). */}
        <Route path="/" element={<Navigate to="/staf" replace />} />
        <Route path="/staf" element={<LoginPage />} />
        <Route path="/login" element={<Navigate to={`/staf${window.location.search}`} replace />} />
        <Route path="/pelanggan" element={<Navigate to="/pelanggan/07" replace />} />
        <Route path="/pelanggan/:tableId" element={<CustomerPage />} />
        <Route path="/order" element={<Navigate to="/pelanggan/07" replace />} />
        <Route path="/order/:tableId" element={<LegacyOrderRedirect />} />
        <Route path="/kasir" element={<Navigate to="/kasir/transaksi" replace />} />
        <Route path="/kasir/transaksi" element={<RequireRole roles={KASIR_ROLES}><KasirTransaksi /></RequireRole>} />
        <Route path="/kasir/verifikasi" element={<RequireRole roles={KASIR_ROLES}><KasirVerifikasi /></RequireRole>} />
        <Route path="/kasir/riwayat" element={<RequireRole roles={KASIR_ROLES}><KasirRiwayat /></RequireRole>} />
        <Route path="/kds" element={<RequireRole roles={KDS_ROLES}><KdsPage /></RequireRole>} />
        <Route path="/owner" element={<Navigate to="/owner/menu" replace />} />
        <Route path="/owner/menu" element={<RequireRole roles={OWNER_ROLES}><OwnerMenu /></RequireRole>} />
        <Route path="/owner/laporan" element={<RequireRole roles={OWNER_ROLES}><OwnerLaporan /></RequireRole>} />
        <Route path="/owner/pegawai" element={<RequireRole roles={OWNER_ROLES}><OwnerPegawai /></RequireRole>} />
        <Route path="/owner/qr" element={<RequireRole roles={OWNER_ROLES}><OwnerQr /></RequireRole>} />
        <Route path="/500" element={<Error500Page error={new Error('Simulasi error 500: halaman gagal memuat data demo.')} componentStack="at DemoError (/src/pages/Errors.tsx)" />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <DemoDock />
      <Toaster />
    </AppErrorBoundary>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <RoutedApp />
    </BrowserRouter>
  )
}
