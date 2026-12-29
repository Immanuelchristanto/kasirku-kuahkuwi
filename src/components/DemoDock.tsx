import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, ChefHat, ChevronDown, ExternalLink, FlaskConical, LogIn, PlugZap, QrCode, RotateCcw, Store, Unplug, UserRound,
} from 'lucide-react'
import { Modal } from './Modal'
import { getSession, loginAs, logout } from '../lib/auth'
import { resetDemo, setKdsOffline, simulateQrisOrder, useStore } from '../lib/store'
import { roleHome } from '../lib/format'
import { toast } from '../lib/toast'

export function DemoDock() {
  const store = useStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const isOrder = location.pathname.startsWith('/order') || location.pathname.startsWith('/pelanggan')

  // On the customer page the collapsed pill docks into the header so it never covers menu cards or CTA buttons.
  useEffect(() => {
    setSlot(isOrder ? document.getElementById('demo-dock-slot') : null)
  }, [isOrder, location.pathname, location.search])

  const switchTo = (roleKey: 'kasir' | 'dapur' | 'owner') => {
    const emp =
      store.employees.find((e) => e.username === roleKey && e.status === 'aktif') ||
      store.employees.find((e) => e.role === roleKey && e.status === 'aktif')
    if (!emp) { toast('Akun demo untuk peran ini tidak tersedia.', 'error'); return }
    loginAs(emp.id)
    setOpen(false)
    navigate(roleHome(emp.role))
    toast(`Beralih ke peran ${emp.roleTitle} — ${emp.name}.`, 'info')
  }

  const goCustomer = () => {
    setOpen(false)
    navigate('/pelanggan/07')
    toast('Beralih ke tampilan Pelanggan Meja 07.', 'info')
  }

  const goLogin = () => {
    logout()
    setOpen(false)
    navigate('/staf')
  }

  const simulate = () => {
    const tx = simulateQrisOrder()
    if (tx) toast(`Simulasi order QRIS ${tx.orderNo} (Meja ${String(tx.tableId).padStart(2, '0')}) masuk antrean verifikasi.`, 'success', 4200)
    else toast('Gagal membuat simulasi order — menu katalog tidak tersedia.', 'error')
  }

  const toggleKds = () => {
    const next = !store.settings.kdsOffline
    setKdsOffline(next)
    toast(next ? 'Koneksi KDS diputus (mode offline). Tiket tetap bisa diproses.' : 'Koneksi KDS dipulihkan.', next ? 'info' : 'success')
  }

  // Session is per-tab (so 4 tabs can hold 4 roles); pass the current empId in the hash so the new tab opens logged in.
  const openInNewTab = () => {
    const s = getSession()
    const url = window.location.pathname + window.location.search + (s ? `#kasirku-session=${encodeURIComponent(s.empId)}` : '')
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const doReset = () => {
    resetDemo()
    setResetOpen(false)
    toast('Data demo direset ke kondisi awal.', 'success')
  }

  const trigger = (
    <button
      type="button" onClick={() => setOpen(true)} aria-label="Buka Demo Dock"
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-ink-2 shadow-lift backdrop-blur transition-colors hover:border-primary hover:text-primary"
    >
      <FlaskConical size={14} strokeWidth={1.75} className="text-primary" /> Demo
      <ChevronDown size={13} strokeWidth={1.75} className="-mr-0.5 rotate-180" />
    </button>
  )

  return (
    <>
      {isOrder && slot && !open ? createPortal(trigger, slot) : (
      <div className={`fixed left-3 z-[80] print:hidden ${isOrder ? 'bottom-[80px] lg:bottom-3' : 'bottom-3'}`}>
        {!open ? trigger : (
          <div className="animate-slideUp w-[268px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-line bg-white shadow-modal">
            <div className="flex items-center justify-between bg-primary-dark px-3.5 py-2.5 text-white">
              <span className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-[0.08em]"><FlaskConical size={14} strokeWidth={1.75} className="text-process-orange" /> Demo Dock</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Minimalkan Demo Dock" className="rounded-md p-1 text-white/80 hover:bg-white/15 hover:text-white"><ChevronDown size={15} strokeWidth={1.75} /></button>
            </div>
            <div className="scroll-thin max-h-[calc(100dvh-260px)] overflow-y-auto p-2.5 lg:max-h-[60vh]">
              <p className="px-1 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Pindah Peran</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button type="button" onClick={goCustomer} className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-soft bg-panel px-2 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:bg-white"><UserRound size={14} strokeWidth={1.75} className="text-primary" /> Pelanggan 07</button>
                <button type="button" onClick={() => switchTo('kasir')} className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-soft bg-panel px-2 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:bg-white"><Store size={14} strokeWidth={1.75} className="text-primary" /> Kasir</button>
                <button type="button" onClick={() => switchTo('dapur')} className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-soft bg-panel px-2 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:bg-white"><ChefHat size={14} strokeWidth={1.75} className="text-primary" /> KDS</button>
                <button type="button" onClick={() => switchTo('owner')} className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-soft bg-panel px-2 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:bg-white"><BarChart3 size={14} strokeWidth={1.75} className="text-primary" /> Owner</button>
                <button type="button" onClick={goLogin} className="col-span-2 flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-line-soft bg-white px-2 text-[11px] font-bold text-ink-2 hover:border-primary hover:text-primary"><LogIn size={14} strokeWidth={1.75} /> Login</button>
              </div>

              <p className="mt-3 px-1 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Aksi Demo</p>
              <div className="mt-1.5 flex flex-col gap-1.5">
                <button type="button" onClick={() => { openInNewTab(); setOpen(false) }} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-line-soft bg-white px-2.5 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:text-primary"><ExternalLink size={14} strokeWidth={1.75} /> Buka di Tab Baru</button>
                <button type="button" onClick={simulate} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-line-soft bg-white px-2.5 text-left text-[11px] font-bold text-ink-2 hover:border-primary hover:text-primary"><QrCode size={14} strokeWidth={1.75} /> Simulasikan Order QRIS</button>
                <button type="button" onClick={toggleKds} className={`flex min-h-[38px] items-center gap-2 rounded-lg border px-2.5 text-left text-[11px] font-bold ${store.settings.kdsOffline ? 'border-success/30 bg-success-soft text-success-dark hover:border-success' : 'border-line-soft bg-white text-ink-2 hover:border-primary hover:text-primary'}`}>
                  {store.settings.kdsOffline ? <PlugZap size={14} strokeWidth={1.75} /> : <Unplug size={14} strokeWidth={1.75} />}
                  {store.settings.kdsOffline ? 'Pulihkan KDS' : 'Putus KDS'}
                </button>
                <button type="button" onClick={() => setResetOpen(true)} className="flex min-h-[38px] items-center gap-2 rounded-lg border border-danger/20 bg-danger-soft/50 px-2.5 text-left text-[11px] font-bold text-danger-dark hover:border-danger/50"><RotateCcw size={14} strokeWidth={1.75} /> Reset Data Demo</button>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      <Modal
        open={resetOpen} onClose={() => setResetOpen(false)} title="Reset Data Demo?" size="sm"
        subtitle="Kembalikan seluruh data ke kondisi awal demonstrasi."
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setResetOpen(false)} className="btn btn-secondary">Batal</button>
            <button type="button" onClick={doReset} className="btn btn-danger"><RotateCcw size={15} strokeWidth={1.75} /> Ya, Reset Data</button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-2">Semua transaksi baru, perubahan menu, stok, data pegawai, antrean verifikasi, dan tiket KDS akan dikembalikan ke data awal. Tindakan ini tidak dapat dibatalkan.</p>
        <p className="mt-2 rounded-lg bg-panel px-3 py-2 text-xs text-ink-3">Sesi login Anda saat ini tetap aktif.</p>
      </Modal>
    </>
  )
}
