import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, Bell, BellOff, Check, CheckCheck, CheckCircle2, CheckSquare, ChefHat, Clock3, CookingPot, History, Loader2, LogOut, MessageSquareText, PlugZap, RefreshCw, Square, Timer, Wifi, WifiOff, X,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Modal } from '../components/Modal'
import { LogoutDialog } from '../components/Shell'
import { useNow, useOnline } from '../lib/hooks'
import { useSession } from '../lib/auth'
import { moveKdsTicket, pushLog, setKdsOffline, setStore, useStore } from '../lib/store'
import {
  clockWIB, itemModLines, rupiah, secondsSince, tableLabel, timeHM, timerStr,
} from '../lib/format'
import type { KdsStage, KdsTicket, Station } from '../lib/types'
import { toast } from '../lib/toast'
import { playDoubleBell, playSingleBell, unlockAudio } from '../lib/sound'

type StationFilter = 'Semua Stasiun' | Station
const STATION_OPTIONS: StationFilter[] = ['Semua Stasiun', 'Wok & Kuah', 'Mie & Chili', 'Fryer', 'Bar']

interface UndoItem { ticketId: string; prevStage: KdsStage; unarchive?: boolean }
interface UndoToast { id: number; message: string; items: UndoItem[] }

function KdsSkeleton() {
  return (
    <div className="min-h-[100dvh] bg-bg">
      <div className="flex flex-wrap items-center gap-4 border-b border-line-soft bg-white px-4 py-3 sm:px-6">
        <Logo className="h-10 w-auto" />
        <div><div className="skeleton h-5 w-52" /><div className="skeleton mt-1.5 h-3 w-36" /></div>
        <div className="ml-auto flex gap-2"><div className="skeleton h-8 w-24 rounded-full" /><div className="skeleton h-8 w-32 rounded-full" /></div>
      </div>
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="grid gap-3 md:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="card h-24 p-4"><div className="skeleton h-3 w-28" /><div className="skeleton mt-3 h-8 w-20" /><div className="skeleton mt-2 h-3 w-40" /></div>)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {[1, 2, 3].map((c) => (
            <div key={c}>
              <div className="skeleton mb-3 h-12 w-full rounded-xl" />
              {[1, 2].map((i) => <div key={i} className="card mb-3 space-y-3 p-4"><div className="skeleton h-6 w-32" /><div className="skeleton h-16 w-full" /><div className="skeleton h-12 w-full" /></div>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

interface CardProps {
  ticket: KdsTicket
  now: number
  hotkey?: string
  isOldestProcessed?: boolean
  onStart?: () => void
  onFinish?: () => void
  onArchive?: () => void
  onToggleCooked?: (itemUid: string) => void
}

function KdsCard({ ticket, now, hotkey, isOldestProcessed, onStart, onFinish, onArchive, onToggleCooked }: CardProps) {
  const elapsed = secondsSince(ticket.createdAt, now)
  const over = elapsed >= 600
  const label = tableLabel(ticket, ticket.counterLabel)
  const stageMeta = ticket.stage === 'diterima'
    ? { text: 'DITERIMA', cls: 'bg-process-soft text-process', top: 'border-t-process-orange' }
    : ticket.stage === 'diproses'
      ? { text: 'DIPROSES', cls: 'bg-[#FBE7D9] text-process', top: 'border-t-primary' }
      : { text: 'SELESAI', cls: 'bg-success-soft text-success-dark', top: 'border-t-success' }
  const payCls = ticket.paymentLabel.includes('QRIS') ? 'bg-success-soft text-success-dark' : 'bg-process-soft text-process'

  return (
    <article className={`card overflow-hidden border-t-4 ${over ? 'border-danger/50' : ''} ${stageMeta.top}`} aria-label={`Tiket ${label} ${ticket.orderNo} status ${stageMeta.text}`}>
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <span className={`badge !px-2 !py-1 !text-[11px] ${stageMeta.cls}`}>
          {ticket.stage === 'selesai' ? <CheckCircle2 size={13} strokeWidth={2} /> : ticket.stage === 'diproses' ? <CookingPot size={13} strokeWidth={2} /> : <Timer size={13} strokeWidth={2} />}
          {stageMeta.text}
        </span>
        <span className={`inline-flex items-center gap-1 font-display text-xs font-bold tabular-nums ${over ? 'text-danger' : 'text-ink-2'}`} aria-label={`Waktu sejak masuk ${timerStr(elapsed)}`}>
          <Clock3 size={13} strokeWidth={1.75} /> {timerStr(elapsed)}
        </span>
      </div>

      {over && (
        <div className="mx-4 mt-2.5 flex items-center gap-1.5 rounded-lg bg-danger px-2.5 py-2 text-[11px] font-bold leading-snug text-white" role="alert">
          <AlertTriangle size={14} strokeWidth={2} className="shrink-0" /> WAKTU MELEBIHI BATAS 10 MENIT - PRIORITASKAN
        </div>
      )}

      <div className="px-4 pb-4 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-primary px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wide text-white">{label}</span>
          <span className="chip !rounded-md !border-line-soft !bg-panel !px-2 !py-1 !text-[10px] !font-bold uppercase">{ticket.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In'}</span>
          <span className={`badge !rounded-md !px-2 !py-1 !text-[10px] ${payCls}`}>{ticket.paymentLabel}</span>
          <span className="ml-auto font-display text-[11px] font-semibold text-ink-3">#{ticket.orderNo} · {timeHM(ticket.createdAt)}</span>
        </div>

        <ul className="mt-3 space-y-2.5 border-t border-dashed border-line-soft pt-3">
          {ticket.items.map((it) => {
            const lines = itemModLines(it)
            const cooked = ticket.cooked.includes(it.uid)
            return (
              <li key={it.uid}>
                <div className="flex items-start gap-2">
                  <span className="inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md bg-panel-2 px-1.5 font-display text-[13px] font-bold text-ink">{it.qty}×</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-bold leading-snug text-ink">{it.name}</p>
                    <p className="mt-0.5 text-[10px] text-ink-3">Stasiun {it.station}{it.sku ? ` · ${it.sku}` : ''}</p>
                    {lines.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {lines.map((line, i) => (
                          <span key={i} className={`badge max-w-full !whitespace-normal !rounded-md !px-1.5 !py-1 !text-left !text-[10px] !leading-snug ${line.startsWith('Catatan') ? 'bg-process-soft text-process' : 'bg-ink text-white'}`}>{line}</span>
                        ))}
                      </div>
                    )}
                    {ticket.stage === 'diproses' && onToggleCooked && (
                      <button
                        type="button" onClick={() => onToggleCooked(it.uid)} aria-pressed={cooked}
                        className={`mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${cooked ? 'border-success/30 bg-success-soft text-success-dark' : 'border-line bg-white text-ink-2 hover:bg-panel'}`}
                      >
                        {cooked ? <CheckSquare size={15} strokeWidth={2} /> : <Square size={15} strokeWidth={1.75} />} {cooked ? 'Sudah Matang' : 'Tandai Sudah Matang'}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {ticket.note && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border-l-4 border-process-orange bg-process-soft px-3 py-2.5 text-process">
            <MessageSquareText size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" />
            <div className="text-xs leading-relaxed">
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em]">Catatan Pelanggan</p>
              <p className="mt-0.5 font-semibold italic">“{ticket.note}”</p>
            </div>
          </div>
        )}

        <div className="mt-3.5">
          {ticket.stage === 'diterima' && onStart && (
            <button type="button" onClick={onStart} className="btn btn-dark !min-h-[48px] w-full text-sm">
              <CookingPot size={17} strokeWidth={1.75} /> Mulai Diproses {hotkey && <span className="kbd !border-white/25 !bg-white/15">{hotkey}</span>}
            </button>
          )}
          {ticket.stage === 'diproses' && onFinish && (
            <button type="button" onClick={onFinish} className="btn btn-primary !min-h-[48px] w-full text-sm">
              <CheckCheck size={17} strokeWidth={1.75} /> Tandai Selesai {isOldestProcessed && <span className="kbd !border-white/25 !bg-white/15">Space</span>}
            </button>
          )}
          {ticket.stage === 'selesai' && onArchive && (
            <button type="button" onClick={onArchive} className="btn btn-success !min-h-[48px] w-full text-sm">
              <CheckCircle2 size={17} strokeWidth={1.75} /> Selesai Diantar (Arsipkan)
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function KdsPage() {
  const store = useStore()
  const session = useSession()
  const navOnline = useOnline()
  const now = useNow(1000)
  const emp = store.employees.find((e) => e.id === session?.empId)
  const actor = emp?.name || 'Tim Dapur'
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const [loading, setLoading] = useState(true)
  const [stationFilter, setStationFilter] = useState<StationFilter>('Semua Stasiun')
  const [soundOn, setSoundOn] = useState(store.settings.kdsSound)
  const [refreshing, setRefreshing] = useState(false)
  const [attempt, setAttempt] = useState(1)
  const [reconnecting, setReconnecting] = useState(false)
  const [reconnected, setReconnected] = useState<{ count: number; ping: number } | null>(null)
  const [undoToast, setUndoToast] = useState<UndoToast | null>(null)
  const [finishAllOpen, setFinishAllOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const finishAllConfirmRef = useRef<HTMLButtonElement>(null)

  const offline = store.settings.kdsOffline || !navOnline

  useEffect(() => {
    if (slow) { setLoading(true); return }
    const t = window.setTimeout(() => setLoading(false), 500)
    return () => window.clearTimeout(t)
  }, [slow])

  const activeAll = useMemo(() => store.kds.filter((t) => !t.archived), [store.kds])
  const byStation = useMemo(() => {
    const sorted = [...activeAll].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
    if (stationFilter === 'Semua Stasiun') return sorted
    return sorted.filter((t) => t.items.some((it) => it.station === stationFilter))
  }, [activeAll, stationFilter])
  const diterima = useMemo(() => byStation.filter((t) => t.stage === 'diterima'), [byStation])
  const diproses = useMemo(() => byStation.filter((t) => t.stage === 'diproses'), [byStation])
  const selesai = useMemo(() => byStation.filter((t) => t.stage === 'selesai'), [byStation])
  const activeCount = byStation.length
  const activeQueue = diterima.length + diproses.length

  // Offline "mencari sinyal" attempt counter
  useEffect(() => {
    if (!offline) { setAttempt(1); return }
    setAttempt(1)
    const id = window.setInterval(() => setAttempt((a) => a + 1), 2500)
    return () => window.clearInterval(id)
  }, [offline])

  // Auto-close green reconnected banner after 5 seconds
  useEffect(() => {
    if (!reconnected) return
    const t = window.setTimeout(() => setReconnected(null), 5000)
    return () => window.clearTimeout(t)
  }, [reconnected])

  // Undo toast auto-dismiss after 5 seconds
  useEffect(() => {
    if (!undoToast) return
    const t = window.setTimeout(() => setUndoToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [undoToast])

  // Double bell on new ticket (cross-tab)
  const seenTicketsRef = useRef<Set<string> | null>(null)
  const soundRef = useRef(soundOn)
  useEffect(() => { soundRef.current = soundOn }, [soundOn])
  useEffect(() => {
    const ids = new Set(store.kds.filter((t) => !t.archived).map((t) => t.id))
    if (seenTicketsRef.current === null) { seenTicketsRef.current = ids; return }
    let fresh = 0
    ids.forEach((id) => { if (!seenTicketsRef.current!.has(id)) fresh += 1 })
    seenTicketsRef.current = ids
    if (fresh > 0 && soundRef.current) playDoubleBell()
  }, [store.kds])

  useEffect(() => { if (finishAllOpen) window.setTimeout(() => finishAllConfirmRef.current?.focus(), 80) }, [finishAllOpen])

  const showUndo = (message: string, items: UndoItem[]) => {
    setUndoToast({ id: Date.now(), message, items })
  }

  const startTicket = (t: KdsTicket) => {
    const label = tableLabel(t, t.counterLabel)
    moveKdsTicket(t.id, 'diproses', actor)
    showUndo(`${label} dipindahkan ke kolom DIPROSES`, [{ ticketId: t.id, prevStage: 'diterima' }])
  }

  const finishTicket = (t: KdsTicket) => {
    const label = tableLabel(t, t.counterLabel)
    moveKdsTicket(t.id, 'selesai', actor)
    showUndo(`${label} dipindahkan ke kolom SELESAI`, [{ ticketId: t.id, prevStage: 'diproses' }])
  }

  const archiveTicket = (t: KdsTicket) => {
    const label = tableLabel(t, t.counterLabel)
    setStore((d) => {
      const x = d.kds.find((k) => k.id === t.id)
      if (!x) return
      x.archived = true
      x.archivedAt = new Date().toISOString()
      pushLog(d, actor, 'kds', `${label} (${x.orderNo}) selesai diantar waiter dan diarsipkan.`)
    })
    showUndo(`${label} selesai diantar dan diarsipkan`, [{ ticketId: t.id, prevStage: 'selesai', unarchive: true }])
  }

  const undoLast = () => {
    if (!undoToast) return
    const { items } = undoToast
    items.forEach((u) => {
      if (u.unarchive) {
        setStore((d) => {
          const x = d.kds.find((k) => k.id === u.ticketId)
          if (x) { x.archived = false; x.archivedAt = undefined }
        })
      } else {
        moveKdsTicket(u.ticketId, u.prevStage, actor)
      }
    })
    if (items.some((u) => u.unarchive)) toast('Pengarsipan dibatalkan — tiket kembali ke kolom SELESAI.', 'info', 2200)
    else toast('Perpindahan tiket dibatalkan.', 'info', 2200)
    setUndoToast(null)
  }

  const toggleCooked = (ticketId: string, itemUid: string) => {
    setStore((d) => {
      const t = d.kds.find((x) => x.id === ticketId)
      if (!t) return
      if (t.cooked.includes(itemUid)) t.cooked = t.cooked.filter((x) => x !== itemUid)
      else t.cooked = [...t.cooked, itemUid]
    })
  }

  const openFinishAll = () => setFinishAllOpen(true)

  const finishAll = () => {
    const eligible = byStation.filter((t) => t.stage === 'diterima' || t.stage === 'diproses')
    if (!eligible.length) { setFinishAllOpen(false); return }
    const nowIso = new Date().toISOString()
    setStore((d) => {
      eligible.forEach((orig) => {
        const t = d.kds.find((x) => x.id === orig.id)
        if (!t) return
        const prev = t.stage
        t.stage = 'selesai'
        t.finishedAt = nowIso
        t.cooked = Array.from(new Set([...t.cooked, ...t.items.map((i) => i.uid)]))
        pushLog(d, actor, 'kds', `${tableLabel(t, t.counterLabel)} (${t.orderNo}) ditandai SELESAI lewat Selesaikan Semua (dari ${prev.toUpperCase()}).`)
      })
    })
    showUndo(`${eligible.length} tiket dipindahkan ke kolom SELESAI`, eligible.map((t) => ({ ticketId: t.id, prevStage: t.stage })))
    setFinishAllOpen(false)
  }

  const reconnect = async () => {
    if (reconnecting) return
    setReconnecting(true)
    await new Promise((r) => window.setTimeout(r, 800))
    const count = activeAll.length
    setKdsOffline(false)
    setReconnecting(false)
    setAttempt(1)
    setReconnected({ count, ping: Math.floor(18 + Math.random() * 22) })
  }

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setStore((d) => { d.settings.kdsSound = next })
    if (next) { unlockAudio(); playSingleBell(); toast('Suara bel KDS diaktifkan.', 'info', 2000) }
    else toast('Suara bel KDS dimatikan.', 'info', 2000)
  }

  const refresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    await new Promise((r) => window.setTimeout(r, 550))
    setRefreshing(false)
    toast('Antrean KDS disegarkan.', 'info', 1800)
  }

  const testBell = () => { unlockAudio(); playDoubleBell(); toast('Bel ganda dibunyikan — suara notifikasi tiket baru.', 'info', 2400) }

  // Hotkeys F1..F9 and Space
  const hotRef = useRef({ diterima, diproses, startTicket, finishTicket })
  hotRef.current = { diterima, diproses, startTicket, finishTicket }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (loading || finishAllOpen || historyOpen || logoutOpen) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName || ''
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || !!target?.isContentEditable
      if (typing) return
      const fnMatch = /^F([1-9])$/.exec(e.key)
      if (fnMatch) {
        const idx = Number(fnMatch[1]) - 1
        const t = hotRef.current.diterima[idx]
        if (t) { e.preventDefault(); hotRef.current.startTicket(t) }
        return
      }
      if (e.code === 'Space') {
        if (['BUTTON', 'A'].includes(tag)) return
        const oldest = hotRef.current.diproses[0]
        if (oldest) { e.preventDefault(); hotRef.current.finishTicket(oldest) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loading, finishAllOpen, historyOpen, logoutOpen])

  if (loading || slow) return <KdsSkeleton />

  const archived = store.kds.filter((t) => t.archived).sort((a, b) => +new Date(b.archivedAt || b.finishedAt || b.createdAt) - +new Date(a.archivedAt || a.finishedAt || a.createdAt))
  const noTicketsAtAll = activeAll.length === 0

  return (
    <div className="min-h-[100dvh] bg-bg">
      <header className="sticky top-0 z-30 border-b border-line-soft bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex min-h-[66px] max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-5 xl:px-6">
          <div className="flex items-center gap-3">
            <Logo className="h-10 w-auto" />
            <div className="hidden h-8 w-px bg-line-soft sm:block" />
            <div>
              <h1 className="font-display text-sm font-bold tracking-[0.06em] text-ink sm:text-[15px]">KASIRKU - DAPUR (KDS)</h1>
              <p className="text-[11px] text-ink-3">Kedai Kuah Kuwi · Layar Dapur</p>
            </div>
          </div>
          <span className="chip !border-primary/20 !bg-process-soft/60 !text-primary-dark"><ChefHat size={13} strokeWidth={1.75} /> Antrean Aktif: <span className="font-display">{activeQueue}</span></span>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
            {offline && !reconnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger-soft px-2.5 py-1 font-display text-[11px] font-bold text-danger-dark"><WifiOff size={13} strokeWidth={1.75} /> TERPUTUS</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-1 font-display text-[11px] font-bold text-success-dark"><Wifi size={13} strokeWidth={1.75} /> Online</span>
            )}
            <span className="rounded-full border border-line-soft bg-panel px-3 py-1 font-display text-[11px] font-semibold text-ink-2">{clockWIB(new Date(now))}</span>
            <button type="button" onClick={() => setLogoutOpen(true)} className="btn btn-secondary btn-sm !min-h-[38px]"><LogOut size={15} strokeWidth={1.75} /> Keluar</button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        {/* T5 offline / reconnected banner */}
        {reconnected ? (
          <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-success-dark">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success text-white"><Wifi size={18} strokeWidth={1.75} /></span>
            <div className="min-w-0 flex-1 text-xs leading-relaxed sm:text-sm">
              <p className="font-display font-bold tracking-[0.02em]">KONEKSI KEMBALI NORMAL • SINKRON SUKSES</p>
              <p className="mt-0.5 text-[11px] text-success-dark/85">Ping {reconnected.ping} ms · {reconnected.count} tiket terlindungi tersinkron ke gateway POS.</p>
            </div>
            <button type="button" onClick={() => setReconnected(null)} aria-label="Tutup banner koneksi pulih" className="icon-btn text-success-dark hover:bg-white/50"><X size={18} strokeWidth={1.75} /></button>
          </div>
        ) : offline ? (
          <div role="alert" style={{ backgroundColor: '#FFDAD6' }} className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-danger/30 px-4 py-3.5 text-danger-dark">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger text-white"><WifiOff size={20} strokeWidth={1.75} /></span>
            <div className="min-w-[220px] flex-1">
              <p className="font-display text-[13px] font-bold leading-snug tracking-[0.02em]">KONEKSI TERPUTUS — MENCARI SINYAL POS (PERCOBAAN KE-{attempt})</p>
              <p className="mt-1 text-[11px] leading-relaxed text-danger-dark/85">Gateway: <span className="font-bold">TIDAK TERJANGKAU</span> · Offline Cache: <span className="font-bold">{activeAll.length} Tiket Terlindungi</span>. Jangan hentikan dapur — tiket tetap bisa diproses dan akan disinkronkan saat pulih.</p>
            </div>
            <button type="button" onClick={() => { void reconnect() }} disabled={reconnecting} className="btn btn-primary !min-h-[46px] shrink-0">
              {reconnecting ? <><Loader2 size={17} className="animate-spin" /> Menyambungkan...</> : <><PlugZap size={17} strokeWidth={1.75} /> Sambungkan Kembali</>}
            </button>
          </div>
        ) : null}

        {/* KPI */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="card flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Pesanan Aktif</p>
              <p className="mt-1 font-display text-[32px] font-bold leading-none text-ink">{activeQueue}</p>
              <p className="mt-1.5 text-[11px] text-ink-3">Baru {diterima.length} · Sedang dimasak {diproses.length}</p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-process-soft text-process"><Timer size={24} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Pesanan Diproses</p>
              <p className="mt-1 font-display text-[32px] font-bold leading-none text-ink">{diproses.length}</p>
              <p className="mt-1.5 text-[11px] text-ink-3">{diproses.length ? `Sedang diolah di wok & stasiun · ${diproses.filter((t) => t.tableId).length} meja` : 'Belum ada yang sedang dimasak'}</p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white"><CookingPot size={24} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Selesai Siap Saji</p>
              <p className="mt-1 font-display text-[32px] font-bold leading-none text-ink">{selesai.length}</p>
              <p className="mt-1.5 text-[11px] text-ink-3">Siap diantar waiter ke meja pelanggan</p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-success-soft text-success"><CheckCircle2 size={24} strokeWidth={1.75} /></span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label htmlFor="kds-station" className="label whitespace-nowrap">Filter Stasiun</label>
          <select id="kds-station" value={stationFilter} onChange={(e) => setStationFilter(e.target.value as StationFilter)} className="input !min-h-[42px] w-auto min-w-[170px] flex-none !py-2 text-xs font-bold">
            {STATION_OPTIONS.map((s) => <option key={s} value={s}>{s === 'Semua Stasiun' ? 'Semua Stasiun (Wok & Kuah, Mie & Chili, Fryer, Bar)' : s}</option>)}
          </select>
          <button type="button" onClick={() => { void refresh() }} disabled={refreshing} aria-label="Refresh antrean KDS" className="btn btn-secondary btn-sm !min-h-[42px]">
            <RefreshCw size={15} strokeWidth={1.75} className={refreshing ? 'animate-spin' : ''} /> <span className="hidden sm:inline">{refreshing ? 'Menyegarkan...' : 'Refresh'}</span>
          </button>
          <button type="button" onClick={toggleSound} aria-pressed={soundOn} className={`btn btn-sm !min-h-[42px] ${soundOn ? 'btn-secondary' : 'btn-ghost !border !border-line-soft !bg-white'}`}>
            {soundOn ? <Bell size={15} strokeWidth={1.75} /> : <BellOff size={15} strokeWidth={1.75} />} Suara Bel: {soundOn ? 'Aktif' : 'Nonaktif'}
          </button>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-[11px] text-ink-3 lg:inline"><span className="kbd !border-line !bg-white !text-ink-2">F1</span>–<span className="kbd !border-line !bg-white !text-ink-2">F9</span> mulai · <span className="kbd !border-line !bg-white !text-ink-2">Space</span> selesai tiket terlama</span>
            <button type="button" onClick={openFinishAll} disabled={diterima.length + diproses.length === 0} className="btn btn-secondary btn-sm !min-h-[42px]">
              <CheckCheck size={15} strokeWidth={1.75} /> Selesaikan Semua
            </button>
          </div>
        </div>

        {noTicketsAtAll ? (
          <div className="card mt-5 p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-success-soft text-success"><CheckCheck size={32} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Dapur bersih — belum ada pesanan aktif</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Semua tiket sudah selesai diantar. Pesanan baru dari Kasir atau Self-Order yang dikonfirmasi akan muncul di kolom DITERIMA dengan bunyi bel ganda.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={testBell} className="btn btn-secondary btn-sm"><Bell size={15} strokeWidth={1.75} /> Uji Notifikasi Bunyi</button>
              <button type="button" onClick={() => setHistoryOpen(true)} className="btn btn-primary btn-sm"><History size={15} strokeWidth={1.75} /> Buka Riwayat Masakan</button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
            {/* DITERIMA */}
            <section aria-label="Kolom Diterima" className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-line-soft bg-white px-4 py-3 shadow-card">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-1.5 rounded-full bg-process-orange" />
                  <div>
                    <h2 className="font-display text-sm font-bold tracking-[0.06em] text-ink">DITERIMA</h2>
                    <p className="text-[11px] text-ink-3">Perlu Dimasak Segera</p>
                  </div>
                </div>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-process-soft px-2 font-display text-xs font-bold text-process">{diterima.length}</span>
              </div>
              <div className="space-y-3">
                {diterima.length === 0 && <div className="rounded-xl border border-dashed border-line bg-white/50 px-4 py-6 text-center text-xs text-ink-3">Tidak ada tiket baru di kolom ini.</div>}
                {diterima.map((t, i) => (
                  <KdsCard key={t.id} ticket={t} now={now} hotkey={i < 9 ? `F${i + 1}` : undefined} onStart={() => startTicket(t)} />
                ))}
              </div>
            </section>

            {/* DIPROSES */}
            <section aria-label="Kolom Diproses" className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-line-soft bg-white px-4 py-3 shadow-card">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-1.5 rounded-full bg-primary" />
                  <div>
                    <h2 className="font-display text-sm font-bold tracking-[0.06em] text-ink">DIPROSES</h2>
                    <p className="text-[11px] text-ink-3">Sedang Diolah / Di Wok</p>
                  </div>
                </div>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#FBE7D9] px-2 font-display text-xs font-bold text-process">{diproses.length}</span>
              </div>
              <div className="space-y-3">
                {diproses.length === 0 && <div className="rounded-xl border border-dashed border-line bg-white/50 px-4 py-6 text-center text-xs text-ink-3">Belum ada tiket yang sedang dimasak.</div>}
                {diproses.map((t, i) => (
                  <KdsCard key={t.id} ticket={t} now={now} isOldestProcessed={i === 0} onFinish={() => finishTicket(t)} onToggleCooked={(itemUid) => toggleCooked(t.id, itemUid)} />
                ))}
              </div>
            </section>

            {/* SELESAI */}
            <section aria-label="Kolom Selesai" className="min-w-0">
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-line-soft bg-white px-4 py-3 shadow-card">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-1.5 rounded-full bg-success" />
                  <div>
                    <h2 className="font-display text-sm font-bold tracking-[0.06em] text-ink">SELESAI</h2>
                    <p className="text-[11px] text-ink-3">Siap Diantar Waiter</p>
                  </div>
                </div>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-success-soft px-2 font-display text-xs font-bold text-success-dark">{selesai.length}</span>
              </div>
              <div className="space-y-3">
                {selesai.length === 0 && <div className="rounded-xl border border-dashed border-line bg-white/50 px-4 py-6 text-center text-xs text-ink-3">Belum ada tiket yang siap diantar.</div>}
                {selesai.map((t) => (
                  <KdsCard key={t.id} ticket={t} now={now} onArchive={() => archiveTicket(t)} />
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Undo toast (5s) */}
      {undoToast && (
        <div key={undoToast.id} className="animate-slideUp fixed bottom-5 right-4 z-[70] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-ink px-4 py-3 text-xs font-semibold text-white shadow-modal sm:right-6" role="status">
          <CheckCircle2 size={16} strokeWidth={1.75} className="shrink-0 text-success-soft" />
          <span className="min-w-0 flex-1 leading-snug">{undoToast.message}</span>
          <button type="button" onClick={undoLast} className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1.5 font-bold text-white hover:bg-white/25">Batalkan</button>
        </div>
      )}

      {/* KDS-03 Selesaikan Semua */}
      <Modal
        open={finishAllOpen} onClose={() => setFinishAllOpen(false)} title="Selesaikan Semua Pesanan?" size="md"
        subtitle={`${diterima.length + diproses.length} tiket aktif akan ditandai selesai.`}
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setFinishAllOpen(false)} className="btn btn-secondary">Batal</button>
            <button ref={finishAllConfirmRef} type="button" onClick={finishAll} className="btn btn-primary"><CheckCheck size={16} strokeWidth={1.75} /> Ya, Selesaikan Semua</button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-2">Seluruh tiket di kolom <span className="font-bold text-ink">DITERIMA</span> dan <span className="font-bold text-ink">DIPROSES</span> akan dipindahkan ke kolom <span className="font-bold text-success-dark">SELESAI</span> dan ditandai siap diantar waiter{stationFilter !== 'Semua Stasiun' ? ` (hanya stasiun ${stationFilter})` : ''}.</p>
        <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto scroll-thin rounded-xl border border-line-soft p-2.5">
          {[...diterima, ...diproses].map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg bg-panel px-2.5 py-2 text-xs">
              <span className="font-bold text-ink">{tableLabel(t, t.counterLabel)} <span className="font-display font-semibold text-ink-3">#{t.orderNo}</span></span>
              <span className="badge bg-white text-ink-2">{t.stage.toUpperCase()}</span>
            </li>
          ))}
        </ul>
      </Modal>

      {/* Riwayat Masakan */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Riwayat Masakan" subtitle="Tiket yang sudah selesai diantar dan diarsipkan." size="lg"
        footer={<button type="button" onClick={() => setHistoryOpen(false)} className="btn btn-secondary w-full">Tutup Riwayat</button>}
      >
        {archived.length === 0 ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><History size={26} strokeWidth={1.75} /></div>
            <p className="mt-3 text-sm font-bold text-ink-2">Belum ada riwayat masakan</p>
            <p className="mt-1 text-xs text-ink-3">Tiket yang diarsipkan dari kolom SELESAI akan tampil di sini.</p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {archived.map((t) => (
              <li key={t.id} className="rounded-xl border border-line-soft bg-panel/40 px-3.5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-primary px-2 py-0.5 font-display text-[11px] font-bold uppercase text-white">{tableLabel(t, t.counterLabel)}</span>
                  <span className="font-display text-[11px] font-semibold text-ink-3">#{t.orderNo}</span>
                  <span className="badge ml-auto bg-success-soft text-success-dark"><CheckCircle2 size={11} /> Selesai {t.finishedAt ? timeHM(t.finishedAt) : ''}</span>
                </div>
                <ul className="mt-2 space-y-1">
                  {t.items.map((it) => (
                    <li key={it.uid} className="text-xs text-ink-2"><span className="font-display font-bold text-primary">{it.qty}×</span> <span className="font-semibold text-ink">{it.name}</span>{itemModLines(it).length > 0 && <span className="text-[11px] text-ink-3"> — {itemModLines(it).join(' · ')}</span>}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  )
}
