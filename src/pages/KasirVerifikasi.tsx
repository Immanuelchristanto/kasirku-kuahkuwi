import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, AlertTriangle, Bell, BellOff, CheckCircle2, Clock3, HandPlatter, Loader2, PhoneCall, QrCode, RefreshCw, ShieldCheck, Utensils, WifiOff, X, XCircle,
} from 'lucide-react'
import { KasirShell } from '../components/Shell'
import { Modal } from '../components/Modal'
import { useNow, useOnline } from '../lib/hooks'
import { useSession } from '../lib/auth'
import { confirmVerification, rejectVerification, setStore, pushLog, useStore } from '../lib/store'
import { itemModLines, methodLabel, rupiah, secondsSince, tableLabel, timeHM, timerStr } from '../lib/format'
import type { HelpCall, Transaction } from '../lib/types'
import { toast } from '../lib/toast'
import { playDoubleBell, playSingleBell, unlockAudio } from '../lib/sound'

type Tab = 'semua' | 'qris' | 'tunai' | 'bantuan'

const REASONS = ['Mutasi belum masuk', 'Nominal tidak sesuai', 'Menu habis', 'Dibatalkan pelanggan', 'Lainnya']
const SUGGESTIONS = [
  'Dana belum masuk ke rekening kedai. Silakan cek mutasi atau bayar ulang.',
  'Nominal transfer tidak sesuai tagihan. Mohon bayar ulang sesuai total.',
  'Menu yang dipesan sedang habis. Silakan pesan menu lain atau bayar di kasir.',
  'Pesanan dibatalkan. Silakan hubungi kasir bila ingin memesan ulang.',
]

function SkeletonVerif() {
  return (
    <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6" aria-busy="true" aria-label="Memuat antrean verifikasi">
      <div className="flex items-center justify-between gap-3">
        <div><div className="skeleton h-6 w-72" /><div className="skeleton mt-2 h-3 w-56" /></div>
        <div className="flex gap-2"><div className="skeleton h-10 w-36 rounded-xl" /><div className="skeleton h-10 w-32 rounded-xl" /></div>
      </div>
      <div className="mt-4 flex gap-2">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-9 w-32 rounded-full" />)}</div>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card overflow-hidden">
            <div className="skeleton h-10 w-full !rounded-none" />
            <div className="space-y-3 p-4"><div className="skeleton h-6 w-1/2" /><div className="skeleton h-3 w-2/3" /><div className="skeleton h-20 w-full" /><div className="skeleton h-12 w-full" /><div className="skeleton h-11 w-full" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function KasirVerifikasi() {
  const store = useStore()
  const session = useSession()
  const online = useOnline()
  const now = useNow(1000)
  const emp = store.employees.find((e) => e.id === session?.empId)
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('semua')
  const [refreshing, setRefreshing] = useState(false)
  const [confirmTrx, setConfirmTrx] = useState<Transaction | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [rejectTrx, setRejectTrx] = useState<Transaction | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectMessage, setRejectMessage] = useState('')
  const [rejectError, setRejectError] = useState<string | null>(null)
  const [recent, setRecent] = useState<Array<{ key: string; label: string; orderNo: string; total: number }>>([])
  const confirmBtnRef = useRef<HTMLButtonElement>(null)
  const soundOn = store.settings.verifySound

  useEffect(() => {
    if (slow) { setLoading(true); return }
    const t = window.setTimeout(() => setLoading(false), 420)
    return () => window.clearTimeout(t)
  }, [slow])

  const pending = useMemo(() => store.transactions.filter((t) => t.status === 'menunggu').sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)), [store.transactions])
  const pendingQris = pending.filter((t) => t.method === 'qris')
  const pendingTunai = pending.filter((t) => t.method === 'tunai')
  const helpPending = store.helpCalls.filter((h) => h.status === 'terkirim')
  const overdueCount = pending.filter((t) => secondsSince(t.createdAt, now) > 300).length

  const filtered = tab === 'qris' ? pendingQris : tab === 'tunai' ? pendingTunai : pending

  // New queue alert sound (cross-tab safe): compare against the previous id set.
  const seenPendingRef = useRef<Set<string> | null>(null)
  useEffect(() => {
    const ids = new Set(pending.map((t) => t.id))
    if (seenPendingRef.current === null) { seenPendingRef.current = ids; return }
    let fresh = 0
    ids.forEach((id) => { if (!seenPendingRef.current!.has(id)) fresh += 1 })
    seenPendingRef.current = ids
    if (fresh > 0 && soundOn) playDoubleBell()
  }, [pending, soundOn])

  useEffect(() => { if (confirmTrx) window.setTimeout(() => confirmBtnRef.current?.focus(), 80) }, [confirmTrx])

  const toggleSound = () => {
    const next = !soundOn
    setStore((d) => { d.settings.verifySound = next })
    if (next) { unlockAudio(); playSingleBell(); toast('Bunyi notifikasi diaktifkan.', 'info', 2000) }
    else toast('Bunyi notifikasi dimatikan.', 'info', 2000)
  }

  const refresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    await new Promise((r) => window.setTimeout(r, 650))
    setRefreshing(false)
    toast('Data antrean verifikasi diperbarui.', 'info', 2000)
  }

  const openConfirm = (tx: Transaction) => { setConfirmError(null); setConfirmTrx(tx) }

  const doConfirm = async () => {
    if (!confirmTrx || confirming) return
    if (!emp) { setConfirmError('Sesi kasir tidak ditemukan. Silakan masuk kembali.'); return }
    setConfirming(true)
    await new Promise((r) => window.setTimeout(r, 200))
    const res = confirmVerification(confirmTrx.id, emp)
    setConfirming(false)
    if (res.error) { setConfirmError(res.error); return }
    const label = confirmTrx.tableId ? `Meja ${String(confirmTrx.tableId).padStart(2, '0')}` : `${confirmTrx.orderNo} (Kasir)`
    setRecent((r) => [{ key: `${confirmTrx.id}-${Date.now()}`, label, orderNo: confirmTrx.orderNo, total: confirmTrx.total }, ...r].slice(0, 5))
    toast(`${label} dikonfirmasi — tiket dikirim ke Dapur.`, 'success', 3600)
    setConfirmTrx(null)
    setConfirmError(null)
  }

  const openReject = (tx: Transaction) => {
    setRejectTrx(tx); setRejectReason(''); setRejectMessage(''); setRejectError(null)
  }

  const pickReason = (r: string) => {
    setRejectReason(r); setRejectError(null)
    const idx = REASONS.indexOf(r)
    if (!rejectMessage.trim() && idx >= 0 && idx < SUGGESTIONS.length) setRejectMessage(SUGGESTIONS[idx].slice(0, 120))
  }

  const doReject = () => {
    if (!rejectTrx) return
    if (!rejectReason) { setRejectError('Pilih alasan penolakan terlebih dahulu.'); return }
    if (!emp) { setRejectError('Sesi kasir tidak ditemukan.'); return }
    const res = rejectVerification(rejectTrx.id, rejectReason, rejectMessage, emp)
    if (res.error) { setRejectError(res.error); return }
    toast(`${rejectTrx.orderNo} ditolak. Pelanggan melihat status Ditolak dan pesan Anda.`, 'info', 3600)
    setRejectTrx(null)
  }

  const handleCall = (call: HelpCall) => {
    setStore((d) => {
      const c = d.helpCalls.find((x) => x.id === call.id)
      if (!c || c.status === 'ditangani') return
      c.status = 'ditangani'; c.handledAt = new Date().toISOString()
      pushLog(d, emp?.name || 'Kasir', 'bantuan', `Panggilan bantuan Meja ${String(c.tableId || 0).padStart(2, '0')} (${c.type}) ditandai ditangani.`)
    })
    toast(`Panggilan ${tableLabel({ tableId: call.tableId })} ditandai ditangani.`, 'success', 2600)
  }

  if (loading || slow) return <KasirShell active="verifikasi"><SkeletonVerif /></KasirShell>

  const tabs: Array<{ key: Tab; label: string; count: number; icon: typeof QrCode }> = [
    { key: 'semua', label: 'Semua', count: pending.length, icon: ShieldCheck },
    { key: 'qris', label: 'Khusus QRIS', count: pendingQris.length, icon: QrCode },
    { key: 'tunai', label: 'Tunai Kasir', count: pendingTunai.length, icon: Utensils },
    { key: 'bantuan', label: 'Panggilan Bantuan Meja', count: helpPending.length, icon: PhoneCall },
  ]

  return (
    <KasirShell active="verifikasi">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg font-bold tracking-[0.04em] text-ink sm:text-xl">PESANAN PELANGGAN &amp; VERIFIKASI</h1>
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 font-display text-xs font-bold text-white" aria-label={`${pending.length} antrean`}>{pending.length}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-3">Pesanan yang dikirim pelanggan dari QR meja (QRIS sudah dibayar / bayar di kasir) tampil di sini lengkap dengan item pesanannya. Periksa dana masuk, lalu konfirmasi agar tiket otomatis dikirim ke KDS.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={toggleSound} aria-pressed={soundOn} className={`btn btn-sm !min-h-[42px] ${soundOn ? 'btn-secondary' : 'btn-ghost !border !border-line-soft !bg-white'}`}>
              {soundOn ? <Bell size={16} strokeWidth={1.75} /> : <BellOff size={16} strokeWidth={1.75} />}
              Bunyi Notifikasi: {soundOn ? 'Aktif' : 'Nonaktif'}
            </button>
            <button type="button" onClick={() => { void refresh() }} disabled={refreshing} className="btn btn-primary btn-sm !min-h-[42px]">
              <RefreshCw size={15} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Menyegarkan...' : 'Refresh Data'}
            </button>
          </div>
        </div>

        {!online && (
          <div role="alert" className="mt-4 rounded-xl border border-process-orange/50 bg-process-soft px-4 py-3 text-process">
            <div className="flex items-start gap-2.5">
              <WifiOff size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">Mode Offline — Protokol Cek Manual</p>
                <ol className="mt-1 list-inside list-decimal space-y-0.5">
                  <li>Cocokkan nominal mutasi bank dengan total pada kartu pesanan.</li>
                  <li>Gunakan tombol <span className="font-bold">Konfirmasi Manual</span>; keputusan dicatat lokal dan disinkronkan saat online.</li>
                  <li>Bila ragu atau dana belum jelas, minta pelanggan beralih ke pembayaran tunai di kasir.</li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {overdueCount > 0 && (
          <div role="alert" className="mt-4 flex items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-danger-dark">
            <AlertTriangle size={18} strokeWidth={1.75} className="shrink-0" />
            <p className="text-xs font-bold leading-relaxed">{overdueCount} pesanan sudah menunggu lebih dari 5 menit. Segera verifikasi agar pelanggan tidak menunggu terlalu lama.</p>
          </div>
        )}

        {recent.length > 0 && (
          <section aria-label="Baru saja dikonfirmasi" className="mt-4 rounded-xl border border-success/25 bg-success-soft/70 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-success-dark"><CheckCircle2 size={15} strokeWidth={2} /> Baru Saja Dikonfirmasi</h2>
              <button type="button" onClick={() => setRecent([])} className="rounded-md p-1 text-success-dark/70 hover:bg-white/50" aria-label="Tutup panel konfirmasi terbaru"><X size={14} strokeWidth={1.75} /></button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {recent.map((r) => (
                <span key={r.key} className="inline-flex items-center gap-1.5 rounded-lg border border-success/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-success-dark">
                  <CheckCircle2 size={13} strokeWidth={2} /> {r.label} · <span className="font-display">{r.orderNo}</span> · {rupiah(r.total)} · Diterima Dapur
                </span>
              ))}
            </div>
          </section>
        )}

        <div className="scroll-thin -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter antrean verifikasi">
          {tabs.map((t) => {
            const Icon = t.icon
            const active = tab === t.key
            return (
              <button key={t.key} type="button" role="tab" aria-selected={active} onClick={() => setTab(t.key)}
                className={`pill-tab shrink-0 border ${active ? 'border-primary bg-primary text-white' : 'border-line-soft bg-white text-ink-2 hover:bg-panel'}`}>
                <Icon size={14} strokeWidth={1.75} /> {t.label}
                <span className={`rounded-full px-1.5 py-px font-display text-[10px] ${active ? 'bg-white/20 text-white' : t.key === 'bantuan' && t.count > 0 ? 'bg-process-soft text-process' : 'bg-panel-2 text-ink-3'}`}>{t.count}</span>
              </button>
            )
          })}
        </div>

        {tab === 'bantuan' ? (
          <HelpCallsTab calls={store.helpCalls} now={now} onHandle={handleCall} />
        ) : filtered.length === 0 ? (
          <div className="card mt-5 p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-success-soft text-success"><ShieldCheck size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">{pending.length === 0 ? 'Antrean verifikasi bersih' : `Tidak ada antrean ${tab === 'qris' ? 'QRIS' : 'Tunai Kasir'}`}</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">{pending.length === 0 ? 'Semua pembayaran sudah diverifikasi. Pesanan baru dari Self-Order QR akan muncul di sini secara otomatis.' : 'Pilih tab Semua untuk melihat antrean lain, atau tunggu pesanan baru masuk.'}</p>
            <button type="button" onClick={() => setTab('semua')} className="btn btn-secondary btn-sm mt-4">Lihat Semua Antrean</button>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((tx) => {
              const waited = secondsSince(tx.createdAt, now)
              const overdue = waited > 300
              const label = tx.tableId ? `Meja ${String(tx.tableId).padStart(2, '0')}` : tx.orderNo
              return (
                <article key={tx.id} className={`card flex flex-col overflow-hidden ${overdue ? 'border-danger/50 shadow-md' : ''}`} aria-label={`Pesanan ${label} ${tx.orderNo}`}>
                  <div className={`flex items-center justify-between gap-2 px-4 py-2.5 ${overdue ? 'bg-danger text-white' : 'bg-panel-2 text-ink-2'}`}>
                    <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-[0.06em]">
                      {overdue ? <AlertTriangle size={14} strokeWidth={1.75} /> : <Clock3 size={14} strokeWidth={1.75} />}
                      {overdue ? 'Menunggu > 5 Menit' : 'Menunggu Verifikasi'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-display text-xs font-bold tabular-nums" aria-label={`Waktu tunggu ${timerStr(waited)}`}>
                      <Clock3 size={13} strokeWidth={1.75} /> {timerStr(waited)}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-[22px] font-bold leading-none text-ink">{label}</h2>
                        <p className="mt-1.5 text-xs text-ink-3"><span className="font-bold text-primary">Pesanan Pelanggan</span> · Order <span className="font-display font-bold text-ink-2">#{tx.orderNo}</span> · Masuk <span className="font-display font-semibold text-ink-2">{timeHM(tx.createdAt)} WIB</span></p>
                      </div>
                      <span className={`badge shrink-0 ${tx.method === 'qris' ? 'bg-primary text-white' : 'bg-process-soft text-process'}`}>{tx.method === 'qris' ? 'QRIS' : 'Tunai Kasir'}</span>
                    </div>

                    {tx.method === 'qris' && tx.paymentClaimed && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-success-soft px-2.5 py-1.5 text-[11px] font-bold text-success-dark"><CheckCircle2 size={13} strokeWidth={2} /> Pelanggan sudah bayar QRIS — cek mutasi, lalu konfirmasi.</p>
                    )}
                    {tx.method === 'qris' && !tx.paymentClaimed && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-process-soft px-2.5 py-1.5 text-[11px] font-semibold text-process"><AlertCircle size={13} strokeWidth={1.75} /> Sinyal pembayaran bank belum terdeteksi — cek mutasi manual.</p>
                    )}
                    {tx.method === 'tunai' && (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-process-soft px-2.5 py-1.5 text-[11px] font-semibold text-process"><AlertCircle size={13} strokeWidth={1.75} /> Pelanggan memilih bayar di kasir — konfirmasi setelah uang diterima.</p>
                    )}

                    <ul className="mt-3 flex-1 space-y-2 border-t border-line-soft pt-3">
                      {tx.items.map((it) => (
                        <li key={it.uid}>
                          <div className="flex items-start justify-between gap-2 text-[13px]">
                            <p className="min-w-0 font-bold leading-snug text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</p>
                          </div>
                          {itemModLines(it).length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {itemModLines(it).map((line, i) => <span key={i} className="badge max-w-full truncate bg-panel-2 text-ink-2" title={line}>{line}</span>)}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                    {tx.note && <p className="mt-2 rounded-lg border-l-[3px] border-process-orange bg-process-soft/60 px-2.5 py-1.5 text-[11px] italic text-process">Catatan: {tx.note}</p>}

                    <div className="mt-3 flex items-end justify-between gap-2 border-t border-line-soft pt-3">
                      <div>
                        <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Total {tx.method === 'qris' ? 'QRIS' : 'Tunai'}</p>
                        <p className="mt-0.5 font-display text-[28px] font-bold leading-none text-primary">{rupiah(tx.total)}</p>
                        <p className="mt-1 text-[10px] text-ink-3">Subtotal {rupiah(tx.subtotal)} · PB1 10% {rupiah(tx.pb1)}</p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-[1fr_1.4fr] gap-2">
                      <button type="button" onClick={() => openReject(tx)} className="btn btn-secondary btn-sm !min-h-[46px] !border-danger/30 !text-danger hover:!bg-danger-soft"><XCircle size={16} strokeWidth={1.75} /> Tolak</button>
                      <button type="button" onClick={() => openConfirm(tx)} className="btn btn-dark btn-sm !min-h-[46px]"><CheckCircle2 size={16} strokeWidth={1.75} /> Konfirmasi</button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* KSR-12 Konfirmasi */}
      <Modal
        open={!!confirmTrx} onClose={() => { if (!confirming) setConfirmTrx(null) }} title="Konfirmasi Pembayaran?" size="md"
        subtitle={confirmTrx ? `${confirmTrx.tableId ? `Meja ${String(confirmTrx.tableId).padStart(2, '0')}` : 'Kasir'} · Order #${confirmTrx.orderNo}` : undefined}
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" disabled={confirming} onClick={() => setConfirmTrx(null)} className="btn btn-secondary">Batal <span className="kbd !border-line !bg-white !text-ink-3">Esc</span></button>
            <button ref={confirmBtnRef} type="button" disabled={confirming} onClick={() => { void doConfirm() }} className="btn btn-dark !min-h-[46px]">
              {confirming ? <><Loader2 size={16} className="animate-spin" /> Mengirim...</> : <><CheckCircle2 size={16} strokeWidth={1.75} /> {online ? 'Ya, Konfirmasi & Kirim Dapur' : 'Konfirmasi Manual & Kirim Dapur'}</>}
            </button>
          </div>
        }
      >
        {confirmTrx && (
          <div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-panel px-2 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Nominal</p><p className="mt-1 font-display text-lg font-bold text-primary">{rupiah(confirmTrx.total)}</p></div>
              <div className="rounded-xl bg-panel px-2 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Waktu Tunggu</p><p className="mt-1 font-display text-lg font-bold text-ink">{timerStr(secondsSince(confirmTrx.createdAt))}</p></div>
              <div className="rounded-xl bg-panel px-2 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Metode</p><p className="mt-1 font-display text-lg font-bold text-ink">{methodLabel(confirmTrx.method)}</p></div>
            </div>
            <ul className="mt-3 divide-y divide-line-soft rounded-xl border border-line-soft">
              {confirmTrx.items.map((it) => (
                <li key={it.uid} className="px-3.5 py-2.5">
                  <div className="flex justify-between gap-2 text-sm"><span className="font-bold"><span className="font-display text-primary">{it.qty}×</span> {it.name}</span></div>
                  {itemModLines(it).map((line, i) => <p key={i} className="mt-1 text-[11px] leading-snug text-ink-2">• {line}</p>)}
                </li>
              ))}
            </ul>
            {confirmError && <p role="alert" className="mt-3 flex items-start gap-1.5 rounded-lg bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-dark"><AlertCircle size={14} className="mt-px shrink-0" /> {confirmError}</p>}
            {!online && <p className="mt-3 rounded-lg bg-process-soft px-3 py-2 text-[11px] leading-relaxed text-process">Anda online? Tidak — keputusan ini dicatat manual dan akan disinkronkan otomatis saat koneksi kembali.</p>}
            <p className="mt-3 text-[11px] leading-relaxed text-ink-3">Setelah dikonfirmasi: stok berkurang, transaksi tercatat lunas, tiket masuk KDS kolom DITERIMA, dan status pelanggan berubah menjadi “Diterima Dapur”.</p>
          </div>
        )}
      </Modal>

      {/* KSR-13 Tolak */}
      <Modal
        open={!!rejectTrx} onClose={() => setRejectTrx(null)} title="Tolak Pesanan?" size="md"
        subtitle={rejectTrx ? `${rejectTrx.tableId ? `Meja ${String(rejectTrx.tableId).padStart(2, '0')}` : 'Kasir'} · Order #${rejectTrx.orderNo} · ${rupiah(rejectTrx.total)}` : undefined}
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setRejectTrx(null)} className="btn btn-secondary">Batal</button>
            <button type="button" onClick={doReject} disabled={!rejectReason} className="btn btn-danger"><XCircle size={16} strokeWidth={1.75} /> Tolak Pesanan</button>
          </div>
        }
      >
        <div className="space-y-4">
          <fieldset>
            <legend className="text-sm font-bold text-ink">Alasan penolakan <span className="text-danger">*</span></legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {REASONS.map((r) => (
                <button key={r} type="button" onClick={() => pickReason(r)} aria-pressed={rejectReason === r}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-bold transition-colors ${rejectReason === r ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-2 hover:bg-panel'}`}>
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${rejectReason === r ? 'border-white bg-white text-primary' : 'border-line'}`}>{rejectReason === r && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}</span>
                  {r}
                </button>
              ))}
            </div>
            {!rejectReason && rejectError && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-danger"><AlertCircle size={13} /> {rejectError}</p>}
          </fieldset>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="reject-msg" className="text-sm font-bold text-ink">Pesan untuk pelanggan</label>
              <span className="font-display text-[11px] text-ink-3">{rejectMessage.length}/120</span>
            </div>
            <textarea id="reject-msg" rows={3} maxLength={120} value={rejectMessage} onChange={(e) => setRejectMessage(e.target.value.slice(0, 120))} placeholder="Tulis pesan singkat yang akan tampil di layar pelanggan..." className="input mt-2 resize-none" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s, i) => (
                <button key={i} type="button" onClick={() => setRejectMessage(s.slice(0, 120))} className="min-h-[32px] rounded-full border border-line-soft bg-panel px-2.5 py-1 text-left text-[10px] font-semibold text-ink-2 hover:border-primary hover:text-primary">
                  {['Dana belum masuk', 'Nominal tidak sesuai', 'Menu habis', 'Dibatalkan'][i]}
                </button>
              ))}
            </div>
          </div>
          <p className="rounded-lg bg-panel px-3 py-2 text-[11px] leading-relaxed text-ink-3">Pelanggan akan melihat status <span className="font-bold text-danger">Ditolak</span> beserta alasan dan pesan ini, lalu bisa memilih bayar ulang via QRIS atau bayar di kasir.</p>
        </div>
      </Modal>
    </KasirShell>
  )
}

function HelpCallsTab({ calls, now, onHandle }: { calls: HelpCall[]; now: number; onHandle: (c: HelpCall) => void }) {
  const sorted = [...calls].sort((a, b) => {
    const pa = a.status === 'terkirim' ? 0 : 1
    const pb = b.status === 'terkirim' ? 0 : 1
    if (pa !== pb) return pa - pb
    return +new Date(b.createdAt) - +new Date(a.createdAt)
  })
  if (!sorted.length) {
    return (
      <div className="card mt-5 p-10 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-panel text-ink-3"><HandPlatter size={30} strokeWidth={1.75} /></div>
        <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada panggilan bantuan</h2>
        <p className="mt-1 text-sm text-ink-2">Permintaan dari layar pelanggan (sendok/garpu, kuah tambahan, panggil pelayan) akan muncul di sini.</p>
      </div>
    )
  }
  return (
    <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {sorted.map((c) => {
        const pending = c.status === 'terkirim'
        const waited = secondsSince(c.createdAt, now)
        return (
          <article key={c.id} className={`card p-4 ${pending ? 'border-process-orange/50' : 'opacity-80'}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${pending ? 'bg-process-soft text-process' : 'bg-success-soft text-success'}`}><HandPlatter size={19} strokeWidth={1.75} /></div>
                <div>
                  <h3 className="font-display text-base font-bold leading-tight text-ink">{tableLabel({ tableId: c.tableId })}</h3>
                  <p className="text-[11px] text-ink-3">{timeHM(c.createdAt)} WIB · {timerStr(waited)} lalu</p>
                </div>
              </div>
              <span className={`badge ${pending ? 'bg-process-soft text-process' : 'bg-success-soft text-success-dark'}`}>{pending ? 'Terkirim' : 'Sedang Ditangani'}</span>
            </div>
            <p className="mt-3 text-sm font-bold text-ink">{c.type}</p>
            {c.note ? <p className="mt-1.5 rounded-lg border-l-[3px] border-process-orange bg-process-soft/50 px-2.5 py-2 text-xs italic leading-relaxed text-process">“{c.note}”</p> : <p className="mt-1.5 text-xs italic text-ink-3">Tanpa catatan tambahan.</p>}
            <button type="button" disabled={!pending} onClick={() => onHandle(c)} className={`btn btn-sm mt-3 w-full !min-h-[44px] ${pending ? 'btn-primary' : 'btn-secondary'}`}>
              {pending ? <><CheckCircle2 size={16} strokeWidth={1.75} /> Tandai Ditangani</> : <><CheckCircle2 size={16} strokeWidth={1.75} /> Sudah Ditangani</>}
            </button>
          </article>
        )
      })}
    </div>
  )
}
