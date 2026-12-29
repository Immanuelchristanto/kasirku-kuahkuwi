import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronDown, Copy, Home, LifeBuoy, RefreshCw, ServerCrash, TriangleAlert } from 'lucide-react'
import { Logo } from '../components/Logo'
import { useSession } from '../lib/auth'
import { useStore } from '../lib/store'
import { roleHome } from '../lib/format'
import { toast } from '../lib/toast'

function useHomeTarget() {
  const session = useSession()
  const store = useStore()
  const emp = store.employees.find((e) => e.id === session?.empId)
  const home = emp ? roleHome(emp.role) : '/staf'
  const label = emp ? `Beranda ${emp.role === 'owner' ? 'Owner' : emp.role === 'kasir' ? 'Kasir' : 'Dapur'}` : 'Masuk ke KASIRKU'
  return { home, label }
}

export function NotFoundPage() {
  const navigate = useNavigate()
  const { home, label } = useHomeTarget()

  const goBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate(home, { replace: true })
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-lg text-center">
        <div className="flex justify-center"><Logo className="h-12 w-auto" /></div>
        <div className="card relative mt-6 overflow-hidden px-5 py-8 sm:px-8 sm:py-10">
          <span aria-hidden className="pointer-events-none absolute -right-6 -top-8 select-none font-display text-[128px] font-bold leading-none tracking-tighter text-panel-2">404</span>
          <div className="relative">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-process-soft text-process"><TriangleAlert size={30} strokeWidth={1.75} /></span>
            <p className="mt-4 font-display text-xs font-bold uppercase tracking-[0.18em] text-primary">Kesalahan 404</p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">Halaman tidak ditemukan</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-2">Alamat yang Anda buka tidak tersedia, sudah dipindahkan, atau salah ketik. Periksa kembali tautan atau kembali ke halaman utama.</p>
            <div className="mt-6 flex flex-col-reverse justify-center gap-2.5 sm:flex-row">
              <button type="button" onClick={goBack} className="btn btn-secondary"><ArrowLeft size={16} strokeWidth={1.75} /> Kembali ke Sebelumnya</button>
              <Link to={home} className="btn btn-primary"><Home size={16} strokeWidth={1.75} /> {label}</Link>
            </div>
          </div>
        </div>
        <p className="mt-4 text-[11px] text-ink-3">Kedai Kuah Kuwi Surabaya · KASIRKU POS System</p>
      </div>
    </div>
  )
}

export function Error500Page({ error, componentStack }: { error?: Error; componentStack?: string | null }) {
  const home = useHomeTarget()
  const [detailsOpen, setDetailsOpen] = useState(true)
  const detail = [
    `Waktu (WIB): ${new Date().toLocaleString('id-ID')}`,
    `Halaman: ${typeof window !== 'undefined' ? window.location.pathname + window.location.search : '-'}`,
    `Pesan: ${error?.message || 'Terjadi kesalahan tidak terduga saat merender halaman.'}`,
    error?.stack ? `Stack:\n${error.stack}` : '',
    componentStack ? `Komponen:\n${componentStack.trim()}` : '',
  ].filter(Boolean).join('\n')

  const copyDetail = async () => {
    try {
      await navigator.clipboard.writeText(detail)
      toast('Rincian teknis disalin ke clipboard.', 'success', 2200)
    } catch {
      toast('Gagal menyalin otomatis. Pilih teks rincian secara manual.', 'error', 2600)
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="flex justify-center"><Logo className="h-12 w-auto" /></div>
        <div className="card mt-6 overflow-hidden">
          <div className="px-5 pb-2 pt-7 text-center sm:px-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger"><ServerCrash size={30} strokeWidth={1.75} /></span>
            <p className="mt-4 font-display text-xs font-bold uppercase tracking-[0.18em] text-danger">Kesalahan 500</p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink">Terjadi kesalahan tak terduga</h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-2">Halaman gagal ditampilkan, tetapi data demo Anda di penyimpanan lokal tetap aman. Muat ulang halaman; bila masih gagal, kirim rincian teknis ke teknisi.</p>
          </div>
          <div className="px-5 pb-5 pt-4 sm:px-8">
            <button type="button" onClick={() => setDetailsOpen((v) => !v)} aria-expanded={detailsOpen} className="flex w-full items-center justify-between gap-2 rounded-t-xl border border-line-soft bg-panel px-3.5 py-2.5 text-left font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-2">
              Rincian Teknis <ChevronDown size={15} strokeWidth={1.75} className={`transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
            </button>
            {detailsOpen && (
              <div className="rounded-b-xl border border-t-0 border-line-soft bg-ink p-3.5 text-white">
                <pre className="scroll-thin max-h-52 overflow-auto whitespace-pre-wrap break-words font-display text-[11px] leading-relaxed text-white/85">{detail}</pre>
                <button type="button" onClick={() => { void copyDetail() }} className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[11px] font-bold text-white hover:bg-white/20"><Copy size={13} strokeWidth={1.75} /> Salin Rincian</button>
              </div>
            )}
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <button type="button" onClick={() => window.location.reload()} className="btn btn-primary"><RefreshCw size={16} strokeWidth={1.75} /> Muat Ulang</button>
              <a href={`https://wa.me/6281230001001?text=${encodeURIComponent(`Halo, saya mengalami error 500 di KASIRKU:\n${detail.slice(0, 600)}`)}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><LifeBuoy size={16} strokeWidth={1.75} /> Hubungi Teknisi</a>
            </div>
            <div className="mt-4 text-center">
              <Link to={home.home} className="text-xs font-bold text-primary underline-offset-2 hover:underline">{home.label}</Link>
            </div>
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] text-ink-3">Kedai Kuah Kuwi Surabaya · KASIRKU POS System</p>
      </div>
    </div>
  )
}
