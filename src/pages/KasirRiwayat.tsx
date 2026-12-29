import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, Banknote, CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, FilterX, History, Printer, QrCode, ReceiptText, RefreshCw, RotateCcw, Search, SearchX, Wallet, X,
} from 'lucide-react'
import { KasirShell } from '../components/Shell'
import { ReceiptModal } from '../components/Receipt'
import { useStore } from '../lib/store'
import { useSession } from '../lib/auth'
import {
  channelLabel, currentShift, dateLong, dateTimeShort, itemModLines, itemSubtotal, itemUnit, methodLabel, rupiah, shiftLabel, shiftOfTime, tableLabel, timeHM, todayKey,
} from '../lib/format'
import { normalize } from '../lib/files'
import type { Transaction } from '../lib/types'
import { downloadCSV } from '../lib/files'
import { printHtml } from '../lib/print'
import { toast } from '../lib/toast'

const PAGE_SIZE = 8
type MethodTab = 'semua' | 'tunai' | 'qris'
type ChannelFilter = 'semua' | 'self_order' | 'kasir' | 'bungkus'

function SkeletonRiwayat() {
  return (
    <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6" aria-busy="true" aria-label="Memuat riwayat transaksi">
      <div className="skeleton h-7 w-64" /><div className="skeleton mt-2 h-3 w-80" />
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        {[1, 2, 3].map((i) => <div key={i} className="card space-y-3 p-4"><div className="skeleton h-3 w-28" /><div className="skeleton h-8 w-40" /><div className="skeleton h-3 w-36" /></div>)}
      </div>
      <div className="card mt-5 overflow-hidden">
        <div className="flex gap-2 border-b border-line-soft p-4"><div className="skeleton h-9 w-24 rounded-full" /><div className="skeleton h-9 w-24 rounded-full" /><div className="skeleton h-9 w-24 rounded-full" /></div>
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="flex items-center gap-4 border-b border-line-soft px-4 py-3.5"><div className="skeleton h-4 w-12" /><div className="skeleton h-4 w-28" /><div className="skeleton h-4 w-24" /><div className="skeleton h-4 w-16" /><div className="skeleton ml-auto h-4 w-24" /><div className="skeleton h-8 w-24" /></div>)}
      </div>
    </div>
  )
}

function exportRows(txs: Transaction[]) {
  return [
    ['Jam', 'ID Transaksi', 'No Order', 'Asal/Meja', 'Kanal', 'Tipe', 'Metode', 'Status', 'Subtotal', 'PB1 10%', 'Total', 'Kasir', 'ID Transaksi Bank'],
    ...txs.map((t) => [timeHM(t.paidAt || t.createdAt), t.id, t.orderNo, tableLabel(t), channelLabel(t.channel), t.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In', methodLabel(t.method), t.status === 'lunas' ? 'LUNAS' : t.status.toUpperCase(), t.subtotal, t.pb1, t.total, t.cashierName || t.verifiedBy || '-', t.bankId || '-']),
  ]
}

export default function KasirRiwayat() {
  const store = useStore()
  const session = useSession()
  const emp = store.employees.find((e) => e.id === session?.empId)
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const [loading, setLoading] = useState(!slow)
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState<MethodTab>('semua')
  const [channel, setChannel] = useState<ChannelFilter>('semua')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [printTx, setPrintTx] = useState<Transaction | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (slow) { setLoading(true); return }
    const t = window.setTimeout(() => { setLoading(false); if (stateParam === 'gagal') setLoadError(true) }, 420)
    return () => window.clearTimeout(t)
  }, [slow, stateParam])

  useEffect(() => { setPage(1) }, [tab, channel, search])

  const retry = () => { setLoadError(false); setLoading(true); window.setTimeout(() => setLoading(false), 420) }

  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => dialogRef.current?.focus(), 50)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [selected])

  const today = todayKey()
  const todays = useMemo(
    () => store.transactions.filter((t) => t.status === 'lunas' && t.dateKey === today).sort((a, b) => +new Date(b.paidAt || b.createdAt) - +new Date(a.paidAt || a.createdAt)),
    [store.transactions, today],
  )

  const kpi = useMemo(() => {
    const total = todays.reduce((a, t) => a + t.total, 0)
    const tunaiTx = todays.filter((t) => t.method === 'tunai')
    const qrisTx = todays.filter((t) => t.method === 'qris')
    const tunai = tunaiTx.reduce((a, t) => a + t.total, 0)
    const qris = qrisTx.reduce((a, t) => a + t.total, 0)
    return { total, tunai, qris, count: todays.length, tunaiCount: tunaiTx.length, qrisCount: qrisTx.length, tunaiPct: total ? Math.round((tunai / total) * 100) : 0, qrisPct: total ? Math.round((qris / total) * 100) : 0 }
  }, [todays])

  const filtered = useMemo(() => {
    const q = normalize(search)
    return todays.filter((t) => {
      if (tab !== 'semua' && t.method !== tab) return false
      if (channel !== 'semua' && t.channel !== channel) return false
      if (!q) return true
      const hay = normalize([t.id, t.orderNo, tableLabel(t), channelLabel(t.channel), methodLabel(t.method), t.cashierName, t.bankId || '', ...t.items.map((i) => i.name)].join(' '))
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [todays, tab, channel, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const filterActive = tab !== 'semua' || channel !== 'semua' || !!search.trim()

  const activeFilterLabels: string[] = []
  if (tab !== 'semua') activeFilterLabels.push(tab === 'qris' ? 'QRIS' : 'Tunai')
  if (channel !== 'semua') activeFilterLabels.push(channelLabel(channel))
  if (search.trim()) activeFilterLabels.push(`“${search.trim()}”`)

  const resetFilters = () => { setTab('semua'); setChannel('semua'); setSearch('') }

  const exportFiltered = () => {
    if (!filtered.length) { toast('Tidak ada transaksi untuk diekspor.', 'error'); return }
    downloadCSV(`riwayat-kasirku-${today}.csv`, exportRows(filtered))
    toast(`${filtered.length} transaksi diekspor ke CSV (UTF-8 BOM).`, 'success')
  }

  const printShift = () => {
    const shift = currentShift()
    const list = todays.filter((t) => shiftOfTime(t.paidAt || t.createdAt) === shift).sort((a, b) => +new Date(a.paidAt || a.createdAt) - +new Date(b.paidAt || b.createdAt))
    const total = list.reduce((a, t) => a + t.total, 0)
    const tunai = list.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0)
    const qris = total - tunai
    const kasir = emp?.name || 'Sari Handayani'
    printHtml(`
      <div style="max-width:820px;margin:0 auto">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #85101F;padding-bottom:12px">
          <div><div style="font-family:Georgia,serif;font-weight:700;color:#85101F;font-size:28px;line-height:1">Kuah Kuwi</div><div style="font-size:10px;letter-spacing:2px;color:#85101F;font-weight:700;margin-top:3px">KEDAI KUAH KUWI SURABAYA</div></div>
          <div style="text-align:right;font-size:10px;color:#584140">Perumahan IKIP, Jl. Gunung Anyar Indah Gg. II B A No. 30,<br/>Gunung Anyar, Surabaya · Senin–Sabtu 11.00–20.00 WIB</div>
        </div>
        <h1 style="font-size:18px;margin:16px 0 2px">Rekap Shift Kasir</h1>
        <p style="margin:0;color:#584140;font-size:11px">${dateLong(today)} · ${shiftLabel(shift)} · Kasir: ${kasir}</p>
        <table style="margin-top:14px">
          <tr><th>Jumlah Transaksi</th><th>Tunai</th><th>QRIS</th><th>Total Pemasukan</th></tr>
          <tr><td class="jarak" style="font-size:16px;font-weight:700">${list.length}</td><td class="jarak" style="font-size:16px;font-weight:700">${rupiah(tunai)}</td><td class="jarak" style="font-size:16px;font-weight:700">${rupiah(qris)}</td><td class="jarak" style="font-size:16px;font-weight:700;color:#85101F">${rupiah(total)}</td></tr>
        </table>
        <table style="margin-top:16px">
          <thead><tr><th>Jam</th><th>ID</th><th>No. Order</th><th>Asal/Meja</th><th>Kanal</th><th>Metode</th><th class="r">Subtotal</th><th class="r">PB1 10%</th><th class="r">Total</th></tr></thead>
          <tbody>${list.map((t) => `<tr><td class="jarak">${timeHM(t.paidAt || t.createdAt)}</td><td class="jarak">${t.id}</td><td class="jarak">${t.orderNo}</td><td>${tableLabel(t)}</td><td>${channelLabel(t.channel)}</td><td>${methodLabel(t.method)}</td><td class="r jarak">${rupiah(t.subtotal)}</td><td class="r jarak">${rupiah(t.pb1)}</td><td class="r jarak"><b>${rupiah(t.total)}</b></td></tr>`).join('') || '<tr><td colspan="9" class="c">Belum ada transaksi pada shift ini.</td></tr>'}</tbody>
        </table>
        <p style="margin-top:18px;font-size:10px;color:#6E5655">Dicetak ${dateTimeShort(new Date().toISOString())} WIB · KASIRKU POS · Rekap shift otomatis dari transaksi lunas.</p>
      </div>`)
    toast('Rekap shift dikirim ke antrean cetak.', 'info')
  }

  if (loading || slow) return <KasirShell active="riwayat"><SkeletonRiwayat /></KasirShell>

  if (loadError) {
    return (
      <KasirShell active="riwayat">
        <div className="flex min-h-[70vh] items-center justify-center p-6">
          <div className="card w-full max-w-md p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger"><AlertCircle size={28} strokeWidth={1.75} /></div>
            <h1 className="mt-4 text-xl font-extrabold text-ink">Gagal Memuat Riwayat Transaksi</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">Data transaksi gagal dibaca dari penyimpanan lokal. Transaksi yang sudah tersimpan tetap aman.</p>
            <button type="button" onClick={retry} className="btn btn-primary mt-5 w-full"><RefreshCw size={16} strokeWidth={1.75} /> Muat Ulang</button>
          </div>
        </div>
      </KasirShell>
    )
  }

  return (
    <KasirShell active="riwayat">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Riwayat Transaksi</h1>
            <p className="mt-0.5 text-xs text-ink-3">Transaksi lunas hari ini · {dateLong(today)} · {kpi.count} transaksi</p>
          </div>
          <button type="button" onClick={printShift} className="btn btn-secondary btn-sm !min-h-[42px]"><Printer size={15} strokeWidth={1.75} /> Cetak Rekap Shift</button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Total Pemasukan</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white"><Wallet size={18} strokeWidth={1.75} /></span>
            </div>
            <p className="mt-2 font-display text-[28px] font-bold leading-none text-ink">{rupiah(kpi.total)}</p>
            <p className="mt-2 text-[11px] text-ink-3">{kpi.count} transaksi lunas · termasuk PB1 10%</p>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Tunai</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-process-soft text-process"><Banknote size={18} strokeWidth={1.75} /></span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
              <p className="font-display text-[28px] font-bold leading-none text-ink">{rupiah(kpi.tunai)}</p>
              <span className="badge bg-process-soft text-process">{kpi.tunaiPct}% · {kpi.tunaiCount} trx</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel-4"><div className="h-full rounded-full bg-process-orange" style={{ width: `${kpi.tunaiPct}%` }} /></div>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">QRIS</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success-soft text-success"><QrCode size={18} strokeWidth={1.75} /></span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
              <p className="font-display text-[28px] font-bold leading-none text-ink">{rupiah(kpi.qris)}</p>
              <span className="badge bg-success-soft text-success-dark">{kpi.qrisPct}% · {kpi.qrisCount} trx</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel-4"><div className="h-full rounded-full bg-success" style={{ width: `${kpi.qrisPct}%` }} /></div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full border border-line-soft bg-white p-1" role="tablist" aria-label="Filter metode pembayaran">
            {(['semua', 'tunai', 'qris'] as MethodTab[]).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-[36px] rounded-full px-4 text-xs font-bold transition-colors ${tab === k ? 'bg-primary text-white' : 'text-ink-2 hover:bg-panel'}`}>{k === 'semua' ? 'Semua' : k === 'tunai' ? 'Tunai' : 'QRIS'}</button>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari ID, order, meja, menu..." aria-label="Cari transaksi" className="input !min-h-[42px] pl-9 text-xs" />
          </div>
          <label className="sr-only" htmlFor="riwayat-channel">Filter saluran</label>
          <select id="riwayat-channel" value={channel} onChange={(e) => setChannel(e.target.value as ChannelFilter)} className="input !min-h-[42px] w-auto min-w-[160px] flex-none text-xs font-semibold">
            <option value="semua">Semua Saluran</option>
            <option value="self_order">Self-Order QR</option>
            <option value="kasir">Kasir Onsite</option>
            <option value="bungkus">Bungkus</option>
          </select>
        </div>

        {filterActive && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-process-soft/40 px-3.5 py-2.5">
            <span className="text-[11px] font-bold text-ink-2">Filter aktif:</span>
            {activeFilterLabels.map((l) => <span key={l} className="badge !bg-white !text-primary border border-primary/20">{l}</span>)}
            <span className="text-[11px] text-ink-3">· {filtered.length} hasil</span>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={exportFiltered} className="btn btn-secondary btn-sm !min-h-[36px]"><Download size={14} strokeWidth={1.75} /> Export CSV</button>
              <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm !min-h-[36px]"><RotateCcw size={14} strokeWidth={1.75} /> Reset</button>
            </div>
          </div>
        )}

        <div className="card mt-4 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-panel text-ink-3">{filterActive ? <SearchX size={30} strokeWidth={1.75} /> : <History size={30} strokeWidth={1.75} />}</div>
              <h2 className="mt-3 text-lg font-extrabold text-ink">{filterActive ? 'Tidak ada transaksi yang cocok' : 'Belum ada transaksi hari ini'}</h2>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-2">{filterActive ? 'Coba ubah kata kunci, metode pembayaran, atau saluran transaksi.' : 'Transaksi dari Kasir dan Self-Order yang sudah lunas akan tercatat di sini.'}</p>
              {filterActive && <button type="button" onClick={resetFilters} className="btn btn-primary btn-sm mt-4"><FilterX size={15} strokeWidth={1.75} /> Reset Filter</button>}
            </div>
          ) : (
            <>
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line-soft bg-panel/60 text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">
                      <th className="px-4 py-3">Jam</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Asal / Meja</th>
                      <th className="px-4 py-3">Metode</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t) => (
                      <tr key={t.id} className="border-b border-line-soft/70 last:border-0 hover:bg-panel/40">
                        <td className="px-4 py-3 font-display text-xs font-semibold text-ink-2">{timeHM(t.paidAt || t.createdAt)}</td>
                        <td className="px-4 py-3">
                          <p className="font-display text-xs font-bold text-ink">{t.id}</p>
                          <p className="mt-0.5 font-display text-[10px] text-ink-3">{t.orderNo}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-bold text-ink">{tableLabel(t)}</p>
                          <p className="mt-0.5 text-[10px] text-ink-3">{channelLabel(t.channel)} · {t.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`badge ${t.method === 'qris' ? 'bg-success-soft text-success-dark' : 'bg-process-soft text-process'}`}>{t.method === 'qris' ? <QrCode size={11} strokeWidth={2} /> : <Banknote size={11} strokeWidth={2} />} {methodLabel(t.method)}</span>
                        </td>
                        <td className="px-4 py-3"><span className="badge bg-success-soft text-success-dark"><CheckCircle2 size={11} strokeWidth={2} /> LUNAS</span></td>
                        <td className="px-4 py-3 text-right font-display text-sm font-bold text-ink">{rupiah(t.total)}</td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => setSelected(t)} className="btn btn-secondary btn-sm !min-h-[36px]"><ReceiptText size={14} strokeWidth={1.75} /> Lihat Struk</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-3 text-[11px] text-ink-3">
                <p>Menampilkan <span className="font-bold text-ink-2">{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)}</span> dari <span className="font-bold text-ink-2">{filtered.length}</span> transaksi</p>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} aria-label="Halaman sebelumnya" className="icon-btn border border-line-soft disabled:opacity-35"><ChevronLeft size={16} strokeWidth={1.75} /></button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" onClick={() => setPage(n)} aria-current={safePage === n ? 'page' : undefined} className={`h-9 min-w-9 rounded-lg px-2 font-display text-xs font-bold ${safePage === n ? 'bg-primary text-white' : 'text-ink-2 hover:bg-panel'}`}>{n}</button>
                  ))}
                  <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} aria-label="Halaman berikutnya" className="icon-btn border border-line-soft disabled:opacity-35"><ChevronRight size={16} strokeWidth={1.75} /></button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* KSR-23 Drawer rincian */}
      {selected && (
        <div className="fixed inset-0 z-[85] flex justify-end bg-black/45 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null) }}>
          <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Rincian transaksi ${selected.id}`} className="animate-slideUp flex h-full w-full max-w-md flex-col bg-white shadow-modal outline-none">
            <div className="flex items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-primary">Rincian Transaksi</p>
                <h2 className="mt-1 font-display text-xl font-bold leading-none text-ink">{selected.id} <span className="text-sm font-semibold text-ink-3">· #{selected.orderNo}</span></h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Tutup rincian" className="icon-btn -mr-2 -mt-1"><X size={18} strokeWidth={1.75} /></button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge bg-success-soft text-success-dark"><CheckCircle2 size={11} strokeWidth={2} /> LUNAS</span>
                <span className={`badge ${selected.method === 'qris' ? 'bg-success-soft text-success-dark' : 'bg-process-soft text-process'}`}>{methodLabel(selected.method)}</span>
                <span className="badge bg-panel-2 text-ink-2">{channelLabel(selected.channel)}</span>
                <span className="badge bg-panel-2 text-ink-2">{selected.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In'}</span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-panel px-3 py-2.5"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Meja / Asal</dt><dd className="mt-1 font-bold text-ink">{tableLabel(selected)}</dd></div>
                <div className="rounded-xl bg-panel px-3 py-2.5"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Kasir</dt><dd className="mt-1 font-bold text-ink">{selected.cashierName || selected.verifiedBy || '—'}</dd></div>
                <div className="rounded-xl bg-panel px-3 py-2.5"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Kanal</dt><dd className="mt-1 font-bold text-ink">{channelLabel(selected.channel)}</dd></div>
                <div className="rounded-xl bg-panel px-3 py-2.5"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Waktu Bayar</dt><dd className="mt-1 font-semibold text-ink">{timeHM(selected.paidAt || selected.createdAt)} WIB · {selected.dateKey === today ? 'Hari ini' : dateLong(selected.dateKey)}</dd></div>
                <div className="col-span-2 rounded-xl bg-panel px-3 py-2.5"><dt className="text-[10px] font-bold uppercase tracking-wide text-ink-3">ID Transaksi Bank</dt><dd className="mt-1 break-all font-display text-xs font-bold text-ink">{selected.bankId || (selected.method === 'tunai' ? 'Tidak berlaku — pembayaran tunai' : '—')}</dd></div>
              </dl>

              <div className="mt-4">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Item Pesanan</h3>
                <ul className="mt-2 divide-y divide-line-soft rounded-xl border border-line-soft">
                  {selected.items.map((it) => (
                    <li key={it.uid} className="px-3.5 py-3">
                      <div className="flex justify-between gap-2 text-sm"><p className="min-w-0 font-bold text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</p><p className="shrink-0 font-display text-sm font-bold text-ink">{rupiah(itemSubtotal(it))}</p></div>
                      <p className="mt-0.5 text-[10px] text-ink-3">{it.qty} × {rupiah(itemUnit(it))} · {it.sku}</p>
                      {itemModLines(it).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">{itemModLines(it).map((line, i) => <span key={i} className="badge bg-panel-2 text-ink-2">{line}</span>)}</div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 rounded-xl bg-panel px-4 py-3 text-sm">
                <div className="flex justify-between py-0.5 text-ink-2"><span>Subtotal</span><span className="font-display">{rupiah(selected.subtotal)}</span></div>
                <div className="flex justify-between py-0.5 text-ink-2"><span>PB1 10%</span><span className="font-display">{rupiah(selected.pb1)}</span></div>
                <div className="mt-1 flex items-baseline justify-between border-t border-dashed border-line pt-2"><span className="font-display text-xs font-bold tracking-wide text-ink">TOTAL</span><span className="font-display text-xl font-bold text-primary">{rupiah(selected.total)}</span></div>
                {selected.method === 'tunai' && selected.received != null && (
                  <div className="mt-2 space-y-0.5 border-t border-line-soft pt-2 text-xs text-ink-2">
                    <div className="flex justify-between"><span>Uang diterima</span><span className="font-display">{rupiah(selected.received)}</span></div>
                    <div className="flex justify-between"><span>Kembalian</span><span className="font-display">{rupiah(selected.change || 0)}</span></div>
                  </div>
                )}
                {selected.note && <p className="mt-2 border-t border-line-soft pt-2 text-[11px] italic text-ink-2">Catatan: {selected.note}</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 border-t border-line-soft px-5 py-4">
              <button type="button" onClick={() => setSelected(null)} className="btn btn-secondary">Tutup</button>
              <button type="button" onClick={() => { setPrintTx(selected) }} className="btn btn-primary"><Printer size={16} strokeWidth={1.75} /> Cetak Ulang Struk</button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal open={!!printTx} tx={printTx} reprint onClose={() => setPrintTx(null)} />
    </KasirShell>
  )
}
