import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BarChart3, ChefHat, ClipboardList, Clock3, History, LayoutGrid, LogOut, MapPin, QrCode, ReceiptText, ShieldCheck, Users, Wifi, WifiOff,
} from 'lucide-react'
import { Logo } from './Logo'
import { Modal } from './Modal'
import { LogDrawer } from './LogDrawer'
import { logout, markExpired, useSession } from '../lib/auth'
import { useStore, setStore } from '../lib/store'
import { clockWIB, currentShift, dateLong, roleHome, todayKey } from '../lib/format'
import { useNow, useOnline } from '../lib/hooks'
import { toast } from '../lib/toast'

export function LogoutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore()
  const session = useSession()
  const navigate = useNavigate()
  const emp = store.employees.find((e) => e.id === session?.empId)
  const cartCount = store.posCart.items.reduce((a, i) => a + i.qty, 0)
  const confirm = () => {
    if (emp?.role === 'kasir') {
      setStore((d) => { d.posCart.items = [] })
    }
    logout()
    onClose()
    toast('Anda telah keluar dari sistem. Sampai jumpa!', 'info')
    navigate('/staf', { replace: true })
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keluar dari KASIRKU?"
      subtitle={emp ? `${emp.name} · ${emp.roleTitle}` : undefined}
      size="sm"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} className="btn btn-secondary">Batal</button>
          <button type="button" onClick={confirm} className="btn btn-danger"><LogOut size={16} strokeWidth={1.75} /> Ya, Keluar</button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-ink-2">Anda akan keluar dari sesi ini dan perlu masuk kembali untuk melanjutkan.</p>
      {emp?.role === 'kasir' && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-process-orange/40 bg-process-soft px-3.5 py-3 text-xs leading-relaxed text-process">
          <ClipboardList size={16} strokeWidth={1.75} className="mt-px shrink-0" />
          <span>{cartCount > 0 ? `Keranjang pesanan berisi ${cartCount} item yang belum disimpan akan dikosongkan.` : 'Keranjang pesanan yang belum disimpan akan dikosongkan.'}</span>
        </div>
      )}
    </Modal>
  )
}

export function OnlinePill({ online }: { online: boolean }) {
  return online ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success-dark">
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-50" /><span className="relative inline-flex h-2 w-2 rounded-full bg-success" /></span>
      Online
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger-soft px-2.5 py-1 text-[11px] font-bold text-danger-dark">
      <WifiOff size={12} strokeWidth={1.75} /> Offline
    </span>
  )
}

export function LiveClock({ className = '' }: { className?: string }) {
  const now = useNow(1000)
  return <span className={`font-display tabular-nums ${className}`}>{dateLong(todayKey(new Date(now)))} · {clockWIB(new Date(now))}</span>
}

const KASIR_NAV = [
  { to: '/kasir/transaksi', label: 'Transaksi', icon: ReceiptText },
  { to: '/kasir/verifikasi', label: 'Verifikasi', icon: ShieldCheck },
  { to: '/kasir/riwayat', label: 'Riwayat', icon: History },
]

export function KasirShell({ active, children }: { active: 'transaksi' | 'verifikasi' | 'riwayat'; children: ReactNode }) {
  const store = useStore()
  const session = useSession()
  const online = useOnline()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const emp = store.employees.find((e) => e.id === session?.empId)
  const pending = store.transactions.filter((t) => t.status === 'menunggu').length
  const shift = currentShift()

  return (
    <div className="min-h-[100dvh] bg-bg lg:flex">
      <aside className="sticky top-0 hidden h-[100dvh] w-[220px] shrink-0 flex-col border-r border-line-soft bg-white px-3.5 pb-16 pt-5 lg:flex print:hidden">
        <div className="px-1.5"><Logo className="h-[50px] w-auto" /></div>
        <div className="mt-5 rounded-xl border border-line-soft bg-panel/70 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white">{emp ? emp.name.split(' ').map((n) => n[0]).slice(0, 2).join('') : 'SH'}</div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold leading-tight text-ink">{emp?.name || 'Sari Handayani'}</p>
              <p className="mt-0.5 truncate text-[11px] text-ink-3">{emp?.roleTitle || 'Kasir'} · Shift {shift}</p>
            </div>
          </div>
          <p className="mt-2.5 font-display text-[10px] uppercase tracking-wide text-ink-3">Senin–Sabtu · 11.00–20.00 WIB</p>
        </div>
        <nav aria-label="Navigasi Kasir" className="mt-5 flex flex-col gap-1">
          {KASIR_NAV.map((item) => {
            const Icon = item.icon
            const isActive = active === item.to.split('/').pop()
            return (
              <NavLink key={item.to} to={item.to} className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-bold transition-colors ${isActive ? 'bg-primary text-white shadow-sm' : 'text-ink-2 hover:bg-panel'}`}>
                <Icon size={18} strokeWidth={1.75} />
                <span className="flex-1">{item.label}</span>
                {item.to.endsWith('verifikasi') && pending > 0 && (
                  <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-display text-[10px] font-bold ${isActive ? 'bg-white text-primary' : 'bg-primary text-white'}`}>{pending}</span>
                )}
              </NavLink>
            )
          })}
        </nav>
        <div className="mt-auto rounded-xl bg-panel px-3 py-2.5 text-[11px] leading-relaxed text-ink-3">
          <p className="font-semibold text-ink-2">Tips cepat</p>
          <p className="mt-0.5"><span className="kbd !border-line !bg-white !text-ink-2">F2</span> cari menu · <span className="kbd !border-line !bg-white !text-ink-2">F9</span> simpan pesanan</p>
        </div>
        <button type="button" onClick={() => setLogoutOpen(true)} className="mt-3 flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-bold text-ink-2 transition-colors hover:bg-danger-soft hover:text-danger-dark">
          <LogOut size={18} strokeWidth={1.75} /> Keluar
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line-soft bg-white/95 backdrop-blur print:hidden">
          <div className="flex min-h-[62px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-5">
            <div className="min-w-0">
              <p className="font-display text-[13px] font-bold tracking-[0.08em] text-ink">KASIRKU POS SYSTEM</p>
              <p className="text-[11px] text-ink-3">Kedai Kuah Kuwi · Operasional Kasir</p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full border border-line-soft bg-panel px-3 py-1.5 text-[11px] font-semibold text-ink-2 md:inline-flex">
              <MapPin size={13} strokeWidth={1.75} className="text-primary" /> Gunung Anyar, Surabaya
            </span>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
              <LiveClock className="hidden text-[11px] text-ink-2 xl:inline" />
              <OnlinePill online={online} />
              <button type="button" onClick={() => setLogoutOpen(true)} className="icon-btn lg:hidden" aria-label="Keluar"><LogOut size={18} strokeWidth={1.75} /></button>
            </div>
          </div>
          <nav aria-label="Navigasi Kasir Mobile" className="flex gap-1 overflow-x-auto border-t border-line-soft px-3 py-2 lg:hidden">
            {KASIR_NAV.map((item) => {
              const Icon = item.icon
              const isActive = active === item.to.split('/').pop()
              return (
                <NavLink key={item.to} to={item.to} className={`pill-tab shrink-0 ${isActive ? 'bg-primary text-white' : 'bg-panel text-ink-2'}`}>
                  <Icon size={15} strokeWidth={1.75} /> {item.label}
                  {item.to.endsWith('verifikasi') && pending > 0 && <span className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] ${isActive ? 'bg-white text-primary' : 'bg-primary text-white'}`}>{pending}</span>}
                </NavLink>
              )
            })}
          </nav>
        </header>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  )
}

const OWNER_NAV = [
  { to: '/owner/menu', label: 'Kelola Menu', icon: LayoutGrid },
  { to: '/owner/laporan', label: 'Laporan & Rekap Keuangan', icon: BarChart3 },
  { to: '/owner/pegawai', label: 'Kelola Pegawai & Staf', icon: Users },
  { to: '/owner/qr', label: 'QR Meja Pelanggan', icon: QrCode },
]

export function OwnerShell({ active, children }: { active: 'menu' | 'laporan' | 'pegawai' | 'qr'; children: ReactNode }) {
  const store = useStore()
  const session = useSession()
  const online = useOnline()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logsOpen, setLogsOpen] = useState(false)
  const emp = store.employees.find((e) => e.id === session?.empId)
  const now = useNow(30000)

  return (
    <div className="min-h-[100dvh] bg-bg lg:flex">
      <aside className="sticky top-0 hidden h-[100dvh] w-[236px] shrink-0 flex-col border-r border-line-soft bg-white px-3.5 pb-16 pt-5 lg:flex print:hidden">
        <div className="px-1.5"><Logo className="h-[50px] w-auto" /></div>
        <div className="mt-4 px-1.5">
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-primary">Portal Owner</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">Manajemen menu, laporan &amp; staf Kedai Kuah Kuwi.</p>
        </div>
        <nav aria-label="Navigasi Owner" className="mt-5 flex flex-col gap-1">
          {OWNER_NAV.map((item) => {
            const Icon = item.icon
            const isActive = active === item.to.split('/').pop()
            return (
              <NavLink key={item.to} to={item.to} className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-left text-[13px] font-bold leading-tight transition-colors ${isActive ? 'bg-primary text-white shadow-sm' : 'text-ink-2 hover:bg-panel'}`}>
                <Icon size={18} strokeWidth={1.75} className="shrink-0" /><span>{item.label}</span>
              </NavLink>
            )
          })}
          <button type="button" onClick={() => setLogsOpen(true)} className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-left text-[13px] font-bold text-ink-2 transition-colors hover:bg-panel">
            <Clock3 size={18} strokeWidth={1.75} className="shrink-0" /> Log Aktivitas Shift
          </button>
        </nav>
        <div className="mt-auto rounded-xl border border-success/20 bg-success-soft/60 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-success-dark"><span className="h-2 w-2 rounded-full bg-success" /> Data lokal tersinkron</p>
          <p className="mt-1 font-display text-[10px] text-ink-3">Diperbarui {clockWIB(new Date(store.meta.updatedAt || now))}</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-ink-3">Sinkron antar-tab real-time via BroadcastChannel.</p>
        </div>
        <button type="button" onClick={() => setLogoutOpen(true)} className="mt-3 flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-bold text-ink-2 transition-colors hover:bg-danger-soft hover:text-danger-dark">
          <LogOut size={18} strokeWidth={1.75} /> Keluar
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line-soft bg-white/95 backdrop-blur print:hidden">
          <div className="flex min-h-[64px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[15px] font-extrabold leading-tight text-ink sm:text-base">Portal Owner &amp; Manajemen</p>
              <LiveClock className="text-[11px] text-ink-3" />
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
              <button type="button" onClick={() => setLogsOpen(true)} className="btn btn-secondary btn-sm !min-h-[40px]" aria-label="Buka Log Aktivitas Shift">
                <Clock3 size={14} strokeWidth={1.75} /> Log Aktivitas
              </button>
              <OnlinePill online={online} />
              <div className="hidden items-center gap-2 rounded-full border border-line-soft bg-panel py-1 pl-1 pr-3 md:flex">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-white">{(emp?.name || 'Pemilik Kedai').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}</div>
                <span className="text-[11px] font-bold text-ink">{emp?.name || 'Pemilik Kedai'}, <span className="text-ink-2">Owner</span></span>
              </div>
              <button type="button" onClick={() => setLogoutOpen(true)} className="icon-btn lg:hidden" aria-label="Keluar"><LogOut size={18} strokeWidth={1.75} /></button>
            </div>
          </div>
          <nav aria-label="Navigasi Owner Mobile" className="flex gap-1 overflow-x-auto border-t border-line-soft px-3 py-2 lg:hidden">
            {OWNER_NAV.map((item) => {
              const Icon = item.icon
              const isActive = active === item.to.split('/').pop()
              return (
                <NavLink key={item.to} to={item.to} className={`pill-tab shrink-0 ${isActive ? 'bg-primary text-white' : 'bg-panel text-ink-2'}`}>
                  <Icon size={15} strokeWidth={1.75} /> {item.label}
                </NavLink>
              )
            })}
          </nav>
        </header>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
      <LogDrawer open={logsOpen} onClose={() => setLogsOpen(false)} />
    </div>
  )
}

export function SessionExpireFallback() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-2 bg-panel text-ink-2">
      <Clock3 size={22} className="animate-pulse" />
      <p className="text-sm font-semibold">Sesi berakhir — mengalihkan ke halaman masuk...</p>
    </div>
  )
}

export { roleHome, markExpired }
