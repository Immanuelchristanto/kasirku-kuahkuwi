import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, ArrowRight, Banknote, Check, CheckCircle2, Flame, Loader2, MessageSquarePlus, Minus, Pencil, Plus, Printer, QrCode, RefreshCw, Search, SearchX, ShoppingBag, Trash2, WifiOff, X,
} from 'lucide-react'
import { KasirShell } from '../components/Shell'
import { Modal } from '../components/Modal'
import { FoodImage } from '../components/FoodImage'
import { printReceipt } from '../components/Receipt'
import { useOnline } from '../lib/hooks'
import { useSession } from '../lib/auth'
import { createPosTransaction, isMenuAvailable, pushLog, setStore, useStore } from '../lib/store'
import {
  chiliLevel, groupsForMenu, itemDefault, itemModLines, itemSubtotal, itemUnit, itemsQty, itemsSubtotal, KASIR_PREFERENCES, NOTE_MAX, pb1Of, rupiah, timerStr, totalsOf,
} from '../lib/format'
import { normalize } from '../lib/files'
import type { Menu, ModifierGroup, ModifierOption, OrderItem, SelectedMod, Transaction } from '../lib/types'
import { toast } from '../lib/toast'
import { printHtml } from '../lib/print'

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

function SkeletonPage() {
  return (
    <div className="mx-auto grid w-full max-w-[1680px] gap-5 p-4 sm:p-5 xl:grid-cols-[minmax(0,1fr)_400px] xl:p-6" aria-busy="true" aria-label="Memuat katalog menu">
      <div>
        <div className="skeleton h-11 w-full max-w-xl" />
        <div className="mt-4 flex gap-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-9 w-24 rounded-full" />)}</div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-line-soft bg-white">
              <div className="skeleton aspect-[4/3] !rounded-none" />
              <div className="space-y-2 p-3"><div className="skeleton h-4 w-4/5" /><div className="skeleton h-3 w-full" /><div className="skeleton h-5 w-1/3" /></div>
            </div>
          ))}
        </div>
      </div>
      <div className="card h-fit p-4">
        <div className="skeleton h-6 w-40" />
        <div className="skeleton mt-4 h-12 w-full" />
        <div className="skeleton mt-4 h-24 w-full" />
        <div className="skeleton mt-4 h-32 w-full" />
      </div>
    </div>
  )
}

function OrderItemChips({ it }: { it: OrderItem }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {it.mods.map((m, i) => (
        <span key={i} className="badge max-w-full truncate bg-process-soft text-process" title={`${m.groupLabel}: ${m.label}`}>
          {m.label}{m.price > 0 ? ` +${rupiah(m.price)}` : ''}
        </span>
      ))}
      {it.preference?.map((p) => <span key={p} className="badge bg-panel-4 text-ink-2">{p}</span>)}
    </div>
  )
}

function Stepper({ qty, onMinus, onPlus, min = 0, max = 999, small }: { qty: number; onMinus: () => void; onPlus: () => void; min?: number; max?: number; small?: boolean }) {
  const sz = small ? 'h-8 w-8' : 'h-9 w-9'
  return (
    <div className="inline-flex items-center rounded-lg border border-line-soft bg-panel">
      <button type="button" onClick={onMinus} disabled={qty <= min} aria-label="Kurangi jumlah" className={`${sz} inline-flex items-center justify-center rounded-l-lg text-ink-2 hover:bg-panel-4 disabled:opacity-35`}><Minus size={14} strokeWidth={2} /></button>
      <span className="min-w-7 text-center font-display text-sm font-bold tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" onClick={onPlus} disabled={qty >= max} aria-label="Tambah jumlah" className={`${sz} inline-flex items-center justify-center rounded-r-lg text-ink-2 hover:bg-panel-4 disabled:opacity-35`}><Plus size={14} strokeWidth={2} /></button>
    </div>
  )
}

function EditItemDialog({ item, menu, focusNote, onClose, onSave }: { item: OrderItem; menu?: Menu; focusNote?: boolean; onClose: () => void; onSave: (next: OrderItem) => void }) {
  const [draft, setDraft] = useState<OrderItem>(() => structuredClone(item))
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const groups = groupsForMenu(menu?.modifierTemplate)
  const isDrink = menu?.category === 'Drink'
  useEffect(() => {
    if (focusNote) {
      window.setTimeout(() => { noteRef.current?.focus(); noteRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, 80)
    }
  }, [focusNote])

  const pickOption = (g: ModifierGroup, opt: ModifierOption) => {
    setDraft((d) => {
      const existing = d.mods.filter((m) => m.groupId === g.id)
      if (g.required) {
        const rest = d.mods.filter((m) => m.groupId !== g.id)
        const next: SelectedMod = { groupId: g.id, groupLabel: g.label, label: opt.label, price: opt.price }
        return { ...d, mods: [...rest, next] }
      }
      const has = existing.some((m) => m.label === opt.label)
      const nextMods = has
        ? d.mods.filter((m) => !(m.groupId === g.id && m.label === opt.label))
        : [...d.mods, { groupId: g.id, groupLabel: g.label, label: opt.label, price: opt.price }]
      return { ...d, mods: nextMods }
    })
  }

  const togglePref = (p: string) => {
    setDraft((d) => {
      const cur = d.preference || []
      return { ...d, preference: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] }
    })
  }

  const valid = groups.every((g) => !g.required || draft.mods.some((m) => m.groupId === g.id))
  const unit = itemUnit(draft)

  return (
    <Modal
      open onClose={onClose} title={item.name} subtitle="Atur racikan, preferensi, dan catatan untuk dapur." size="lg"
      footer={
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="font-display text-sm"><span className="text-ink-3">Total item </span><span className="text-lg font-bold text-primary">{rupiah(unit * draft.qty)}</span><span className="text-[11px] text-ink-3"> · {draft.qty} × {rupiah(unit)}</span></div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">Batal</button>
            <button type="button" disabled={!valid} onClick={() => onSave({ ...draft, note: draft.note?.trim().slice(0, NOTE_MAX) || '' })} className="btn btn-primary btn-sm"><Check size={15} strokeWidth={2} /> Simpan</button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {!isDrink && (
          <div>
            <p className="label">Preferensi Kasir</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {KASIR_PREFERENCES.map((p) => {
                const on = draft.preference?.includes(p)
                return (
                  <button key={p} type="button" onClick={() => togglePref(p)} aria-pressed={on} className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-2 hover:bg-panel'}`}>
                    {on && <Check size={13} strokeWidth={2} />} {p}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {groups.map((g, gi) => {
          const selected = draft.mods.filter((m) => m.groupId === g.id)
          return (
            <fieldset key={g.id}>
              <legend className="flex items-center gap-2 text-sm font-bold text-ink">
                {gi + 1}. {g.label}
                <span className={`badge ${g.required ? 'bg-primary text-white' : 'bg-panel-4 text-ink-2'}`}>{g.required ? 'Wajib' : 'Opsional'}</span>
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {g.options.map((opt) => {
                  const on = selected.some((m) => m.label === opt.label)
                  return (
                    <button key={opt.label} type="button" onClick={() => pickOption(g, opt)} aria-pressed={on} className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-2 hover:bg-panel'}`}>
                      <span className="flex items-center gap-2"><span className={`flex h-4 w-4 shrink-0 items-center justify-center border ${g.required ? 'rounded-full' : 'rounded'} ${on ? 'border-white bg-white text-primary' : 'border-line'}`}>{on && <Check size={11} strokeWidth={3} />}</span>{opt.label}</span>
                      <span className={`font-display text-[11px] ${on ? 'text-white/90' : 'text-ink-3'}`}>{opt.price > 0 ? `+${rupiah(opt.price)}` : 'Gratis'}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="ksr-note" className="text-sm font-bold text-ink">{groups.length ? `${groups.length + 1}. ` : ''}Catatan untuk Dapur</label>
            <span className="font-display text-[11px] text-ink-3">{draft.note?.length || 0}/{NOTE_MAX}</span>
          </div>
          <textarea id="ksr-note" ref={noteRef} value={draft.note || ''} maxLength={NOTE_MAX} rows={2} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value.slice(0, NOTE_MAX) }))} placeholder="Contoh: kuah dipisah, tanpa daun bawang..." className="input mt-2 resize-none" />
        </div>
        {!valid && <p className="flex items-center gap-1.5 text-xs font-semibold text-danger"><AlertCircle size={14} strokeWidth={1.75} /> Lengkapi pilihan wajib terlebih dahulu.</p>}
      </div>
    </Modal>
  )
}

export default function KasirTransaksi() {
  const store = useStore()
  const session = useSession()
  const online = useOnline()
  const emp = store.employees.find((e) => e.id === session?.empId)

  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [slowState, setSlowState] = useState(stateParam === 'loading')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Semua')
  const [method, setMethod] = useState<'tunai' | 'qris'>('tunai')
  const [cashStr, setCashStr] = useState('')
  const [clearOpen, setClearOpen] = useState(false)
  const [editItem, setEditItem] = useState<OrderItem | null>(null)
  const [editFocusNote, setEditFocusNote] = useState(false)
  const [successTrx, setSuccessTrx] = useState<Transaction | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const failOnceRef = useRef(stateParam === 'gagal-simpan')
  const searchRef = useRef<HTMLInputElement>(null)
  const cashRef = useRef<HTMLInputElement>(null)
  const confirmClearRef = useRef<HTMLButtonElement>(null)
  const submitRef = useRef<() => void>(() => {})

  useEffect(() => {
    let alive = true
    if (slowState) { setLoading(true); return }
    setLoading(true)
    const t = window.setTimeout(() => {
      if (!alive) return
      setLoading(false)
      if (stateParam === 'gagal') setLoadError(true)
    }, 420)
    return () => { alive = false; window.clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slowState])

  const reload = () => {
    setLoadError(false); setSlowState(false); setLoading(true)
    setSaveError(null)
    window.setTimeout(() => setLoading(false), 420)
  }

  useEffect(() => { if (!loading && !loadError) window.setTimeout(() => searchRef.current?.focus(), 60) }, [loading, loadError])
  useEffect(() => { if (clearOpen) window.setTimeout(() => confirmClearRef.current?.focus(), 60) }, [clearOpen])

  const activeMenus = useMemo(() => store.menus.filter((m) => m.active && !m.archived), [store.menus])
  const availableCount = activeMenus.filter((m) => m.stock > 0).length
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    activeMenus.forEach((m) => counts.set(m.category, (counts.get(m.category) || 0) + 1))
    return [{ name: 'Semua', count: activeMenus.length }, ...Array.from(counts.entries()).map(([name, count]) => ({ name, count }))]
  }, [activeMenus])

  const q = normalize(search)
  const filtered = useMemo(() => {
    return activeMenus.filter((m) => {
      if (category !== 'Semua' && m.category !== category) return false
      if (!q) return true
      const hay = normalize(`${m.name} ${m.sku} ${m.category} ${m.description} ${m.tags.join(' ')} ${m.bestSeller || ''}`)
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [activeMenus, category, q])

  const popular = useMemo(() => activeMenus.filter((m) => m.stock > 0).slice(0, 3), [activeMenus])

  const cart = store.posCart
  const cartQtyFor = (menuId: string) => cart.items.filter((i) => i.menuId === menuId).reduce((a, i) => a + i.qty, 0)
  const cartCount = itemsQty(cart.items)
  const { subtotal, pb1, total } = totalsOf(cart.items)
  const cash = Number(cashStr.replace(/\D/g, '')) || 0
  const change = Math.max(0, cash - total)
  const nextOrderLabel = `#T-${store.counters.order}`

  const cartShortage = cart.items.find((it) => {
    const m = store.menus.find((x) => x.id === it.menuId)
    return !m || !isMenuAvailable(m) || m.stock < it.qty
  })

  const tableValid = Number.isInteger(cart.tableId) && cart.tableId >= 1 && cart.tableId <= 99
  const disabledReason = cart.items.length === 0
    ? 'Keranjang masih kosong — tambahkan minimal 1 menu.'
    : cartShortage
      ? `Stok ${cartShortage.name} tidak mencukupi atau menu sudah tidak tersedia. Kurangi/hapus item tersebut.`
      : cart.orderType === 'dine-in' && !tableValid
        ? 'Isi nomor meja terlebih dahulu (angka 1–99).'
        : !online
        ? 'Mode offline — pengiriman ke dapur dinonaktifkan. Gunakan Cetak Tiket Darurat.'
        : method === 'qris'
          ? ''
          : cash < total
            ? cash === 0 ? 'Masukkan uang yang diterima terlebih dahulu.' : `Uang yang diterima kurang ${rupiah(total - cash)}.`
            : ''
  const canSave = !disabledReason && !saving && online && !!emp

  const addMenu = useCallback((menu: Menu) => {
    if (!isMenuAvailable(menu)) { toast(`${menu.name} sedang habis.`, 'error'); return }
    const current = store.posCart.items.filter((i) => i.menuId === menu.id).reduce((a, i) => a + i.qty, 0)
    if (current >= menu.stock) { toast(`Stok ${menu.name} tersisa ${menu.stock} porsi.`, 'error'); return }
    const base = itemDefault(menu)
    const sig = (it: OrderItem) => JSON.stringify(it.mods)
    setStore((d) => {
      const existing = d.posCart.items.find((i) => i.menuId === menu.id && sig(i) === sig(base) && !(i.preference?.length) && !i.note)
      if (existing) existing.qty += 1
      else d.posCart.items.push(base)
    })
    setSaveError(null)
  }, [store.posCart.items])

  const changeQty = (uidKey: string, delta: number) => {
    setStore((d) => {
      const idx = d.posCart.items.findIndex((i) => i.uid === uidKey)
      if (idx < 0) return
      const it = d.posCart.items[idx]
      if (delta > 0) {
        const m = d.menus.find((x) => x.id === it.menuId)
        if (!m || !isMenuAvailable(m) || it.qty >= m.stock) { window.setTimeout(() => toast(`Stok ${it.name} tersisa ${m?.stock ?? 0} porsi.`, 'error'), 0); return }
        it.qty += 1
      } else {
        it.qty -= 1
        if (it.qty <= 0) d.posCart.items.splice(idx, 1)
      }
    })
  }

  const removeItem = (uidKey: string) => setStore((d) => { d.posCart.items = d.posCart.items.filter((i) => i.uid !== uidKey) })

  const openEdit = (it: OrderItem, focusNote = false) => { setEditFocusNote(focusNote); setEditItem(structuredClone(it)) }

  const saveEdit = (next: OrderItem) => {
    setStore((d) => {
      const idx = d.posCart.items.findIndex((i) => i.uid === next.uid)
      if (idx >= 0) d.posCart.items[idx] = next
    })
    setEditItem(null)
    toast('Racikan item diperbarui.', 'success', 2200)
  }

  const confirmClear = () => {
    setStore((d) => { d.posCart.items = [] })
    setClearOpen(false); setCashStr(''); setSaveError(null)
    toast('Keranjang dikosongkan.', 'info', 2200)
  }

  const submit = useCallback(async () => {
    if (saving) return
    if (!online) { toast('Mode offline: pesanan tidak dikirim ke dapur. Gunakan Cetak Tiket Darurat.', 'error'); return }
    if (disabledReason) { toast(disabledReason, 'error'); return }
    if (!emp) { toast('Sesi kasir tidak ditemukan. Silakan masuk kembali.', 'error'); return }
    if (failOnceRef.current) {
      failOnceRef.current = false
      setSaveError('Penyimpanan lokal gagal merespons. Keranjang Anda tetap aman — tekan SIMPAN PESANAN (F9) untuk mencoba lagi.')
      return
    }
    setSaving(true); setSaveError(null)
    await sleep(180)
    const res = createPosTransaction({ cashier: emp, items: store.posCart.items, orderType: cart.orderType, tableId: cart.tableId, method, received: method === 'tunai' ? cash : undefined })
    setSaving(false)
    if (res.error || !res.trx) {
      setSaveError(`${res.error || 'Transaksi gagal disimpan.'} Keranjang Anda tetap aman — coba lagi.`)
      return
    }
    setSuccessTrx(res.trx)
    setCashStr(''); setMethod('tunai')
    toast('Terkirim ke Dapur', 'success', 3200)
  }, [saving, online, disabledReason, emp, store.posCart.items, cart.orderType, cart.tableId, method, cash])

  useEffect(() => { submitRef.current = () => { void submit() } }, [submit])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault()
        if (!successTrx && !clearOpen && !editItem && !loading && !loadError) { searchRef.current?.focus(); searchRef.current?.select() }
      } else if (e.key === 'Escape') {
        if (clearOpen) setClearOpen(false)
        else if (editItem) setEditItem(null)
        else if (search) { setSearch(''); searchRef.current?.blur() }
      } else if (e.key === 'F9') {
        e.preventDefault()
        if (!clearOpen && !editItem && !successTrx && !loading && !loadError) submitRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clearOpen, editItem, successTrx, search, loading, loadError])

  const emergencyPrint = () => {
    if (!cart.items.length) { toast('Keranjang kosong — tidak ada yang bisa dicetak.', 'error'); return }
    const rows = cart.items.map((it) => `<tr><td>${it.qty}× ${it.name}${itemModLines(it).length ? `<br/><small>${itemModLines(it).join(' · ')}</small>` : ''}</td><td class="r mono">${rupiah(itemSubtotal(it))}</td></tr>`).join('')
    printHtml(`<div style="max-width:360px;margin:0 auto;font-family:Consolas,monospace">
      <h2 style="text-align:center;margin:0;font-family:Georgia,serif;color:#85101F">KEDAI KUAH KUWI</h2>
      <p style="text-align:center;margin:2px 0 10px;font-size:10px">TIKET DARURAT — BELUM MASUK DAPUR</p>
      <p style="margin:2px 0">No. ${nextOrderLabel} · ${cart.orderType === 'bungkus' ? 'BUNGKUS' : `MEJA ${String(cart.tableId).padStart(2, '0')}`}</p>
      <p style="margin:2px 0">${new Date().toLocaleString('id-ID')} · ${emp?.name || 'Kasir'}</p><hr/>
      <table>${rows}</table><hr/>
      <p style="display:flex;justify-content:space-between"><span>Subtotal</span><b>${rupiah(subtotal)}</b></p>
      <p style="display:flex;justify-content:space-between"><span>PB1 10%</span><b>${rupiah(pb1)}</b></p>
      <p style="display:flex;justify-content:space-between;font-size:16px"><span>TOTAL</span><b>${rupiah(total)}</b></p>
      <p style="text-align:center;margin-top:14px" class="bold">SIMPAN SEBAGAI TIKET DARURAT, MASUKKAN MANUAL SETELAH ONLINE</p>
    </div>`)
    toast('Tiket darurat dicetak.', 'info')
  }

  if (loading || slowState) {
    return <KasirShell active="transaksi"><SkeletonPage /></KasirShell>
  }

  if (loadError) {
    return (
      <KasirShell active="transaksi">
        <div className="flex min-h-[70vh] items-center justify-center p-6">
          <div className="card w-full max-w-md p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger"><AlertCircle size={28} strokeWidth={1.75} /></div>
            <h1 className="mt-4 text-xl font-extrabold text-ink">Gagal Memuat Katalog Menu</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">Data menu tidak bisa dibaca dari penyimpanan lokal. Periksa koneksi atau muat ulang halaman.</p>
            <button type="button" onClick={reload} className="btn btn-primary mt-5 w-full"><RefreshCw size={16} strokeWidth={1.75} /> Muat Ulang</button>
          </div>
        </div>
      </KasirShell>
    )
  }

  return (
    <KasirShell active="transaksi">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        {!online && (
          <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-process-orange/50 bg-process-soft px-4 py-3 text-process">
            <WifiOff size={18} strokeWidth={1.75} className="shrink-0" />
            <div className="min-w-0 flex-1 text-xs leading-relaxed">
              <p className="font-bold">Mode Offline — menu dimuat dari cache lokal.</p>
              <p>QRIS dan pengiriman ke dapur dinonaktifkan sementara. Catat pesanan dengan Cetak Tiket Darurat.</p>
            </div>
            <button type="button" onClick={emergencyPrint} disabled={!cart.items.length} className="btn btn-secondary btn-sm !border-process-orange/50 !text-process"><Printer size={15} strokeWidth={1.75} /> Cetak Tiket Darurat</button>
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* ------------------------------ Katalog ------------------------------ */}
          <section aria-label="Katalog menu" className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Pilih Menu</h1>
                <p className="mt-0.5 text-xs text-ink-3">Klik kartu untuk menambah 1 porsi · harga belum termasuk PB1 10%</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="chip !border-success/25 !bg-success-soft !text-success-dark"><span className="h-1.5 w-1.5 rounded-full bg-success" /> {availableCount} Tersedia</span>
              </div>
            </div>

            <div className="relative mt-4">
              <Search size={18} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                ref={searchRef} type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari menu, SKU, atau rasa... (F2)" aria-label="Cari menu"
                className="input !min-h-[48px] pl-11 pr-20 text-sm"
              />
              <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                {search && (
                  <button type="button" onClick={() => { setSearch(''); searchRef.current?.focus() }} aria-label="Bersihkan pencarian" className="icon-btn h-8 w-8"><X size={15} strokeWidth={1.75} /></button>
                )}
                <span className="kbd hidden !border-line !bg-panel !text-ink-3 sm:inline-flex">F2</span>
              </div>
            </div>

            <div className="scroll-thin -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Kategori menu">
              {categories.map((c) => (
                <button key={c.name} type="button" role="tab" aria-selected={category === c.name} onClick={() => setCategory(c.name)}
                  className={`pill-tab shrink-0 border ${category === c.name ? 'border-primary bg-primary text-white' : 'border-line-soft bg-white text-ink-2 hover:border-line hover:bg-panel'}`}>
                  {c.name} <span className={`rounded-full px-1.5 py-px font-display text-[10px] ${category === c.name ? 'bg-white/20 text-white' : 'bg-panel-2 text-ink-3'}`}>{c.count}</span>
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="card mt-4 p-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><SearchX size={26} strokeWidth={1.75} /></div>
                <h2 className="mt-3 text-base font-extrabold text-ink">Menu tidak ditemukan</h2>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-ink-2">Tidak ada hasil untuk “{search}”{category !== 'Semua' ? ` di kategori ${category}` : ''}. Coba kata kunci lain atau rekomendasi berikut:</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {popular.map((m) => (
                    <button key={m.id} type="button" onClick={() => { setSearch(''); setCategory('Semua'); addMenu(m) }} className="btn btn-secondary btn-sm !rounded-full">
                      <Plus size={14} strokeWidth={2} /> {m.name} · {rupiah(m.price)}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => { setSearch(''); setCategory('Semua') }} className="btn btn-ghost btn-sm mt-3">Reset pencarian &amp; kategori</button>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                {filtered.map((m) => {
                  const selectedQty = cartQtyFor(m.id)
                  const available = isMenuAvailable(m)
                  const cartLine = cart.items.find((i) => i.menuId === m.id)
                  const level = cartLine ? chiliLevel(cartLine) : null
                  return (
                    <button
                      key={m.id} type="button" disabled={!available} onClick={() => addMenu(m)}
                      aria-label={available ? `Tambah ${m.name}, ${rupiah(m.price)}` : `${m.name} habis`}
                      className={`group relative overflow-hidden rounded-xl border bg-white text-left shadow-card transition-all ${selectedQty > 0 ? 'border-2 border-primary shadow-md' : 'border-line-soft hover:-translate-y-0.5 hover:border-line hover:shadow-lift'} ${!available ? 'cursor-not-allowed opacity-80' : ''}`}
                    >
                      <div className="relative">
                        <FoodImage src={m.photo} alt={m.name} className={`aspect-[4/3] w-full ${!available ? 'grayscale' : ''}`} imgClassName={available ? 'transition-transform duration-300 group-hover:scale-[1.03]' : ''} />
                        {m.bestSeller && available && <span className="badge absolute left-2 top-2 bg-primary text-white shadow-sm">{m.bestSeller}</span>}
                        {selectedQty > 0 && (
                          <span className="badge absolute right-2 top-2 bg-primary-dark text-white shadow-sm"><Check size={11} strokeWidth={2.5} /> {selectedQty}x Ditambahkan</span>
                        )}
                        {level && (
                          <span className="badge absolute bottom-2 left-2 bg-white/95 text-process shadow-sm"><Flame size={11} strokeWidth={2} /> {level.replace('Lv ', 'Pedas Lv ')}</span>
                        )}
                        {!available && (
                          <div className="absolute inset-0 flex items-center justify-center bg-ink/35">
                            <span className="badge !bg-danger !px-3 !py-1 !text-xs !text-white shadow-lift">HABIS</span>
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <h3 className="line-clamp-1 text-[13px] font-bold leading-snug text-ink sm:text-sm">{m.name}</h3>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-3">{m.description}</p>
                        <div className="mt-2 flex items-end justify-between gap-2">
                          <div>
                            <p className="font-display text-[15px] font-bold text-primary">{rupiah(m.price)}</p>
                            <p className={`mt-0.5 text-[10px] font-semibold ${available ? 'text-ink-3' : 'text-danger'}`}>{available ? `Stok ${m.stock} porsi` : 'Stok habis'}</p>
                          </div>
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${available ? (selectedQty > 0 ? 'bg-primary text-white' : 'bg-panel text-primary group-hover:bg-primary group-hover:text-white') : 'bg-panel-4 text-ink-3'}`}>
                            {available ? <Plus size={16} strokeWidth={2.25} /> : <X size={15} strokeWidth={2} />}
                          </span>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-soft bg-white px-3.5 py-2.5 text-[11px] text-ink-3">
              <p><span className="font-semibold text-ink-2">Klik kartu</span> = tambah 1 porsi · <span className="kbd !border-line !bg-panel !text-ink-2">F2</span> cari · <span className="kbd !border-line !bg-panel !text-ink-2">Esc</span> bersihkan</p>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border-2 border-primary bg-white" /> Dipilih</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-line bg-white" /> Tersedia</span>
              </div>
            </div>
          </section>

          {/* ------------------------------ Panel Pesanan ------------------------------ */}
          <aside aria-label="Pesanan baru" className="min-w-0 xl:sticky xl:top-[78px] xl:flex xl:max-h-[calc(100dvh-94px)] xl:flex-col">
            <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line-soft px-4 pb-3 pt-4">
                <h2 className="font-display text-[15px] font-bold tracking-[0.06em] text-primary-dark">PESANAN BARU</h2>
                <button type="button" onClick={() => setClearOpen(true)} disabled={!cart.items.length} aria-label="Kosongkan keranjang" className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-danger hover:bg-danger-soft disabled:opacity-35">
                  <Trash2 size={14} strokeWidth={1.75} /> Kosongkan
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-b border-line-soft bg-panel/70 px-4 py-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-3">Pesanan Onsite</p>
                  <p className="text-xs font-bold text-ink">{cartCount} item · <span className="font-display text-primary">{nextOrderLabel}</span></p>
                </div>
                <span className="rounded-full border border-line-soft bg-white px-2.5 py-1 font-display text-[11px] font-bold text-ink-2">{new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}</span>
              </div>

              <div className="border-b border-line-soft px-4 py-3">
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipe pesanan">
                  <button type="button" aria-pressed={cart.orderType === 'dine-in'} onClick={() => setStore((d) => { d.posCart.orderType = 'dine-in' })} className={`btn btn-sm !min-h-[42px] ${cart.orderType === 'dine-in' ? 'btn-primary' : 'btn-secondary'}`}>Dine-In</button>
                  <button type="button" aria-pressed={cart.orderType === 'bungkus'} onClick={() => setStore((d) => { d.posCart.orderType = 'bungkus' })} className={`btn btn-sm !min-h-[42px] ${cart.orderType === 'bungkus' ? 'btn-primary' : 'btn-secondary'}`}>Bungkus</button>
                </div>
                {cart.orderType === 'dine-in' ? (
                  <div className="mt-2.5">
                    <div className="flex items-center gap-2">
                      <label htmlFor="ksr-table" className="label whitespace-nowrap">Nomor Meja</label>
                      <input
                        id="ksr-table" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={2}
                        value={cart.tableId ? String(cart.tableId) : ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
                          setStore((d) => { d.posCart.tableId = digits ? Number(digits) : 0 })
                        }}
                        placeholder="Ketik no. meja"
                        aria-label="Nomor meja (isi manual oleh kasir)"
                        aria-invalid={!tableValid}
                        className="input !min-h-[40px] flex-1 !py-1.5 text-sm font-bold"
                      />
                    </div>
                    <p className={`mt-1.5 text-[11px] leading-snug ${tableValid ? 'text-ink-3' : 'font-semibold text-process'}`}>
                      {tableValid ? `Tersimpan sebagai Meja ${String(cart.tableId).padStart(2, '0')} · kasir bisa mengisi nomor meja lain (1–99).` : 'Nomor meja wajib diisi — angka 1–99.'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2.5 rounded-lg bg-panel px-3 py-2 text-[11px] text-ink-2">Tanpa meja · pesanan dibungkus untuk dibawa pulang.</p>
                )}
              </div>

              <div className="scroll-thin min-h-[120px] flex-1 overflow-y-auto px-4">
                {cart.items.length === 0 ? (
                  <div className="flex h-full min-h-[170px] flex-col items-center justify-center py-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-panel text-ink-3"><ShoppingBag size={22} strokeWidth={1.75} /></div>
                    <p className="mt-2.5 text-sm font-bold text-ink-2">Belum ada item</p>
                    <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-ink-3">Klik kartu menu di sebelah kiri untuk menambahkan pesanan.</p>
                  </div>
                ) : (
                  cart.items.map((it) => {
                    const shortage = (() => { const m = store.menus.find((x) => x.id === it.menuId); return !m || !isMenuAvailable(m) || m.stock < it.qty })()
                    return (
                      <div key={it.uid} className={`border-b border-line-soft py-3 last:border-0 ${shortage ? 'bg-danger-soft/40 -mx-4 px-4' : ''}`}>
                        <div className="flex items-start gap-2.5">
                          <Stepper qty={it.qty} small max={store.menus.find((x) => x.id === it.menuId)?.stock ?? it.qty} onMinus={() => changeQty(it.uid, -1)} onPlus={() => changeQty(it.uid, 1)} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[13px] font-bold leading-snug text-ink">{it.name}</p>
                              <p className="shrink-0 font-display text-[13px] font-bold text-ink">{rupiah(itemSubtotal(it))}</p>
                            </div>
                            <p className="mt-0.5 text-[10px] text-ink-3">{it.qty} × {rupiah(itemUnit(it))}</p>
                            <OrderItemChips it={it} />
                            {it.note && <p className="mt-1.5 rounded-lg border-l-[3px] border-process-orange bg-process-soft/60 px-2 py-1 text-[11px] italic leading-snug text-process">Catatan: {it.note}</p>}
                            {shortage && <p className="mt-1.5 text-[11px] font-semibold text-danger">Stok tidak mencukupi — kurangi atau hapus item ini.</p>}
                            <div className="mt-1.5 flex items-center gap-1">
                              <button type="button" onClick={() => openEdit(it)} className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-[11px] font-bold text-primary hover:bg-panel"><Pencil size={12} strokeWidth={1.75} /> Edit</button>
                              <button type="button" onClick={() => openEdit(it, true)} className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-1.5 text-[11px] font-bold text-primary hover:bg-panel"><MessageSquarePlus size={12} strokeWidth={1.75} /> Catatan</button>
                              <button type="button" onClick={() => removeItem(it.uid)} aria-label={`Hapus ${it.name}`} className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={13} strokeWidth={1.75} /></button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="border-t border-line-soft bg-white px-4 pb-4 pt-3">
                <div className="space-y-1 text-[13px]">
                  <div className="flex justify-between text-ink-2"><span>Subtotal</span><span className="font-display">{rupiah(subtotal)}</span></div>
                  <div className="flex justify-between text-ink-2"><span>PB1 10%</span><span className="font-display">{rupiah(pb1)}</span></div>
                  <div className="flex items-baseline justify-between pt-1 text-ink"><span className="font-display text-[13px] font-bold tracking-wide">TOTAL</span><span className="font-display text-[28px] font-bold leading-none text-primary">{rupiah(total)}</span></div>
                  <div className="flex justify-between border-t border-dashed border-line pt-2 text-ink-2"><span>Kembalian</span><span className={`font-display font-bold ${method === 'tunai' && change > 0 ? 'text-success' : ''}`}>{method === 'tunai' ? rupiah(cart.items.length ? change : 0) : '—'}</span></div>
                </div>

                <div className="mt-3">
                  <label htmlFor="ksr-cash" className="label">Uang yang Diterima</label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-display text-sm font-bold text-ink-3">Rp</span>
                    <input
                      id="ksr-cash" ref={cashRef} type="text" inputMode="numeric" autoComplete="off" placeholder="0"
                      value={cash ? new Intl.NumberFormat('id-ID').format(cash) : ''}
                      disabled={method === 'qris'}
                      onChange={(e) => { setCashStr(e.target.value.replace(/\D/g, '').slice(0, 12)); setSaveError(null) }}
                      className="input !min-h-[44px] pl-10 text-right font-display text-base font-bold disabled:bg-panel disabled:text-ink-3"
                    />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[
                      { label: 'Uang Pas', val: String(total), disabled: !total },
                      { label: '50.000', val: '50000', disabled: false },
                      { label: '100.000', val: '100000', disabled: false },
                    ].map((b) => (
                      <button key={b.label} type="button" disabled={method === 'qris' || b.disabled || !cart.items.length} onClick={() => { setCashStr(b.val); setSaveError(null) }} className={`min-h-[38px] rounded-lg border px-1 font-display text-xs font-bold transition-colors disabled:opacity-40 ${cashStr === b.val && method === 'tunai' ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-2 hover:bg-panel'}`}>{b.label}</button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Metode pembayaran">
                  <button type="button" aria-pressed={method === 'tunai'} onClick={() => { setMethod('tunai'); setSaveError(null) }} className={`btn btn-sm !min-h-[42px] ${method === 'tunai' ? 'btn-primary' : 'btn-secondary'}`}><Banknote size={16} strokeWidth={1.75} /> Tunai</button>
                  <button type="button" aria-pressed={method === 'qris'} disabled={!online} onClick={() => { setMethod('qris'); setSaveError(null) }} className={`btn btn-sm !min-h-[42px] ${method === 'qris' ? 'btn-primary' : 'btn-secondary'}`}><QrCode size={16} strokeWidth={1.75} /> QRIS</button>
                </div>

                {saveError && (
                  <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-[11px] leading-relaxed text-danger-dark">
                    <AlertCircle size={15} strokeWidth={1.75} className="mt-px shrink-0" />
                    <div><p className="font-bold">Gagal menyimpan pesanan.</p><p>{saveError}</p></div>
                  </div>
                )}

                <button type="button" disabled={!canSave} onClick={() => { void submit() }} className="btn btn-primary mt-3 !min-h-[52px] w-full text-[14px] tracking-wide">
                  {saving ? <><Loader2 size={18} className="animate-spin" /> MENYIMPAN...</> : <><span className="flex-1">SIMPAN PESANAN</span> <span className="kbd">F9</span></>}
                </button>
                <div aria-live="polite">
                  {disabledReason && !saving && (
                    <p className="mt-2 flex items-start justify-center gap-1.5 text-center text-[11px] font-semibold leading-snug text-process"><AlertCircle size={13} strokeWidth={1.75} className="mt-px shrink-0" /> {disabledReason}</p>
                  )}
                  {!disabledReason && !saving && <p className="mt-2 text-center text-[11px] text-ink-3">Pesanan tersimpan ke Riwayat &amp; tiket masuk KDS Diterima.</p>}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {editItem && (
        <EditItemDialog
          key={editItem.uid} item={editItem} focusNote={editFocusNote}
          menu={store.menus.find((m) => m.id === editItem.menuId)}
          onClose={() => setEditItem(null)} onSave={saveEdit}
        />
      )}

      <Modal
        open={clearOpen} onClose={() => setClearOpen(false)} title="Kosongkan Pesanan?" size="sm"
        subtitle="Semua item di keranjang akan dihapus."
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setClearOpen(false)} className="btn btn-secondary">Batal <span className="kbd !border-line !bg-white !text-ink-3">Esc</span></button>
            <button ref={confirmClearRef} type="button" onClick={confirmClear} className="btn btn-danger"><Trash2 size={15} strokeWidth={1.75} /> Ya, Kosongkan <span className="kbd">Enter</span></button>
          </div>
        }
      >
        <ul className="divide-y divide-line-soft rounded-xl border border-line-soft">
          {cart.items.map((it) => (
            <li key={it.uid} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="min-w-0 truncate"><span className="font-display font-bold text-primary">{it.qty}×</span> {it.name}</span>
              <span className="shrink-0 font-display text-xs font-semibold text-ink-2">{rupiah(itemSubtotal(it))}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-panel px-3.5 py-3">
          <span className="text-sm font-bold text-ink">Total</span>
          <span className="font-display text-xl font-bold text-primary">{rupiah(total)}</span>
        </div>
      </Modal>

      <Modal
        open={!!successTrx} onClose={() => setSuccessTrx(null)} title="Pesanan Terkirim ke Dapur" size="md" hideClose
        footer={
          successTrx && (
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => { setSuccessTrx(null); window.setTimeout(() => searchRef.current?.focus(), 80) }} className="btn btn-secondary">Pesanan Baru</button>
              <button type="button" onClick={() => printReceipt(successTrx)} className="btn btn-primary"><Printer size={16} strokeWidth={1.75} /> Cetak Struk</button>
            </div>
          )
        }
      >
        {successTrx && (
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success"><CheckCircle2 size={34} strokeWidth={1.75} /></div>
            <p className="mt-3 text-sm font-bold text-ink">Terkirim ke Dapur</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-3">Stok sudah dikurangi, transaksi tercatat di Riwayat, dan tiket masuk kolom <span className="font-bold text-ink-2">DITERIMA</span> di KDS.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 text-left">
              <div className="rounded-xl bg-panel px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">No. Order</p><p className="mt-0.5 font-display text-base font-bold text-primary">#{successTrx.orderNo}</p></div>
              <div className="rounded-xl bg-panel px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">{successTrx.orderType === 'bungkus' ? 'Tipe' : 'Meja'}</p><p className="mt-0.5 font-display text-base font-bold text-ink">{successTrx.orderType === 'bungkus' ? 'Bungkus' : `Meja ${String(successTrx.tableId).padStart(2, '0')}`}</p></div>
              <div className="rounded-xl bg-panel px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Total</p><p className="mt-0.5 font-display text-base font-bold text-ink">{rupiah(successTrx.total)}</p></div>
              <div className="rounded-xl bg-panel px-3 py-2.5"><p className="text-[10px] font-bold uppercase tracking-wide text-ink-3">Pembayaran</p><p className="mt-0.5 font-display text-base font-bold text-ink">{successTrx.method === 'qris' ? 'QRIS' : 'Tunai'}</p></div>
            </div>
            {successTrx.method === 'tunai' && (
              <p className="mt-3 text-sm font-bold text-success">Kembalian: {rupiah(successTrx.change || 0)}</p>
            )}
            <p className="mt-3 text-[11px] text-ink-3">Tekan “Cetak Struk” untuk mencetak bukti pembayaran pelanggan.</p>
          </div>
        )}
      </Modal>

    </KasirShell>
  )
}
