import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, ChevronLeft, ChevronRight, Clock3, Download, FileSpreadsheet, FileText, Info, Printer, QrCode, RefreshCw, Search, TrendingUp, Wallet, X,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { OwnerShell } from '../components/Shell'
import { Modal } from '../components/Modal'
import { OUTLET } from '../components/Receipt'
import { useStore } from '../lib/store'
import { useSession } from '../lib/auth'
import {
  addDaysKey, channelLabel, clockWIB, dateKeyOf, dateLong, dateShort, itemSubtotal, itemsHpp, keyToDate, methodLabel, rupiah, shiftLabel, shiftOfTime, tableLabel, timeHM, todayKey,
} from '../lib/format'
import { downloadCSV, downloadFile } from '../lib/files'
import { printHtml } from '../lib/print'
import { toast } from '../lib/toast'
import type { Transaction } from '../lib/types'

type Preset = 'today' | 'yesterday' | '7d' | 'month' | 'custom'
type ShiftFilter = 'semua' | '1' | '2'
type ChannelFilter = 'semua' | 'self_order' | 'kasir' | 'bungkus'
type MethodFilter = 'semua' | 'tunai' | 'qris'

const PRESETS: Array<{ key: Preset; label: string }> = [
  { key: 'today', label: 'Hari Ini' },
  { key: 'yesterday', label: 'Kemarin' },
  { key: '7d', label: '7 Hari' },
  { key: 'month', label: 'Bulan Ini' },
  { key: 'custom', label: 'Kustom' },
]
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const DAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c))
const dayDiff = (start: string, end: string) => Math.round((keyToDate(end).getTime() - keyToDate(start).getTime()) / 86400000) + 1

function presetRange(preset: Preset, today: string, custom: { start: string; end: string }): { start: string; end: string } {
  if (preset === 'today') return { start: today, end: today }
  if (preset === 'yesterday') { const y = addDaysKey(today, -1); return { start: y, end: y } }
  if (preset === '7d') return { start: addDaysKey(today, -6), end: today }
  if (preset === 'month') return { start: `${today.slice(0, 8)}01`, end: today }
  return custom
}

function txDate(tx: Transaction) { return tx.dateKey || dateKeyOf(tx.paidAt || tx.createdAt) }
function txShift(tx: Transaction): 1 | 2 { return shiftOfTime(tx.paidAt || tx.createdAt) }

function inRange(tx: Transaction, start: string, end: string, shift: ShiftFilter, channel: ChannelFilter) {
  const d = txDate(tx)
  if (d < start || d > end) return false
  if (shift !== 'semua' && txShift(tx) !== Number(shift)) return false
  if (channel !== 'semua' && tx.channel !== channel) return false
  return true
}

function deltaPct(cur: number, prev: number) {
  if (prev <= 0) return null
  return Math.round(((cur - prev) / prev) * 1000) / 10
}

function monthCells(year: number, month: number): Array<string | null> {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // Monday first
  const days = new Date(year, month + 1, 0).getDate()
  const cells: Array<string | null> = []
  for (let i = 0; i < offset; i += 1) cells.push(null)
  for (let d = 1; d <= days; d += 1) cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

function reportRows(txs: Transaction[], opt: { hpp: boolean; pb1: boolean; kasir: boolean }, method: MethodFilter = 'semua') {
  const rows: Array<Array<unknown>> = []
  const head = ['Tanggal', 'Jam', 'ID Transaksi', 'No Order', 'Meja / Kanal', 'Tipe', 'Metode', 'Kasir']
  if (opt.kasir) head.push('Shift')
  head.push('Subtotal')
  if (opt.pb1) head.push('PB1 10%')
  head.push('Total')
  if (opt.hpp) head.push('HPP', 'Laba Kotor', 'Margin %')
  rows.push(head)
  txs.filter((t) => method === 'semua' || t.method === method).forEach((t) => {
    const r: Array<unknown> = [dateShort(txDate(t)), timeHM(t.paidAt || t.createdAt), t.id, t.orderNo, tableLabel(t), t.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In', methodLabel(t.method), t.cashierName || t.verifiedBy || '-']
    if (opt.kasir) r.push(`Shift ${txShift(t)}`)
    r.push(t.subtotal)
    if (opt.pb1) r.push(t.pb1)
    r.push(t.total)
    if (opt.hpp) {
      const hpp = itemsHpp(t.items)
      const laba = t.subtotal - hpp
      r.push(hpp, laba, t.subtotal > 0 ? Math.round((laba / t.subtotal) * 100) : 0)
    }
    rows.push(r)
  })
  return rows
}

function reportHtml(txs: Transaction[], meta: { start: string; end: string; shift: string; channel: string; opt: { hpp: boolean; pb1: boolean; kasir: boolean } }) {
  const { opt } = meta
  const total = txs.reduce((a, t) => a + t.total, 0)
  const tunai = txs.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0)
  const qris = total - tunai
  const subtotal = txs.reduce((a, t) => a + t.subtotal, 0)
  const pb1 = txs.reduce((a, t) => a + t.pb1, 0)
  const hpp = txs.reduce((a, t) => a + itemsHpp(t.items), 0)
  const shiftRows = ([1, 2] as const).map((s) => {
    const list = txs.filter((t) => txShift(t) === s)
    return `<tr><td>${shiftLabel(s)}</td><td class="r">${list.length}</td><td class="r">${rupiah(list.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0))}</td><td class="r">${rupiah(list.filter((t) => t.method === 'qris').reduce((a, t) => a + t.total, 0))}</td><td class="r"><b>${rupiah(list.reduce((a, t) => a + t.total, 0))}</b></td></tr>`
  }).join('')
  const txRows = txs.map((t, i) => {
    const cells = [
      String(i + 1), dateShort(txDate(t)), timeHM(t.paidAt || t.createdAt), t.orderNo, tableLabel(t),
      channelLabel(t.channel), methodLabel(t.method),
      ...(opt.kasir ? [t.cashierName || t.verifiedBy || '-', `Shift ${txShift(t)}`] : []),
      rupiah(t.subtotal), ...(opt.pb1 ? [rupiah(t.pb1)] : []), rupiah(t.total),
      ...(opt.hpp ? [rupiah(itemsHpp(t.items)), rupiah(t.subtotal - itemsHpp(t.items)), `${t.subtotal > 0 ? Math.round(((t.subtotal - itemsHpp(t.items)) / t.subtotal) * 100) : 0}%`] : []),
    ]
    return `<tr>${cells.map((c, ci) => `<td${[2, 4, 5, 6].includes(ci) || (opt.kasir && [7, 8].includes(ci)) ? ' class="c"' : ''}${/Rp|%|^\d+$/.test(c) && c.startsWith('Rp') ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`
  }).join('')
  return `
  <style>@page{size:A4 landscape;margin:10mm}@media print{body{padding:0}}</style>
  <div style="border-bottom:3px solid #85101F;padding-bottom:10px;display:flex;justify-content:space-between;gap:16px;align-items:flex-end">
    <div style="display:flex;gap:12px;align-items:center">
      <div style="font-family:Georgia,serif;font-weight:700;color:#85101F;font-size:30px;line-height:.9">Kuah<br/>Kuwi</div>
      <div>
        <div style="font-family:Georgia,serif;font-weight:700;color:#85101F;font-size:12px;letter-spacing:1.6px">${esc(OUTLET.name.toUpperCase())}</div>
        <div style="color:#6E5655;font-size:9px;margin-top:3px;max-width:330px">${esc(OUTLET.address)}</div>
        <div style="color:#6E5655;font-size:9px">${esc(OUTLET.hours)}</div>
      </div>
    </div>
    <div style="text-align:right">
      <div style="font-size:15px;font-weight:800;color:#1B1C1B">LAPORAN PENJUALAN &amp; REKAP KEUANGAN</div>
      <div style="font-size:10px;color:#584140;margin-top:3px">Periode: ${dateLong(meta.start)} – ${dateLong(meta.end)}</div>
      <div style="font-size:9px;color:#6E5655">Filter: ${esc(meta.shift)} · ${esc(meta.channel)} · Dicetak ${clockWIB()}</div>
    </div>
  </div>
  <table style="margin-top:10px"><thead><tr><th>Omzet Bersih</th><th>Tunai</th><th>QRIS</th><th>AOV</th><th>Jumlah Transaksi</th>${opt.pb1 ? '<th>Subtotal</th><th>PB1 10%</th>' : ''}${opt.hpp ? '<th>HPP</th><th>Laba Kotor</th>' : ''}</tr></thead>
  <tbody><tr><td><b>${rupiah(total)}</b></td><td>${rupiah(tunai)}</td><td>${rupiah(qris)}</td><td>${rupiah(txs.length ? total / txs.length : 0)}</td><td>${txs.length}</td>${opt.pb1 ? `<td>${rupiah(subtotal)}</td><td>${rupiah(pb1)}</td>` : ''}${opt.hpp ? `<td>${rupiah(hpp)}</td><td>${rupiah(subtotal - hpp)} (${subtotal > 0 ? Math.round(((subtotal - hpp) / subtotal) * 100) : 0}%)</td>` : ''}</tr></tbody></table>
  <h3 style="margin-top:12px;font-size:11px">Ringkasan Per Shift</h3>
  <table><thead><tr><th>Shift</th><th class="r">Transaksi</th><th class="r">Tunai</th><th class="r">QRIS</th><th class="r">Total</th></tr></thead><tbody>${shiftRows}</tbody></table>
  <h3 style="margin-top:12px;font-size:11px">Rincian Transaksi Lunas (${txs.length})</h3>
  <table><thead><tr><th>#</th><th>Tanggal</th><th>Jam</th><th>No Order</th><th>Meja/Kanal</th><th>Saluran</th><th>Metode</th>${opt.kasir ? '<th>Kasir</th><th>Shift</th>' : ''}<th class="r">Subtotal</th>${opt.pb1 ? '<th class="r">PB1 10%</th>' : ''}<th class="r">Total</th>${opt.hpp ? '<th class="r">HPP</th><th class="r">Laba</th><th class="r">Margin</th>' : ''}</tr></thead><tbody>${txRows}</tbody></table>
  <p style="margin-top:10px;font-size:9px;color:#6E5655">PB1 dihitung 10% dari subtotal (dibulatkan ke rupiah terdekat). Laporan hanya memuat transaksi berstatus LUNAS. Data tersimpan lokal di perangkat ini.</p>`
}

function SkeletonLaporan() {
  return (
    <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6" aria-busy="true" aria-label="Memuat laporan keuangan">
      <div className="skeleton h-7 w-64" /><div className="skeleton mt-2 h-3 w-96" />
      <div className="card mt-4 flex flex-wrap items-center gap-3 p-4">
        <div className="flex gap-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-9 w-24 rounded-full" />)}</div>
        <div className="skeleton ml-auto h-10 w-40 rounded-xl" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="card h-28 p-4"><div className="skeleton h-3 w-24" /><div className="skeleton mt-3 h-8 w-36" /><div className="skeleton mt-2 h-3 w-28" /></div>)}</div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="card p-5"><div className="skeleton h-4 w-56" /><div className="skeleton mt-1.5 h-3 w-72" /><div className="mt-5 flex h-56 items-end gap-3">{[42, 68, 90, 74, 55, 38, 60, 48, 70, 34].map((h, i) => <div key={i} className="skeleton flex-1" style={{ height: `${h}%` }} />)}</div><p className="mt-3 text-center font-display text-[11px] font-semibold text-ink-3">Menghitung rekap penjualan, PB1 10%, dan metode bayar...</p></div>
        <div className="card p-5"><div className="skeleton h-4 w-40" /><div className="mx-auto mt-6 h-44 w-44 rounded-full skeleton" /><div className="mt-6 space-y-2"><div className="skeleton h-3 w-full" /><div className="skeleton h-3 w-3/4" /></div></div>
      </div>
    </div>
  )
}

export default function OwnerLaporan() {
  const store = useStore()
  const session = useSession()
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const today = todayKey()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [preset, setPreset] = useState<Preset>('today')
  const [customRange, setCustomRange] = useState({ start: addDaysKey(today, -6), end: today })
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>('semua')
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('semua')
  const [calOpen, setCalOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [rekapOpen, setRekapOpen] = useState(false)

  useEffect(() => {
    if (slow) { setLoading(true); return }
    if (stateParam === 'gagal') { setLoadError(true); setLoading(false); return }
    const t = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(t)
  }, [slow, stateParam])

  const range = presetRange(preset, today, customRange)
  const forceEmpty = stateParam === 'kosong' || stateParam === 'empty'
  const rangeDays = Math.max(1, dayDiff(range.start, range.end))
  const prevEnd = addDaysKey(range.start, -1)
  const prevStart = addDaysKey(prevEnd, -(rangeDays - 1))

  const periodAll = useMemo(() => {
    if (forceEmpty) return []
    return store.transactions.filter((t) => t.status === 'lunas' && inRange(t, range.start, range.end, 'semua', 'semua'))
  }, [store.transactions, range.start, range.end, forceEmpty])

  const filtered = useMemo(() => {
    return store.transactions
      .filter((t) => t.status === 'lunas' && inRange(t, range.start, range.end, shiftFilter, channelFilter))
      .sort((a, b) => +new Date(b.paidAt || b.createdAt) - +new Date(a.paidAt || a.createdAt))
  }, [store.transactions, range.start, range.end, shiftFilter, channelFilter])

  const prevTxs = useMemo(() => {
    if (forceEmpty) return []
    return store.transactions.filter((t) => t.status === 'lunas' && inRange(t, prevStart, prevEnd, 'semua', 'semua'))
  }, [store.transactions, prevStart, prevEnd, forceEmpty])

  const kpi = useMemo(() => {
    const omzet = filtered.reduce((a, t) => a + t.total, 0)
    const tunai = filtered.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0)
    const qris = filtered.filter((t) => t.method === 'qris').reduce((a, t) => a + t.total, 0)
    const pOmzet = prevTxs.reduce((a, t) => a + t.total, 0)
    const pTunai = prevTxs.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0)
    const pQris = prevTxs.filter((t) => t.method === 'qris').reduce((a, t) => a + t.total, 0)
    const hasPrev = prevTxs.length > 0
    return {
      omzet, tunai, qris, count: filtered.length, aov: filtered.length ? omzet / filtered.length : 0,
      prev: hasPrev ? { omzet: pOmzet, tunai: pTunai, qris: pQris, aov: prevTxs.length ? pOmzet / prevTxs.length : 0, count: prevTxs.length } : null,
    }
  }, [filtered, prevTxs])

  const hourly = useMemo(() => {
    const base = Array.from({ length: 11 }, (_, i) => 11 + i) // 11.00 .. 21.00
    const sumByHour = new Map<number, number>()
    filtered.forEach((t) => {
      const h = new Date(t.paidAt || t.createdAt).getHours()
      sumByHour.set(h, (sumByHour.get(h) || 0) + t.total)
    })
    const extra = Array.from(sumByHour.keys()).filter((h) => h < 11 || h > 21)
    return [...extra.sort((a, b) => a - b), ...base].map((h) => ({
      hour: h, label: `${String(h).padStart(2, '0')}.00`, omzet: sumByHour.get(h) || 0, prime: h >= 11 && h <= 15,
    }))
  }, [filtered])

  const busiest = useMemo(() => {
    const hit = [...hourly].filter((h) => h.omzet > 0).sort((a, b) => b.omzet - a.omzet)[0]
    return hit || null
  }, [hourly])

  const activeTable = useMemo(() => {
    const map = new Map<number, { count: number; omzet: number }>()
    filtered.forEach((t) => {
      if (!t.tableId) return
      const cur = map.get(t.tableId) || { count: 0, omzet: 0 }
      map.set(t.tableId, { count: cur.count + 1, omzet: cur.omzet + t.total })
    })
    const hit = Array.from(map.entries()).sort((a, b) => b[1].count - a[1].count || b[1].omzet - a[1].omzet)[0]
    return hit ? { tableId: hit[0], ...hit[1] } : null
  }, [filtered])

  const payMix = useMemo(() => ([
    { name: 'Tunai', value: kpi.tunai, color: '#FE932C' },
    { name: 'QRIS', value: kpi.qris, color: '#85101F' },
  ]), [kpi.tunai, kpi.qris])

  const channelMix = useMemo(() => (['self_order', 'kasir', 'bungkus'] as const).map((ch) => {
    const list = filtered.filter((t) => t.channel === ch)
    return { name: channelLabel(ch), value: list.reduce((a, t) => a + t.total, 0), count: list.length }
  }), [filtered])

  const topDishes = useMemo(() => {
    const map = new Map<string, { name: string; sku: string; qty: number; omzet: number }>()
    filtered.forEach((t) => t.items.forEach((it) => {
      const cur = map.get(it.menuId) || { name: it.name, sku: it.sku, qty: 0, omzet: 0 }
      cur.qty += it.qty
      cur.omzet += itemSubtotal(it)
      map.set(it.menuId, cur)
    }))
    const list = Array.from(map.values()).sort((a, b) => b.qty - a.qty || b.omzet - a.omzet)
    const max = list[0]?.qty || 1
    return list.slice(0, 5).map((d) => ({ ...d, pct: Math.round((d.qty / max) * 100) }))
  }, [filtered])

  const filtersActive = shiftFilter !== 'semua' || channelFilter !== 'semua'
  const resetFilters = () => { setShiftFilter('semua'); setChannelFilter('semua') }
  const choosePreset = (p: Preset) => {
    if (p === 'custom') { setCalOpen(true); return }
    setPreset(p)
  }
  const retryLoad = () => { setLoadError(false); setLoading(true); window.setTimeout(() => setLoading(false), 500) }

  if (loading || slow) return <OwnerShell active="laporan"><SkeletonLaporan /></OwnerShell>

  const hasPeriodData = periodAll.length > 0
  const noResults = hasPeriodData && filtered.length === 0
  const kpiCards = [
    { label: 'Omzet Bersih', value: rupiah(kpi.omzet), sub: 'Total transaksi lunas (termasuk PB1)', delta: kpi.prev ? deltaPct(kpi.omzet, kpi.prev.omzet) : null, icon: TrendingUp, accent: 'bg-primary text-white' },
    { label: 'Tunai', value: rupiah(kpi.tunai), sub: `${filtered.filter((t) => t.method === 'tunai').length} transaksi tunai`, delta: kpi.prev ? deltaPct(kpi.tunai, kpi.prev.tunai) : null, icon: Wallet, accent: 'bg-process-soft text-process' },
    { label: 'QRIS', value: rupiah(kpi.qris), sub: `${filtered.filter((t) => t.method === 'qris').length} transaksi QRIS`, delta: kpi.prev ? deltaPct(kpi.qris, kpi.prev.qris) : null, icon: QrCode, accent: 'bg-success-soft text-success' },
    { label: 'AOV', value: rupiah(kpi.aov), sub: `Rata-rata per transaksi · ${kpi.count} transaksi`, delta: kpi.prev ? deltaPct(kpi.aov, kpi.prev.aov) : null, icon: BarChart3, accent: 'bg-panel-2 text-ink-2' },
  ]

  return (
    <OwnerShell active="laporan">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Laporan &amp; Rekap Keuangan</h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-3 sm:text-[13px]">Pantau omzet, metode pembayaran, jam sibuk, dan hidangan terlaris Kedai Kuah Kuwi.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setRekapOpen(true)} disabled={!hasPeriodData} className="btn btn-secondary btn-sm"><FileText size={15} strokeWidth={1.75} /> Detail Rekap</button>
            <button type="button" onClick={() => setExportOpen(true)} disabled={!hasPeriodData} className="btn btn-primary btn-sm"><Download size={15} strokeWidth={1.75} /> Periode &amp; Unduh Laporan</button>
          </div>
        </div>

        {/* Filter periode OWN-11 */}
        <div className="card mt-4 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Preset periode">
              {PRESETS.map((p) => (
                <button key={p.key} type="button" role="tab" aria-selected={preset === p.key} onClick={() => choosePreset(p.key)}
                  className={`pill-tab shrink-0 border ${preset === p.key ? 'border-primary bg-primary text-white' : 'border-line-soft bg-panel/60 text-ink-2 hover:bg-panel'}`}>
                  {p.key === 'custom' && <CalendarDays size={13} strokeWidth={1.75} />} {p.label}
                </button>
              ))}
            </div>
            <span className="hidden h-8 w-px bg-line-soft lg:block" />
            <select value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value as ShiftFilter)} aria-label="Filter shift" className="input !min-h-[40px] w-auto min-w-[150px] flex-none !py-1.5 text-xs font-bold">
              <option value="semua">Semua Shift</option><option value="1">Shift 1 · 11.00–15.00</option><option value="2">Shift 2 · 15.00–20.00</option>
            </select>
            <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)} aria-label="Filter saluran" className="input !min-h-[40px] w-auto min-w-[150px] flex-none !py-1.5 text-xs font-bold">
              <option value="semua">Semua Saluran</option><option value="self_order">Self-Order QR</option><option value="kasir">Kasir Onsite</option><option value="bungkus">Bungkus</option>
            </select>
            {filtersActive && <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm !min-h-[40px]"><X size={14} strokeWidth={1.75} /> Reset Filter</button>}
            <div className="ml-auto flex items-center gap-2 text-[11px] text-ink-3">
              <CalendarDays size={14} strokeWidth={1.75} className="text-primary" />
              <span className="font-semibold text-ink-2">{dateShort(range.start)} – {dateShort(range.end)}</span>
              <span className="hidden sm:inline">· {rangeDays} hari</span>
            </div>
          </div>
        </div>

        {loadError ? (
          <div className="card mt-4 p-8 text-center sm:p-12" role="alert">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger"><AlertCircle size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Gagal Memuat Laporan</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Data transaksi lokal tidak dapat dibaca. Periksa penyimpanan perangkat lalu coba muat ulang laporan.</p>
            <button type="button" onClick={retryLoad} className="btn btn-primary btn-sm mt-4"><RefreshCw size={15} strokeWidth={1.75} /> Muat Ulang Laporan</button>
          </div>
        ) : !hasPeriodData ? (
          /* OWN-14 empty */
          <div className="card mt-4 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-panel text-ink-3"><BarChart3 size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada transaksi lunas pada periode ini</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Tidak ada data penjualan untuk {dateShort(range.start)} – {dateShort(range.end)}. Pilih periode lain atau kembali ke Hari Ini.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => { setPreset('today'); resetFilters() }} className="btn btn-primary btn-sm"><RefreshCw size={14} strokeWidth={1.75} /> Kembali ke Hari Ini</button>
              <button type="button" onClick={() => setPreset('7d')} className="btn btn-secondary btn-sm">Lihat 7 Hari Terakhir</button>
            </div>
          </div>
        ) : noResults ? (
          /* OWN-17 filter zero */
          <div className="card mt-4 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-process-soft text-process"><Search size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Tidak ada transaksi yang cocok dengan filter</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Periode ini memiliki {periodAll.length} transaksi lunas, tetapi tidak ada yang sesuai kombinasi Shift {shiftFilter === 'semua' ? 'semua' : shiftFilter} dan saluran {channelFilter === 'semua' ? 'semua' : channelLabel(channelFilter)}.</p>
            <button type="button" onClick={resetFilters} className="btn btn-primary btn-sm mt-4"><RefreshCw size={14} strokeWidth={1.75} /> Reset Filter</button>
          </div>
        ) : (
          <>
            {/* 4 KPI */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {kpiCards.map((c) => {
                const Icon = c.icon
                return (
                  <div key={c.label} className="card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">{c.label}</p>
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${c.accent}`}><Icon size={18} strokeWidth={1.75} /></span>
                    </div>
                    <p className="mt-2 font-display text-[26px] font-bold leading-none text-ink">{c.value}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {c.delta !== null ? (
                        <span className={`badge ${c.delta >= 0 ? 'bg-success-soft text-success-dark' : 'bg-danger-soft text-danger-dark'}`}>
                          {c.delta >= 0 ? <ArrowUpRight size={11} strokeWidth={2.2} /> : <ArrowDownRight size={11} strokeWidth={2.2} />}{Math.abs(c.delta).toLocaleString('id-ID')}%
                        </span>
                      ) : null}
                      {c.delta !== null && <span className="text-[10px] text-ink-3">vs periode sebelumnya</span>}
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-3">{c.sub}</p>
                  </div>
                )
              })}
            </div>

            {/* Charts */}
            <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
              <section className="card min-w-0 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-extrabold text-ink">Tren Omzet per Jam</h2>
                    <p className="mt-0.5 text-[11px] text-ink-3">Sorotan maroon = jam puncak makan siang <span className="font-bold text-primary">11.00–15.00 WIB</span>.</p>
                  </div>
                  <span className="chip !border-primary/20 !bg-process-soft/60 !text-primary"><Clock3 size={13} strokeWidth={1.75} /> Jam Puncak 11.00–15.00</span>
                </div>
                <div className="mt-4 h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourly} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0EDEC" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6E5655' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                      <YAxis tickFormatter={(v) => (Number(v) >= 1000000 ? `${Number(v) / 1000000}jt` : `${Math.round(Number(v) / 1000)}k`)} tick={{ fontSize: 11, fill: '#6E5655' }} axisLine={false} tickLine={false} width={46} />
                      <Tooltip formatter={(v) => [rupiah(Number(v)), 'Omzet']} labelFormatter={(l) => `Jam ${l} WIB`} contentStyle={{ borderRadius: 12, border: '1px solid #F0EDEC', fontSize: 12 }} cursor={{ fill: 'rgba(133,16,31,0.06)' }} />
                      <Bar dataKey="omzet" radius={[6, 6, 0, 0]} maxBarSize={34}>
                        {hourly.map((h) => <Cell key={h.label} fill={h.prime ? '#85101F' : '#DFBFBE'} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 grid gap-2 border-t border-line-soft pt-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2.5 rounded-xl bg-panel/60 px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><Clock3 size={17} strokeWidth={1.75} /></span>
                    <div className="min-w-0">
                      <p className="font-display text-[10px] font-bold uppercase tracking-[0.06em] text-ink-3">Jam Tersibuk</p>
                      <p className="truncate text-[13px] font-extrabold text-ink">{busiest ? `${busiest.label} WIB` : '—'} <span className="font-display text-[11px] font-semibold text-ink-2">{busiest ? rupiah(busiest.omzet) : 'belum ada omzet'}</span></p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl bg-panel/60 px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-process-soft text-process"><BarChart3 size={17} strokeWidth={1.75} /></span>
                    <div className="min-w-0">
                      <p className="font-display text-[10px] font-bold uppercase tracking-[0.06em] text-ink-3">Meja Teraktif</p>
                      <p className="truncate text-[13px] font-extrabold text-ink">{activeTable ? `Meja ${String(activeTable.tableId).padStart(2, '0')}` : '—'} <span className="font-display text-[11px] font-semibold text-ink-2">{activeTable ? `${activeTable.count} transaksi · ${rupiah(activeTable.omzet)}` : 'tidak ada transaksi meja'}</span></p>
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid min-w-0 gap-4">
                <section className="card min-w-0 p-4 sm:p-5">
                  <h2 className="text-[15px] font-extrabold text-ink">Komposisi Metode Bayar</h2>
                  <p className="mt-0.5 text-[11px] text-ink-3">Perbandingan nilai transaksi Tunai vs QRIS.</p>
                  {kpi.omzet > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div className="relative mx-auto h-[168px] w-[168px] shrink-0 sm:mx-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={payMix} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={2} stroke="none">
                              {payMix.map((p) => <Cell key={p.name} fill={p.color} />)}
                            </Pie>
                            <Tooltip formatter={(v) => rupiah(Number(v))} contentStyle={{ borderRadius: 12, border: '1px solid #F0EDEC', fontSize: 12 }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Total</span>
                          <span className="font-display text-sm font-bold text-ink">{rupiah(kpi.omzet)}</span>
                        </div>
                      </div>
                      <div className="min-w-[150px] flex-1 space-y-2.5">
                        {payMix.map((p) => {
                          const share = kpi.omzet > 0 ? Math.round((p.value / kpi.omzet) * 100) : 0
                          return (
                            <div key={p.name}>
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="flex items-center gap-1.5 font-bold text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} /> {p.name}</span>
                                <span className="font-display font-bold text-ink">{share}%</span>
                              </div>
                              <p className="mt-0.5 font-display text-[11px] text-ink-3">{rupiah(p.value)}</p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-panel px-3 py-4 text-center text-xs text-ink-3">Belum ada data metode pembayaran.</p>
                  )}
                </section>

                <section className="card min-w-0 p-4 sm:p-5">
                  <h2 className="text-[15px] font-extrabold text-ink">Saluran Pesanan</h2>
                  <p className="mt-0.5 text-[11px] text-ink-3">Kontribusi omzet per saluran pemesanan.</p>
                  <div className="mt-4 space-y-3">
                    {channelMix.map((c) => {
                      const share = kpi.omzet > 0 ? Math.round((c.value / kpi.omzet) * 100) : 0
                      return (
                        <div key={c.name}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-ink-2">{c.name} <span className="font-normal text-ink-3">· {c.count} trx</span></span>
                            <span className="font-display font-bold text-ink">{rupiah(c.value)}</span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-panel-3">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                          </div>
                          <p className="mt-1 text-right font-display text-[10px] text-ink-3">{share}% dari omzet</p>
                        </div>
                      )
                    })}
                  </div>
                </section>
              </div>
            </div>

            {/* Top 5 */}
            <section className="card mt-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3.5 sm:px-5">
                <div>
                  <h2 className="text-[15px] font-extrabold text-ink">5 Hidangan Terlaris</h2>
                  <p className="mt-0.5 text-[11px] text-ink-3">Berdasarkan jumlah porsi terjual pada periode &amp; filter aktif.</p>
                </div>
                <span className="badge bg-process-soft text-process">Top 5</span>
              </div>
              {topDishes.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-ink-3">Belum ada item terjual.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-line-soft bg-panel/50 font-display text-[10px] uppercase tracking-[0.06em] text-ink-3">
                        <th className="w-12 px-4 py-2.5 font-bold">#</th><th className="px-3 py-2.5 font-bold">Nama Menu</th><th className="px-3 py-2.5 font-bold">Terjual</th><th className="px-3 py-2.5 text-right font-bold">Omzet</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topDishes.map((d, i) => (
                        <tr key={d.sku} className="border-b border-line-soft last:border-0">
                          <td className="px-4 py-3"><span className={`flex h-7 w-7 items-center justify-center rounded-lg font-display text-xs font-bold ${i === 0 ? 'bg-primary text-white' : 'bg-panel-2 text-ink-2'}`}>{i + 1}</span></td>
                          <td className="px-3 py-3">
                            <p className="text-[13px] font-extrabold text-ink">{d.name}</p>
                            <p className="mt-0.5 font-display text-[10px] text-ink-3">{d.sku}</p>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className="w-16 shrink-0 font-display text-xs font-bold text-ink">{d.qty} porsi</span>
                              <div className="h-2 w-28 overflow-hidden rounded-full bg-panel-3"><div className="h-full rounded-full bg-primary" style={{ width: `${d.pct}%` }} /></div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-display text-[13px] font-bold text-ink">{rupiah(d.omzet)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> PB1 dihitung 10% dari subtotal dan dibulatkan ke rupiah terdekat. Laporan hanya menghitung transaksi berstatus LUNAS.</p>
          </>
        )}
      </div>

      {/* Kustom periode calendar OWN-11a/11b */}
      <CalendarModal open={calOpen} today={today} initial={customRange} onClose={() => setCalOpen(false)} onApply={(r) => { setCustomRange(r); setPreset('custom'); setCalOpen(false) }} />

      {/* OWN-12 detail rekap */}
      <RekapModal open={rekapOpen} onClose={() => setRekapOpen(false)} txs={filtered} range={range} />

      {/* OWN-13 export */}
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} txs={filtered} meta={{ start: range.start, end: range.end, shift: shiftFilter === 'semua' ? 'Semua Shift' : shiftLabel(Number(shiftFilter) as 1 | 2), channel: channelFilter === 'semua' ? 'Semua Saluran' : channelLabel(channelFilter), highPeriod: true }} />

    </OwnerShell>
  )
}

/* ====================== Calendar (two months, max 90 days) ====================== */
function CalendarModal({ open, today, initial, onClose, onApply }: { open: boolean; today: string; initial: { start: string; end: string }; onClose: () => void; onApply: (r: { start: string; end: string }) => void }) {
  const [start, setStart] = useState<string | null>(initial.start)
  const [end, setEnd] = useState<string | null>(initial.end)
  const initDate = keyToDate(initial.start)
  const [cursor, setCursor] = useState({ y: initDate.getFullYear(), m: initDate.getMonth() })

  useEffect(() => {
    if (!open) return
    setStart(initial.start); setEnd(initial.end)
    const d = keyToDate(initial.start)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const next = cursor.m === 11 ? { y: cursor.y + 1, m: 0 } : { y: cursor.y, m: cursor.m + 1 }
  const days = start && end ? dayDiff(start, end) : 0
  const invalid = !!start && !!end && days > 90

  const clickDay = (key: string) => {
    if (key > today) return
    if (!start || (start && end)) { setStart(key); setEnd(null); return }
    if (key < start) { setStart(key); return }
    setEnd(key)
  }

  const renderMonth = (y: number, m: number) => (
    <div className="min-w-0 flex-1">
      <p className="text-center text-[13px] font-extrabold text-ink">{MONTHS[m]} {y}</p>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center font-display text-[10px] font-bold uppercase tracking-wide text-ink-3">
        {DAY_SHORT.map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="mt-0.5 grid grid-cols-7 gap-1">
        {monthCells(y, m).map((key, i) => {
          if (!key) return <span key={`e-${i}`} />
          const disabled = key > today
          const isStart = key === start
          const isEnd = key === end
          const within = !!start && !!end && key > start && key < end
          const isToday = key === today
          return (
            <button key={key} type="button" disabled={disabled} onClick={() => clickDay(key)} aria-pressed={isStart || isEnd}
              className={`flex h-9 items-center justify-center rounded-lg font-display text-xs font-semibold transition-colors ${isStart || isEnd ? 'bg-primary text-white' : within ? (invalid ? 'bg-danger-soft text-danger-dark' : 'bg-process-soft text-primary-dark') : disabled ? 'cursor-not-allowed text-ink-3/35' : isToday ? 'border border-primary text-primary hover:bg-process-soft' : 'text-ink-2 hover:bg-panel'}`}>
              {Number(key.slice(8))}
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <Modal open={open} onClose={onClose} title="Pilih Periode Kustom" subtitle="Pilih tanggal mulai lalu tanggal selesai. Maksimal 90 hari." size="xl"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-ink-3">{start && end ? <>Dipilih <span className="font-bold text-ink-2">{dateShort(start)} – {dateShort(end)}</span> · {days} hari</> : 'Pilih rentang tanggal pada kalender.'}</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={onClose} className="btn btn-secondary">Batal</button>
            <button type="button" disabled={!start || !end || invalid} onClick={() => start && end && onApply({ start, end })} className="btn btn-primary">Terapkan Periode</button>
          </div>
        </div>
      }
    >
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setCursor(cursor.m === 0 ? { y: cursor.y - 1, m: 11 } : { y: cursor.y, m: cursor.m - 1 })} aria-label="Dua bulan sebelumnya" className="icon-btn border border-line-soft"><ChevronLeft size={17} strokeWidth={1.75} /></button>
        <p className="font-display text-[11px] font-semibold text-ink-3">Maksimal 90 hari · tanggal setelah hari ini dinonaktifkan</p>
        <button type="button" onClick={() => setCursor(next)} aria-label="Dua bulan berikutnya" className="icon-btn border border-line-soft"><ChevronRight size={17} strokeWidth={1.75} /></button>
      </div>
      <div className="mt-3 grid gap-5 rounded-xl border border-line-soft bg-panel/30 p-3 sm:grid-cols-2 sm:p-4">
        {renderMonth(cursor.y, cursor.m)}
        {renderMonth(next.y, next.m)}
      </div>
      {invalid && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger-dark">
          <AlertCircle size={15} strokeWidth={1.75} className="mt-px shrink-0" /> Rentang {days} hari melebihi batas maksimal 90 hari. Pilih tanggal selesai yang lebih dekat.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-ink-3">Pilih cepat:</span>
        {[['7 Hari', 6], ['30 Hari', 29], ['90 Hari', 89]].map(([label, back]) => (
          <button key={label as string} type="button" onClick={() => { setStart(addDaysKey(today, -(back as number))); setEnd(today); setCursor({ y: keyToDate(today).getFullYear(), m: keyToDate(today).getMonth() }) }} className="chip hover:border-primary hover:text-primary">{label}</button>
        ))}
      </div>
    </Modal>
  )
}

/* ====================== OWN-12 Rekap ====================== */
function RekapModal({ open, onClose, txs, range }: { open: boolean; onClose: () => void; txs: Transaction[]; range: { start: string; end: string } }) {
  const [method, setMethod] = useState<MethodFilter>('semua')
  const [kasFisik, setKasFisik] = useState('')
  const cashTotal = txs.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0)

  useEffect(() => { if (open) { setKasFisik(String(cashTotal)); setMethod('semua') } }, [open, cashTotal])

  const rows = txs.filter((t) => method === 'semua' || t.method === method)
  const kasNum = kasFisik.trim() === '' ? cashTotal : Number(kasFisik)
  const selisih = (Number.isFinite(kasNum) ? kasNum : 0) - cashTotal
  const shifts = ([1, 2] as const).map((s) => {
    const list = txs.filter((t) => txShift(t) === s)
    return {
      shift: s, count: list.length,
      tunai: list.filter((t) => t.method === 'tunai').reduce((a, t) => a + t.total, 0),
      qris: list.filter((t) => t.method === 'qris').reduce((a, t) => a + t.total, 0),
      total: list.reduce((a, t) => a + t.total, 0),
    }
  })
  const exportRekap = () => {
    downloadCSV(`Rekap-Shift-${range.start}-${range.end}.csv`, reportRows(txs, { hpp: false, pb1: true, kasir: true }, method))
    toast(`${rows.length} transaksi rekap diekspor ke CSV.`, 'success', 2600)
  }

  return (
    <Modal open={open} onClose={onClose} title="Detail Rekap Keuangan" subtitle={`Periode ${dateShort(range.start)} – ${dateShort(range.end)} · ${txs.length} transaksi lunas`} size="2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">Tutup</button>
          <button type="button" onClick={exportRekap} disabled={rows.length === 0} className="btn btn-primary btn-sm"><Download size={15} strokeWidth={1.75} /> Ekspor CSV Rekap</button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {shifts.map((s) => (
          <div key={s.shift} className="rounded-xl border border-line-soft bg-panel/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-extrabold text-ink">Shift {s.shift}</p>
              <span className="badge bg-white text-ink-2">{shiftLabel(s.shift)}</span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
              <div><p className="text-[10px] text-ink-3">Transaksi</p><p className="font-display text-sm font-bold text-ink">{s.count}</p></div>
              <div><p className="text-[10px] text-ink-3">Tunai</p><p className="font-display text-[13px] font-bold text-ink">{rupiah(s.tunai)}</p></div>
              <div><p className="text-[10px] text-ink-3">QRIS</p><p className="font-display text-[13px] font-bold text-ink">{rupiah(s.qris)}</p></div>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between border-t border-line-soft pt-2">
              <span className="font-display text-[10px] font-bold uppercase tracking-wide text-ink-3">Total Shift</span>
              <span className="font-display text-base font-bold text-primary">{rupiah(s.total)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Selisih kas */}
      <div className="mt-3 rounded-xl border border-line-soft p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <p className="text-[13px] font-extrabold text-ink">Selisih Kas Fisik</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-3">Total tunai tercatat sistem: <span className="font-display font-bold text-ink-2">{rupiah(cashTotal)}</span>. Masukkan jumlah uang tunai yang dihitung di laci kasir.</p>
          </div>
          <div className="w-full sm:w-[190px]">
            <label htmlFor="kas-fisik" className="label">Kas Fisik Dihitung (Rp)</label>
            <input id="kas-fisik" type="number" min={0} inputMode="numeric" value={kasFisik} onChange={(e) => setKasFisik(e.target.value)} className="input mt-1.5 !min-h-[42px] font-display text-sm" />
          </div>
        </div>
        <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 ${selisih === 0 ? 'bg-success-soft text-success-dark' : selisih < 0 ? 'bg-danger-soft text-danger-dark' : 'bg-process-soft text-process'}`}>
          <span className="text-xs font-bold">{selisih === 0 ? 'Kas sesuai — tidak ada selisih' : selisih < 0 ? 'Kas kurang dari catatan sistem' : 'Kas lebih dari catatan sistem'}</span>
          <span className="font-display text-base font-bold">{selisih > 0 ? '+' : selisih < 0 ? '−' : ''}{rupiah(Math.abs(selisih))}</span>
        </div>
      </div>

      {/* Tabel transaksi + filter metode */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-extrabold text-ink">Transaksi Lunas ({rows.length})</h3>
          <div className="flex gap-1.5" role="tablist" aria-label="Filter metode pembayaran">
            {([['semua', 'Semua'], ['tunai', 'Tunai'], ['qris', 'QRIS']] as Array<[MethodFilter, string]>).map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={method === k} onClick={() => setMethod(k)} className={`pill-tab !min-h-[32px] !px-3 !py-1 ${method === k ? 'bg-primary text-white' : 'bg-panel text-ink-2 hover:bg-panel-2'}`}>{l}</button>
            ))}
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs text-ink-3">Tidak ada transaksi dengan metode ini.</p>
        ) : (
          <div className="scroll-thin mt-2.5 max-h-[300px] overflow-auto rounded-xl border border-line-soft">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="sticky top-0 bg-panel-2/95 font-display text-[10px] uppercase tracking-[0.06em] text-ink-3 backdrop-blur">
                <tr><th className="px-3 py-2.5 font-bold">Jam</th><th className="px-3 py-2.5 font-bold">No Order</th><th className="px-3 py-2.5 font-bold">Meja / Kanal</th><th className="px-3 py-2.5 font-bold">Shift</th><th className="px-3 py-2.5 font-bold">Metode</th><th className="px-3 py-2.5 text-right font-bold">Total</th></tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-line-soft">
                    <td className="px-3 py-2.5 font-display text-ink-2">{timeHM(t.paidAt || t.createdAt)}</td>
                    <td className="px-3 py-2.5 font-display font-bold text-ink">{t.orderNo}</td>
                    <td className="px-3 py-2.5 text-ink-2">{tableLabel(t)}</td>
                    <td className="px-3 py-2.5 text-ink-2">Shift {txShift(t)}</td>
                    <td className="px-3 py-2.5"><span className={`badge ${t.method === 'qris' ? 'bg-primary/10 text-primary' : 'bg-process-soft text-process'}`}>{methodLabel(t.method)}</span></td>
                    <td className="px-3 py-2.5 text-right font-display font-bold text-ink">{rupiah(t.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  )
}

/* ====================== OWN-13 Export ====================== */
function ExportModal({ open, onClose, txs, meta }: { open: boolean; onClose: () => void; txs: Transaction[]; meta: { start: string; end: string; shift: string; channel: string; highPeriod: boolean } }) {
  const [format, setFormat] = useState<'pdf' | 'csv'>('pdf')
  const [opt, setOpt] = useState({ hpp: false, pb1: true, kasir: true })

  const submit = () => {
    if (!txs.length) { toast('Tidak ada transaksi untuk diekspor.', 'error', 2400); return }
    if (format === 'csv') {
      downloadCSV(`Laporan-Keuangan-KuahKuwi-${meta.start}_${meta.end}.csv`, reportRows(txs, opt))
      toast('CSV UTF-8 BOM diunduh — siap dibuka di Excel.', 'success', 3000)
    } else {
      printHtml(reportHtml(txs, { ...meta, opt }))
      toast('Dialog cetak PDF dibuka — pilih “Simpan sebagai PDF”.', 'info', 3200)
    }
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Periode & Unduh Laporan" subtitle={`${dateShort(meta.start)} – ${dateShort(meta.end)} · ${txs.length} transaksi lunas · ${meta.shift} · ${meta.channel}`} size="lg"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} className="btn btn-secondary">Batal</button>
          <button type="button" onClick={submit} className="btn btn-primary">{format === 'pdf' ? <><Printer size={16} strokeWidth={1.75} /> Cetak / Simpan PDF</> : <><Download size={16} strokeWidth={1.75} /> Unduh CSV</>}</button>
        </div>
      }
    >
      <p className="label">Format Berkas</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => setFormat('pdf')} aria-pressed={format === 'pdf'} className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors ${format === 'pdf' ? 'border-primary bg-process-soft/40' : 'border-line-soft hover:bg-panel/50'}`}>
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${format === 'pdf' ? 'bg-primary text-white' : 'bg-panel-2 text-ink-2'}`}><Printer size={19} strokeWidth={1.75} /></span>
          <span><span className="block text-[13px] font-extrabold text-ink">PDF / Cetak</span><span className="mt-0.5 block text-[11px] leading-relaxed text-ink-3">Berkop Kedai Kuah Kuwi, tanpa sidebar, siap tanda tangan.</span></span>
        </button>
        <button type="button" onClick={() => setFormat('csv')} aria-pressed={format === 'csv'} className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors ${format === 'csv' ? 'border-primary bg-process-soft/40' : 'border-line-soft hover:bg-panel/50'}`}>
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${format === 'csv' ? 'bg-primary text-white' : 'bg-panel-2 text-ink-2'}`}><FileSpreadsheet size={19} strokeWidth={1.75} /></span>
          <span><span className="block text-[13px] font-extrabold text-ink">CSV Excel</span><span className="mt-0.5 block text-[11px] leading-relaxed text-ink-3">UTF-8 BOM agar karakter Indonesia tampil benar di Excel.</span></span>
        </button>
      </div>

      <p className="label mt-4">Opsi Isi Laporan</p>
      <div className="mt-2 space-y-2">
        {([
          { key: 'hpp' as const, label: 'Sertakan HPP & margin per transaksi', desc: 'Kolom HPP, laba kotor, dan margin % untuk analisis profit.' },
          { key: 'pb1' as const, label: 'Rincian PB1 10%', desc: 'Tampilkan kolom Subtotal dan PB1 10% terpisah dari total.' },
          { key: 'kasir' as const, label: 'Nama kasir & shift', desc: 'Cantumkan kasir pemroses dan Shift 1 / Shift 2 tiap transaksi.' },
        ]).map((o) => (
          <label key={o.key} className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-soft bg-panel/40 px-3.5 py-2.5">
            <span><span className="block text-[13px] font-bold text-ink">{o.label}</span><span className="mt-0.5 block text-[11px] text-ink-3">{o.desc}</span></span>
            <input type="checkbox" checked={opt[o.key]} onChange={(e) => setOpt({ ...opt, [o.key]: e.target.checked })} className="h-5 w-5 shrink-0 accent-[#85101F]" />
          </label>
        ))}
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> Ringkasan KPI, ringkasan per shift, dan rincian transaksi selalu disertakan. Hanya transaksi LUNAS yang dihitung.</p>
    </Modal>
  )
}
