import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertCircle, Banknote, Bell, BellRing, Check, CheckCircle2, ChevronRight, Clock3, CookingPot, Download, Flame, Info, Loader2, MapPin, MessageCircle, Minus, Pencil, Plus, Printer, QrCode, ReceiptText, RefreshCw, Scissors, Search, SearchX, Send, ShoppingBag, Soup, Table2, Timer, Trash2, Utensils, UtensilsCrossed, X, XCircle,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Modal, Sheet } from '../components/Modal'
import { FoodImage } from '../components/FoodImage'
import { NotFoundPage } from './Errors'
import { useNow, useOnline } from '../lib/hooks'
import { useStore, setStore, placeSelfOrder, simulateQrisPaid, regenerateQr, switchToCashierPayment, retryPayment, pushLog } from '../lib/store'
import {
  itemModLines, itemSubtotal, itemUnit, itemsQty, itemsSubtotal, kitchenFormat, NOTE_MAX, pb1Of, rupiah, timerStr, tableLabel,
} from '../lib/format'
import { normalize } from '../lib/files'
import type { CustomerCart, HelpCall, KdsTicket, Menu, OrderItem, SelectedMod, Transaction } from '../lib/types'
import { toast } from '../lib/toast'
import { downloadFile } from '../lib/files'
import { printHtml } from '../lib/print'
import { receiptPlainText, printReceipt, OUTLET } from '../components/Receipt'

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
const EMPTY_CART: CustomerCart = { items: [], note: '', splitBill: false, updatedAt: '' }
const TASTES = ['Semua Rasa', 'Gurih', 'Pedas', 'Segar', 'Manis']
const POPULAR_SEARCHES = ['Mie Jebew', 'Bakmi Laksa', 'Gyoza', 'Matcha', 'Thai Tea']
const SIGNATURE_SKUS = ['MN-001', 'MN-005', 'MN-014']

// One customer session per tab: cart and orders belong to this device session, never to another visitor at the same table.
function customerIdFor(tableId: number) {
  const key = `kasirku_customer_${tableId}`
  try {
    let id = sessionStorage.getItem(key)
    if (!id) {
      id = `cust_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
      sessionStorage.setItem(key, id)
    }
    return id
  } catch {
    return `cust_mem_${tableId}`
  }
}

interface PlgDraft { menuId: string; editUid?: string; item: OrderItem | null }

function QtyControl({ qty, onChange, min = 1, max = 99, size = 'md' }: { qty: number; onChange: (next: number) => void; min?: number; max?: number; size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9'
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-white">
      <button type="button" onClick={() => onChange(qty - 1)} disabled={qty <= min} aria-label="Kurangi jumlah porsi" className={`${cls} inline-flex items-center justify-center rounded-l-xl text-ink-2 hover:bg-panel disabled:opacity-35`}><Minus size={14} strokeWidth={2} /></button>
      <span className="min-w-8 text-center font-display text-sm font-bold tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" onClick={() => onChange(qty + 1)} disabled={qty >= max} aria-label="Tambah jumlah porsi" className={`${cls} inline-flex items-center justify-center rounded-r-xl text-ink-2 hover:bg-panel disabled:opacity-35`}><Plus size={14} strokeWidth={2} /></button>
    </div>
  )
}

/* ====================================================================== */
/* PLG-05 / PLG-06 : modal desktop + bottom sheet 390 + T1 sticky footer  */
/* ====================================================================== */
function ProductDialog({ menu, existing, onClose, onSave }: { menu: Menu; existing: OrderItem | null; onClose: () => void; onSave: (item: OrderItem, editUid?: string) => void }) {
  const groups = menu.modifierTemplate ? MODIFIER_GROUPS[menu.modifierTemplate] : []
  const [selections, setSelections] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {}
    groups.forEach((g) => { init[g.id] = existing ? existing.mods.filter((m) => m.groupId === g.id).map((m) => m.label) : [] })
    return init
  })
  const [qty, setQty] = useState(existing?.qty || 1)
  const [note, setNote] = useState(existing?.note || '')
  const panelRef = useRef<HTMLDivElement>(null)
  const available = menu.active && !menu.archived && menu.stock > 0
  const maxQty = Math.max(1, Math.min(menu.stock, 99))

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    window.setTimeout(() => panelRef.current?.focus(), 60)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const pick = (gid: string, label: string, required: boolean) => {
    setSelections((s) => {
      const cur = s[gid] || []
      if (required) return { ...s, [gid]: [label] }
      return { ...s, [gid]: cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label] }
    })
  }

  const mods: SelectedMod[] = []
  groups.forEach((g) => {
    (selections[g.id] || []).forEach((label) => {
      const opt = g.options.find((o) => o.label === label)
      if (opt) mods.push({ groupId: g.id, groupLabel: g.label, label: opt.label, price: opt.price })
    })
  })
  const unit = menu.price + mods.reduce((a, m) => a + m.price, 0)
  const subtotal = unit * qty
  const pb1 = pb1Of(subtotal)
  const total = subtotal + pb1
  const missing = groups.filter((g) => g.required && !(selections[g.id]?.length)).map((g) => g.label)
  const stockShort = qty > menu.stock
  const canAdd = available && !stockShort && missing.length === 0
  const built: OrderItem = {
    uid: existing?.uid || 'preview', menuId: menu.id, sku: menu.sku, name: menu.name, category: menu.category, station: menu.station,
    basePrice: menu.price, hpp: menu.hpp, qty, mods, preference: existing?.preference || [], note: note.trim().slice(0, NOTE_MAX),
  }
  const footerHint = !available ? 'Menu ini sedang habis — pilih menu lain dulu.' : stockShort ? `Stok tersisa ${menu.stock} porsi.` : missing.length ? `Pilih dulu: ${missing.join(', ')}.` : ''
  const noteNo = groups.length + 1

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 sm:items-center sm:p-6 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="plg-dialog-title" className="animate-slideUp relative flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-modal outline-none sm:max-h-[92dvh] sm:max-w-3xl sm:rounded-2xl">
        {/* Header foto + SKU + harga dasar */}
        <div className="relative h-36 flex-none sm:h-44">
          <FoodImage src={menu.photo} alt={menu.name} className={`h-full w-full ${!available ? 'grayscale' : ''}`} />
          <div className="absolute inset-0 bg-ink/55" aria-hidden />
          <button type="button" onClick={onClose} aria-label="Tutup detail menu" className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink shadow-card hover:bg-panel"><X size={18} strokeWidth={1.75} /></button>
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="badge bg-white/95 text-ink"><span className="font-display">{menu.sku}</span></span>
              {menu.bestSeller && <span className="badge bg-primary text-white">{menu.bestSeller}</span>}
              {!available && <span className="badge bg-danger text-white">HABIS</span>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-end justify-between gap-2">
              <h2 id="plg-dialog-title" className="max-w-[70%] text-lg font-extrabold leading-tight text-white sm:text-xl">{menu.name}</h2>
              <p className="font-display text-base font-bold text-white sm:text-lg">{rupiah(menu.price)} <span className="text-[11px] font-medium text-white/80">/ porsi</span></p>
            </div>
          </div>
        </div>

        {/* Body scroll */}
        <div className="scroll-thin flex-1 overflow-y-auto">
          <div className="grid gap-5 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_248px] sm:px-5 sm:py-5">
            <div className="min-w-0 space-y-5">
              {groups.map((g, gi) => {
                const selected = selections[g.id] || []
                return (
                  <fieldset key={g.id}>
                    <legend className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-ink">
                      {gi + 1}. {g.label}
                      <span className={`badge ${g.required ? 'bg-primary text-white' : 'bg-panel-2 text-ink-2'}`}>[{g.required ? 'WAJIB' : 'OPSIONAL'}]</span>
                    </legend>
                    <div className="mt-2.5 grid gap-2">
                      {g.options.map((opt) => {
                        const on = selected.includes(opt.label)
                        return (
                          <button key={opt.label} type="button" onClick={() => pick(g.id, opt.label, g.required)} aria-pressed={on}
                            className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-bold transition-colors ${on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-2 hover:border-line hover:bg-panel'}`}>
                            <span className="flex items-center gap-2.5">
                              <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center border-2 ${g.required ? 'rounded-full' : 'rounded'} ${on ? 'border-white bg-white text-primary' : 'border-line'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                              {opt.label}
                            </span>
                            <span className={`shrink-0 font-display text-[11px] ${on ? 'text-white/90' : 'text-ink-3'}`}>{opt.price > 0 ? `+${rupiah(opt.price)}` : 'Gratis'}</span>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="plg-note" className="text-sm font-extrabold text-ink">{noteNo}. Catatan Khusus Dapur</label>
                  <span className="font-display text-[11px] text-ink-3">{note.length}/{NOTE_MAX}</span>
                </div>
                <textarea id="plg-note" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} placeholder="Contoh: kuah dipisah, tanpa daun bawang, untuk anak..." className="input mt-2 resize-none text-[13px]" />
              </div>
            </div>

            {/* Kolom kanan: jumlah porsi, rincian, format tiket dapur, total */}
            <aside className="min-w-0 space-y-3 rounded-xl border border-line-soft bg-panel/70 p-3.5">
              <div>
                <p className="label">Jumlah Porsi</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <QtyControl qty={qty} onChange={(n) => setQty(Math.max(1, Math.min(maxQty, n)))} max={maxQty} />
                  <span className="text-[11px] text-ink-3">Stok {menu.stock} porsi</span>
                </div>
              </div>
              <div className="border-t border-line-soft pt-3">
                <p className="label">Rincian Kalkulasi</p>
                <div className="mt-2 space-y-1 text-xs">
                  <div className="flex justify-between gap-2 text-ink-2"><span>{rupiah(menu.price)} × {qty} porsi</span><span className="font-display">{rupiah(menu.price * qty)}</span></div>
                  {mods.map((m, i) => (
                    <div key={i} className="flex justify-between gap-2 text-[11px] text-ink-2"><span className="min-w-0 truncate">{m.label}{m.price > 0 ? ` (+${rupiah(m.price)})` : ''} × {qty}</span><span className="shrink-0 font-display">{m.price > 0 ? rupiah(m.price * qty) : 'Rp 0'}</span></div>
                  ))}
                  <div className="flex justify-between border-t border-line-soft pt-1.5 text-ink-2"><span>Subtotal</span><span className="font-display">{rupiah(subtotal)}</span></div>
                  <div className="flex justify-between text-ink-2"><span>PB1 10%</span><span className="font-display">{rupiah(pb1)}</span></div>
                  <div className="flex items-baseline justify-between pt-1 text-ink"><span className="font-display text-[11px] font-bold tracking-wide">TOTAL</span><span className="font-display text-xl font-bold text-primary">{rupiah(total)}</span></div>
                </div>
              </div>
              <div className="border-t border-line-soft pt-3">
                <p className="label">Format Tiket Dapur</p>
                <pre className="scroll-thin mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line-soft bg-white p-2.5 font-display text-[10px] leading-relaxed text-ink-2">{kitchenFormat(built, 0)}</pre>
              </div>
            </aside>
          </div>
        </div>

        {/* T1: footer sticky, selalu terlihat */}
        <div className="flex-none border-t border-line-soft bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_18px_rgba(27,28,27,0.06)] sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className={`text-[11px] font-semibold leading-snug ${canAdd ? 'text-ink-3' : 'text-process'}`} aria-live="polite">
              {canAdd ? (existing ? 'Perubahan akan memperbarui racikan di keranjang.' : 'Harga menu belum termasuk PB1 10% — PB1 dihitung di total.') : <span className="inline-flex items-start gap-1.5"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> {footerHint}</span>}
            </p>
            <button type="button" disabled={!canAdd} onClick={() => onSave(built, existing?.uid)}
              className="btn btn-primary !min-h-[52px] w-full whitespace-normal px-5 text-center text-[13px] leading-tight sm:w-auto sm:min-w-[280px]">
              {existing ? `Simpan Perubahan — ${rupiah(total)}` : `Masukkan ${qty} Porsi ke Keranjang — ${rupiah(total)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// imported lazily inside ProductDialog to keep JSX tidy
import { MOD_TEMPLATES as MODIFIER_GROUPS } from '../lib/format'

/* ====================================================================== */
/* Bantuan Kasir (PLG [TANPA DESAIN])                                      */
/* ====================================================================== */
const HELP_TYPES = [
  { type: 'Sendok/Garpu', desc: 'Sendok, garpu, atau tisu tambahan', icon: Utensils },
  { type: 'Kuah Tambahan', desc: 'Minta tambahan kuah gurih', icon: Soup },
  { type: 'Pisah Bon', desc: 'Bon dipisah untuk beberapa orang', icon: Scissors },
  { type: 'Bantuan Pembayaran', desc: 'Kendala QRIS, tunai, atau EDC', icon: QrCode },
  { type: 'Panggil Pelayan', desc: 'Pelayan datang ke meja Anda', icon: BellRing },
]

function HelpPanel({ tableId, tableCode }: { tableId: number; tableCode: string }) {
  const store = useStore()
  const online = useOnline()
  const [type, setType] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const mine: HelpCall[] = store.helpCalls.filter((c) => c.tableId === tableId).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))

  const submit = async () => {
    if (!type || sending) return
    if (!online) { toast('Tidak ada koneksi. Coba lagi setelah sinyal kembali.', 'error'); return }
    setSending(true)
    await sleep(280)
    setStore((d) => {
      const n = d.counters.help
      d.counters.help += 1
      d.helpCalls.unshift({ id: `HLP-${String(n).padStart(3, '0')}`, tableId, type, note: note.trim().slice(0, 120), createdAt: new Date().toISOString(), status: 'terkirim' })
      pushLog(d, `Pelanggan Meja ${tableCode}`, 'bantuan', `Permintaan bantuan “${type}” dari Meja ${tableCode} terkirim ke kasir.`)
    })
    setSending(false); setType(''); setNote('')
    toast('Permintaan terkirim — kasir akan menindaklanjuti.', 'success', 3200)
  }

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2">
        {HELP_TYPES.map((h) => {
          const Icon = h.icon
          const on = type === h.type
          return (
            <button key={h.type} type="button" aria-pressed={on} onClick={() => setType(h.type)}
              className={`flex min-h-[64px] items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${on ? 'border-primary bg-primary text-white' : 'border-line-soft bg-white text-ink hover:border-line hover:bg-panel'}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-white/15 text-white' : 'bg-process-soft text-process'}`}><Icon size={19} strokeWidth={1.75} /></span>
              <span className="min-w-0">
                <span className="block text-[13px] font-extrabold">{h.type}</span>
                <span className={`mt-0.5 block text-[11px] leading-snug ${on ? 'text-white/85' : 'text-ink-3'}`}>{h.desc}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-3">
        <div className="flex items-center justify-between">
          <label htmlFor="plg-help-note" className="text-[13px] font-bold text-ink">Catatan tambahan <span className="font-normal text-ink-3">(opsional)</span></label>
          <span className="font-display text-[11px] text-ink-3">{note.length}/120</span>
        </div>
        <textarea id="plg-help-note" rows={2} maxLength={120} value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder="Tulis kebutuhan Anda, misalnya: minta 2 sendok tambahan..." className="input mt-1.5 resize-none text-[13px]" />
      </div>
      <button type="button" onClick={() => { void submit() }} disabled={!type || sending || !online} className="btn btn-primary mt-3 w-full">
        {sending ? <><Loader2 size={16} className="animate-spin" /> Mengirim...</> : <><Send size={16} strokeWidth={1.75} /> Kirim Permintaan Bantuan</>}
      </button>
      {!type && <p className="mt-1.5 text-center text-[11px] text-ink-3">Pilih salah satu jenis bantuan di atas untuk mengirim.</p>}
      {!online && <p className="mt-1.5 text-center text-[11px] font-semibold text-danger">Anda sedang offline — permintaan belum bisa dikirim.</p>}

      <div className="mt-5 border-t border-line-soft pt-4">
        <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Permintaan Saya di Meja {tableCode}</h3>
        {mine.length === 0 ? (
          <p className="mt-2 rounded-xl bg-panel px-3.5 py-3 text-xs text-ink-3">Belum ada permintaan. Bantuan yang Anda kirim akan tampil di sini beserta statusnya.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {mine.map((c) => {
              const handled = c.status === 'ditangani'
              return (
                <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-line-soft bg-panel/50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-ink">{c.type}</p>
                    {c.note && <p className="mt-0.5 text-[11px] italic leading-snug text-ink-2">“{c.note}”</p>}
                    <p className="mt-1 font-display text-[10px] text-ink-3">{new Date(c.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB · {c.id}</p>
                  </div>
                  <span className={`badge shrink-0 ${handled ? 'bg-success-soft text-success-dark' : 'bg-process-soft text-process'}`}>
                    {handled ? <CheckCircle2 size={11} strokeWidth={2} /> : <Clock3 size={11} strokeWidth={2} />}
                    {handled ? 'Sedang Ditangani' : 'Terkirim'}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ====================================================================== */
/* CUSTOMER PAGE                                                           */
/* ====================================================================== */
export default function CustomerPage() {
  const params = useParams()
  const raw = params.tableId || '07'
  const n = Number(raw)
  if (!/^\d{1,2}$/.test(raw) || !Number.isInteger(n) || n < 1 || n > 12) return <NotFoundPage />
  return <CustomerTable tableId={n} />
}

function CustomerTable({ tableId }: { tableId: number }) {
  const store = useStore()
  const now = useNow(1000)
  const online = useOnline()
  const tableCode = String(tableId).padStart(2, '0')
  const [customerId] = useState(() => customerIdFor(tableId))
  const cart: CustomerCart = store.customerCarts[customerId] || EMPTY_CART

  type Tab = 'menu' | 'status' | 'help'
  const [tab, setTab] = useState<Tab>('menu')
  const [mobileCari, setMobileCari] = useState(false)
  const [search, setSearch] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [category, setCategory] = useState('Semua')
  const [taste, setTaste] = useState('Semua Rasa')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [plg, setPlg] = useState<PlgDraft | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [billOpen, setBillOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [removeUid, setRemoveUid] = useState<string | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [payStep, setPayStep] = useState<1 | 2>(1)
  const [payMethod, setPayMethod] = useState<'qris' | 'tunai' | null>(null)
  const [paySubmitting, setPaySubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const qrRef = useRef<HTMLDivElement>(null)
  const statusTopRef = useRef<HTMLDivElement>(null)

  const menus = useMemo(() => store.menus.filter((m) => m.active && !m.archived), [store.menus])
  const availableMenus = useMemo(() => menus.filter((m) => m.stock > 0), [menus])
  const outOfStockMenus = useMemo(() => menus.filter((m) => m.stock <= 0), [menus])
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    menus.forEach((m) => counts.set(m.category, (counts.get(m.category) || 0) + 1))
    return [{ name: 'Semua', count: menus.length }, ...Array.from(counts.entries()).map(([name, count]) => ({ name, count }))]
  }, [menus])
  const signature = useMemo(() => SIGNATURE_SKUS.map((sku) => menus.find((m) => m.sku === sku)).filter(Boolean) as Menu[], [menus])
  const activeKds = store.kds.filter((t) => !t.archived && t.stage !== 'selesai').length
  const estimated = 8 + activeKds * 2

  const variantAt = store.menus.find((m) => m.id === plg?.menuId)

  // Only orders placed from this customer session on this table — seeded/other visitors' orders never show here.
  const latestOrder: Transaction | null = useMemo(() => {
    const list = store.transactions.filter((t) => t.tableId === tableId && t.customerId === customerId)
    if (!list.length) return null
    const activity = (t: Transaction) => new Date(t.status === 'menunggu' ? t.createdAt : (t.verifiedAt || t.paidAt || t.createdAt)).getTime()
    return [...list].sort((a, b) => activity(b) - activity(a))[0]
  }, [store.transactions, tableId, customerId])
  const latestTicket: KdsTicket | undefined = latestOrder ? store.kds.find((k) => k.trxId === latestOrder.id) : undefined

  const q = normalize(search)
  const browsing = !!q || category !== 'Semua' || taste !== 'Semua Rasa' || availableOnly
  const filtered = useMemo(() => {
    return menus.filter((m) => {
      if (category !== 'Semua' && m.category !== category) return false
      if (taste !== 'Semua Rasa' && !m.tags.includes(taste)) return false
      if (availableOnly && m.stock <= 0) return false
      if (!q) return true
      const hay = normalize(`${m.name} ${m.sku} ${m.category} ${m.description} ${m.tags.join(' ')} ${m.bestSeller || ''}`)
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [menus, category, taste, availableOnly, q])

  const cartCount = itemsQty(cart.items)
  const qtyInCart = (menuId: string) => cart.items.filter((i) => i.menuId === menuId).reduce((a, i) => a + i.qty, 0)
  const cartTotals = useMemo(() => {
    const subtotal = itemsSubtotal(cart.items)
    const pb1 = pb1Of(subtotal)
    return { subtotal, pb1, total: subtotal + pb1 }
  }, [cart.items])
  const cartIssues = cart.items.filter((it) => {
    const m = store.menus.find((x) => x.id === it.menuId)
    return !m || !m.active || !!m.archived || m.stock < it.qty
  })
  const canCheckout = cart.items.length > 0 && cartIssues.length === 0 && online

  const mutateCart = (fn: (c: CustomerCart) => void) => {
    setStore((d) => {
      const cur: CustomerCart = d.customerCarts[customerId] || { items: [], note: '', splitBill: false, updatedAt: new Date().toISOString() }
      fn(cur)
      cur.updatedAt = new Date().toISOString()
      d.customerCarts[customerId] = cur
    })
  }

  useEffect(() => {
    if (!searchFocused) return
    const clear = () => setSearchFocused(false)
    window.addEventListener('pointerdown', clear)
    return () => window.removeEventListener('pointerdown', clear)
  }, [searchFocused])

  const scrollTop = (smooth = true) => window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' })
  const focusSearch = () => {
    setTab('menu'); setMobileCari(true); setSearchFocused(true)
    scrollTop()
    window.setTimeout(() => { searchRef.current?.focus(); searchRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, 80)
  }
  const goMenu = () => { setTab('menu'); setMobileCari(false); scrollTop() }

  const quickHelp = (type: string, title?: string) => {
    if (!online) { toast('Tidak ada koneksi. Coba lagi setelah sinyal kembali.', 'error'); return }
    setStore((d) => {
      const c = d.counters.help
      d.counters.help += 1
      d.helpCalls.unshift({ id: `HLP-${String(c).padStart(3, '0')}`, tableId, type, note: title || '', createdAt: new Date().toISOString(), status: 'terkirim' })
      pushLog(d, `Pelanggan Meja ${tableCode}`, 'bantuan', `Permintaan bantuan “${type}” dari Meja ${tableCode} terkirim ke kasir.`)
    })
    toast(type === 'Panggil Pelayan' ? 'Pelayan dipanggil — permintaan masuk ke kasir.' : 'Permintaan bantuan terkirim ke kasir.', 'success', 3000)
  }

  const openAdd = (menu: Menu) => {
    if (menu.stock <= 0) { toast(`${menu.name} sedang habis.`, 'error'); return }
    setPlg({ menuId: menu.id, item: null })
  }
  const openEdit = (item: OrderItem) => {
    const menu = store.menus.find((m) => m.id === item.menuId)
    if (!menu) { toast('Menu ini sudah tidak tersedia.', 'error'); return }
    setPlg({ menuId: menu.id, editUid: item.uid, item: structuredClone(item) })
  }

  const savePlg = (item: OrderItem, editUid?: string) => {
    const menu = store.menus.find((m) => m.id === item.menuId)
    if (!menu || menu.stock <= 0) { toast('Menu baru saja habis. Pilih menu lain.', 'error'); setPlg(null); return }
    if (editUid) {
      mutateCart((c) => {
        const idx = c.items.findIndex((i) => i.uid === editUid)
        if (idx >= 0) c.items[idx] = { ...item, uid: editUid, qty: Math.min(item.qty, menu.stock) }
      })
      toast('Racikan diperbarui di keranjang.', 'success', 2400)
    } else {
      const uid = `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
      mutateCart((c) => {
        const already = c.items.filter((i) => i.menuId === item.menuId).reduce((a, i) => a + i.qty, 0)
        const room = Math.max(0, menu.stock - already)
        if (room <= 0) return
        c.items.push({ ...item, uid, qty: Math.min(item.qty, room) })
      })
      toast(`${item.qty} porsi ${item.name} masuk keranjang.`, 'success', 2400)
    }
    setPlg(null)
  }

  const changeCartQty = (uid: string, next: number) => {
    const it = cart.items.find((i) => i.uid === uid)
    if (!it) return
    const menu = store.menus.find((m) => m.id === it.menuId)
    const max = menu?.stock ?? it.qty
    if (next > max) { toast(`Stok ${it.name} tersisa ${max} porsi.`, 'error'); return }
    if (next < 1) return
    mutateCart((c) => { const x = c.items.find((i) => i.uid === uid); if (x) x.qty = Math.min(next, max) })
  }

  const removeCartItem = (uid: string) => {
    mutateCart((c) => { c.items = c.items.filter((i) => i.uid !== uid) })
    setRemoveUid(null)
    toast('Item dihapus dari keranjang.', 'info', 2000)
  }

  const startCheckout = () => {
    if (!canCheckout) return
    setPayStep(1); setPayMethod(null); setSubmitError(null)
    setCartOpen(false); setPayOpen(true)
  }

  const closePayment = () => {
    if (paySubmitting) return
    setPayOpen(false); setSubmitError(null)
  }

  const submitOrder = async () => {
    if (paySubmitting || !payMethod) return
    setSubmitError(null)
    if (!online) { setSubmitError('Tidak ada koneksi internet. Pesanan belum terkirim — periksa koneksi lalu coba lagi.'); return }
    setPaySubmitting(true)
    await sleep(280)
    const res = placeSelfOrder({ tableId, customerId, items: cart.items, note: cart.note, splitBill: cart.splitBill, method: payMethod })
    setPaySubmitting(false)
    if (res.error || !res.trx) { setSubmitError(res.error || 'Gagal mengirim pesanan. Silakan coba lagi.'); return }
    setPayOpen(false)
    setTab('status'); setMobileCari(false)
    toast(`Pesanan ${res.trx.orderNo} terkirim — menunggu verifikasi kasir.`, 'success', 3800)
    scrollTop()
  }

  const removeTarget = removeUid ? cart.items.find((i) => i.uid === removeUid) : null

  /* ----------------------------- QR helpers ----------------------------- */
  const qrValue = (tx: Transaction) => `KEDAI KUAH KUWI SBY|${tx.orderNo}|MEJA ${tableCode}|TOTAL ${tx.total}|PB1 ${tx.pb1}`
  const qrSvgMarkup = () => qrRef.current?.querySelector('svg')?.outerHTML || ''
  const downloadQr = (tx: Transaction) => {
    const svg = qrSvgMarkup()
    if (!svg) return
    downloadFile(`QRIS-${tx.orderNo}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}`, 'image/svg+xml')
    toast('Gambar QRIS diunduh.', 'success', 2200)
  }
  const printQr = (tx: Transaction) => {
    const svg = qrSvgMarkup()
    printHtml(`<div style="max-width:380px;margin:0 auto;text-align:center">
      <div style="font-family:Georgia,serif;font-weight:700;color:#85101F;font-size:28px">Kuah Kuwi</div>
      <div style="font-size:10px;letter-spacing:2px;color:#85101F;font-weight:700">KEDAI KUAH KUWI SBY · QRIS</div>
      <h2 style="margin:14px 0 2px;font-size:16px">${tx.orderNo} · Meja ${tableCode}</h2>
      <p style="margin:0;color:#584140;font-size:11px">Scan dari aplikasi bank / e-wallet Anda</p>
      <div style="margin:14px auto;display:inline-block;padding:12px;border:1px solid #DFBFBE;border-radius:12px">${svg}</div>
      <div style="font-family:'Space Grotesk',Consolas,monospace;font-size:26px;font-weight:700;color:#85101F">${rupiah(tx.total)}</div>
      <p style="font-size:10px;color:#6E5655;margin-top:12px">Bayar sebelum 15 menit. Status diverifikasi kasir setelah dana masuk.<br/>${OUTLET.address}</p>
    </div>`)
  }

  /* ----------------------------- Render: status ----------------------------- */
  const renderQrPanel = (tx: Transaction) => {
    const expiresAt = tx.expiresAt ? new Date(tx.expiresAt).getTime() : 0
    const secondsLeft = Math.max(0, Math.floor((expiresAt - now) / 1000))
    const expired = expiresAt > 0 && secondsLeft <= 0
    return (
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 bg-primary px-4 py-3.5 text-white sm:px-5">
            <div>
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-white/75">Pembayaran QRIS</p>
              <h2 className="font-display text-base font-bold leading-tight">#{tx.orderNo} · Meja {tableCode}</h2>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-xs font-bold tabular-nums ${expired ? 'bg-white text-danger-dark' : 'bg-white/15 text-white'}`}>
              <Clock3 size={14} strokeWidth={1.75} /> {expired ? 'Kedaluwarsa' : timerStr(secondsLeft)}
            </span>
          </div>
          <div className="px-4 py-5 sm:px-5">
            <div className="mx-auto max-w-[280px] text-center">
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-primary">KEDAI KUAH KUWI SBY</p>
              <p className="mt-0.5 text-[11px] text-ink-3">QRIS Dinamis · Nominal {rupiah(tx.total)}</p>
              <div className="relative mx-auto mt-3 inline-block rounded-2xl border border-line bg-white p-3">
                <div ref={qrRef} className={expired ? 'opacity-25' : ''} aria-label="Kode QRIS pembayaran">
                  <QRCodeSVG value={qrValue(tx)} size={190} bgColor="#FFFFFF" fgColor="#600010" level="M" title={`QRIS ${tx.orderNo} Meja ${tableCode}`} />
                </div>
                {expired && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-white/60 px-3 text-center">
                    <XCircle size={26} strokeWidth={1.75} className="text-danger" />
                    <p className="mt-1 text-xs font-extrabold text-danger-dark">Kode QR Kedaluwarsa</p>
                  </div>
                )}
              </div>
              <p className="mt-3 font-display text-[28px] font-bold leading-none text-primary">{rupiah(tx.total)}</p>
              <p className="mt-1 text-[11px] text-ink-3">Subtotal {rupiah(tx.subtotal)} · PB1 10% {rupiah(tx.pb1)}</p>
            </div>

            {expired ? (
              <div className="mt-4 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-center text-xs leading-relaxed text-danger-dark">
                <p className="font-bold">Batas waktu pembayaran 15 menit sudah lewat.</p>
                <p className="mt-0.5">Buat kode QR baru untuk melanjutkan pembayaran pesanan ini.</p>
                <button type="button" onClick={() => { regenerateQr(tx.id); toast('Kode QR baru dibuat — berlaku 15 menit.', 'success', 2600) }} className="btn btn-primary mt-3 w-full"><RefreshCw size={16} strokeWidth={1.75} /> Buat Kode QR Baru</button>
              </div>
            ) : (
              <>
                <button type="button" onClick={() => { simulateQrisPaid(tx.id); toast('Pembayaran berhasil disimulasikan — menunggu verifikasi kasir.', 'success', 3200) }} className="btn btn-dark mt-4 w-full"><QrCode size={17} strokeWidth={1.75} /> [Demo] Simulasikan Pembayaran Berhasil</button>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => downloadQr(tx)} className="btn btn-secondary btn-sm"><Download size={15} strokeWidth={1.75} /> Unduh QR</button>
                  <button type="button" onClick={() => printQr(tx)} className="btn btn-secondary btn-sm"><Printer size={15} strokeWidth={1.75} /> Cetak QR</button>
                </div>
              </>
            )}
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => { switchToCashierPayment(tx.id); toast('Beralih ke Bayar di Kasir — tunjukkan pesanan ini di kasir.', 'info', 3000) }} className="btn btn-ghost btn-sm"><Banknote size={15} strokeWidth={1.75} /> Ubah ke Bayar di Kasir</button>
              <button type="button" onClick={() => quickHelp('Bantuan Pembayaran', `Butuh bantuan pembayaran QRIS untuk order ${tx.orderNo}.`)} className="btn btn-ghost btn-sm"><BellRing size={15} strokeWidth={1.75} /> Panggil Bantuan</button>
            </div>

            <ol className="mt-4 grid gap-2 border-t border-line-soft pt-4 text-[11px] leading-snug text-ink-2 sm:grid-cols-3">
              {['Buka aplikasi bank atau e-wallet, pilih menu Bayar QRIS.', 'Pindai kode QR di atas, lalu periksa nama merchant KEDAI KUAH KUWI SBY.', `Periksa nominal ${rupiah(tx.total)} lalu selesaikan pembayaran sebelum timer habis.`].map((t, i) => (
                <li key={i} className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary font-display text-[10px] font-bold text-white">{i + 1}</span><span>{t}</span></li>
              ))}
            </ol>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="card p-4">
            <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink"><span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-process-orange opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-process-orange" /></span> {expired ? 'Kode QR kedaluwarsa' : 'Menunggu Sinyal Pembayaran Bank...'}</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-3">{expired ? 'Tekan “Buat Kode QR Baru” untuk mendapatkan kode dengan masa berlaku 15 menit.' : 'Status akan berubah otomatis setelah sinyal pembayaran diterima. Kasir tetap memverifikasi dana sebelum pesanan dikirim ke dapur.'}</p>
            <dl className="mt-3 space-y-1.5 border-t border-line-soft pt-3 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-ink-3">Nomor order</dt><dd className="font-display font-bold text-ink">#{tx.orderNo}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-3">Nominal</dt><dd className="font-display font-bold text-primary">{rupiah(tx.total)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-ink-3">Sisa waktu</dt><dd className="font-display font-bold text-ink">{expired ? '00:00' : timerStr(secondsLeft)}</dd></div>
            </dl>
          </div>
          <div className="card p-4">
            <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Rincian Pesanan</h3>
            <ul className="mt-2 space-y-1.5 border-b border-line-soft pb-2.5">
              {tx.items.map((it) => (
                <li key={it.uid} className="text-xs">
                  <div className="flex justify-between gap-2"><span className="min-w-0 font-semibold text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</span><span className="shrink-0 font-display text-ink-2">{rupiah(itemSubtotal(it))}</span></div>
                  {itemModLines(it).map((l, i) => <p key={i} className="mt-0.5 text-[10px] leading-snug text-ink-3">• {l}</p>)}
                </li>
              ))}
            </ul>
            <div className="mt-2 space-y-1 text-xs text-ink-2">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-display">{rupiah(tx.subtotal)}</span></div>
              <div className="flex justify-between"><span>PB1 10%</span><span className="font-display">{rupiah(tx.pb1)}</span></div>
              <div className="flex items-baseline justify-between pt-1 text-ink"><span className="font-display text-[11px] font-bold">TOTAL</span><span className="font-display text-base font-bold text-primary">{rupiah(tx.total)}</span></div>
            </div>
          </div>
        </aside>
      </div>
    )
  }

  const renderLive = (tx: Transaction, ticket?: KdsTicket) => {
    const pending = tx.status === 'menunggu'
    let step = 0
    if (!pending) step = !ticket ? 1 : ticket.stage === 'diterima' ? 1 : ticket.stage === 'diproses' ? 2 : 3
    const steps = [
      { label: 'Menunggu Verifikasi', sub: 'Pembayaran diperiksa kasir' },
      { label: 'Diterima Dapur', sub: 'Tiket masuk antrean dapur' },
      { label: 'Dimasak', sub: 'Sedang diolah tim dapur' },
      { label: 'Siap Diantar', sub: 'Waiter mengantar ke meja' },
    ]
    const headline = pending ? 'Menunggu Verifikasi Kasir' : steps[step].label
    const stationGroups = ticket ? Array.from(new Set(ticket.items.map((i) => i.station))).map((station) => {
      const items = ticket.items.filter((i) => i.station === station)
      const done = items.filter((i) => ticket.cooked.includes(i.uid) || ticket.stage === 'selesai').length
      const state: 'waiting' | 'cooking' | 'done' = ticket.stage === 'diterima' ? 'waiting' : ticket.stage === 'diproses' ? (done === items.length ? 'done' : 'cooking') : 'done'
      return { station, items, done, state }
    }) : []

    return (
      <div ref={statusTopRef} className="space-y-4">
        <div className="card overflow-hidden">
          <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 ${pending ? 'bg-process-soft' : 'bg-success-soft'}`}>
            <div>
              <p className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-ink-2">Nomor Tiket</p>
              <p className="font-display text-2xl font-bold leading-tight text-ink">#{tx.orderNo} <span className="text-sm font-semibold text-ink-2">· Meja {tableCode}</span></p>
            </div>
            <div className="text-right">
              <span className={`badge !px-2.5 !py-1.5 !text-[11px] ${pending ? 'bg-white text-process' : 'bg-white text-success-dark'}`}>
                {pending ? <Clock3 size={13} strokeWidth={2} /> : <CheckCircle2 size={13} strokeWidth={2} />} {headline}
              </span>
              <p className="mt-1.5 flex items-center justify-end gap-1 text-[11px] text-ink-2"><Timer size={13} strokeWidth={1.75} /> Estimasi masak ± {estimated} menit</p>
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5">
            <ol className="grid gap-2 sm:grid-cols-4" aria-label="Tahapan pesanan">
              {steps.map((s, i) => {
                const done = i < step
                const current = i === step
                return (
                  <li key={s.label} className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 ${current ? 'border-primary bg-primary text-white' : done ? 'border-success/25 bg-success-soft text-success-dark' : 'border-line-soft bg-panel/60 text-ink-3'}`} aria-current={current ? 'step' : undefined}>
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold ${current ? 'bg-white text-primary' : done ? 'bg-success text-white' : 'bg-panel-4 text-ink-2'}`}>{done ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold leading-snug">{s.label}</span>
                      <span className={`mt-0.5 block text-[10px] leading-snug ${current ? 'text-white/85' : done ? 'text-success-dark/80' : 'text-ink-3'}`}>{s.sub}</span>
                    </span>
                  </li>
                )
              })}
            </ol>

            <div className={`mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${pending ? 'border-process-orange/40 bg-process-soft/70 text-process' : 'border-success/25 bg-success-soft/60 text-success-dark'}`}>
              {pending ? <Info size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />}
              <p>
                {pending
                  ? tx.method === 'qris'
                    ? 'Sinyal pembayaran QRIS sudah kami terima. Kasir sedang memverifikasi dana Anda — pesanan belum dikirim ke dapur sebelum dikonfirmasi.'
                    : 'Silakan selesaikan pembayaran di meja kasir (Tunai/EDC). Kasir akan mengonfirmasi pesanan Anda; status akan berubah otomatis setelahnya.'
                  : tx.method === 'qris'
                    ? `Pembayaran QRIS ${rupiah(tx.total)} sudah lunas dan diverifikasi kasir.`
                    : `Pembayaran tunai ${rupiah(tx.total)} sudah lunas dan diverifikasi kasir.`}
              </p>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              {pending ? (
                <>
                  <button type="button" onClick={() => { toast('Status diperbarui otomatis secara live.', 'info', 2200); document.getElementById('status-progress')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} className="btn btn-primary btn-sm"><RefreshCw size={15} strokeWidth={1.75} /> Pantau Status</button>
                  <button type="button" onClick={() => setBillOpen(true)} className="btn btn-secondary btn-sm"><ReceiptText size={15} strokeWidth={1.75} /> Lihat Struk</button>
                  <button type="button" onClick={() => { setTab('menu'); scrollTop() }} className="btn btn-secondary btn-sm"><Plus size={15} strokeWidth={1.75} /> Pesan Menu Tambahan</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => quickHelp('Panggil Pelayan')} className="btn btn-primary btn-sm"><BellRing size={15} strokeWidth={1.75} /> Panggil Waiter</button>
                  <button type="button" onClick={() => setBillOpen(true)} className="btn btn-secondary btn-sm"><ReceiptText size={15} strokeWidth={1.75} /> Lihat Struk</button>
                  <button type="button" onClick={() => { setTab('menu'); scrollTop() }} className="btn btn-secondary btn-sm"><Plus size={15} strokeWidth={1.75} /> Tambah Pesanan</button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_270px]">
          <section id="status-progress" className="card p-4 sm:p-5">
            <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Progres Dapur per Stasiun</h3>
            {pending ? (
              <div className="mt-3 rounded-xl border border-dashed border-line bg-panel/50 px-4 py-5 text-center">
                <Clock3 size={22} strokeWidth={1.75} className="mx-auto text-ink-3" />
                <p className="mt-2 text-sm font-bold text-ink-2">Menunggu verifikasi kasir</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-3">Progres per stasiun (Wok &amp; Kuah, Mie &amp; Chili, Fryer, Bar) akan muncul dan tercentang otomatis setelah kasir mengonfirmasi pembayaran.</p>
              </div>
            ) : (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {stationGroups.map((g) => (
                  <div key={g.station} className={`rounded-xl border px-3.5 py-3 ${g.state === 'done' ? 'border-success/25 bg-success-soft/50' : g.state === 'cooking' ? 'border-process-orange/40 bg-process-soft/50' : 'border-line-soft bg-panel/40'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-[13px] font-bold text-ink">{g.station}</p>
                      <span className={`badge ${g.state === 'done' ? 'bg-success-soft text-success-dark' : g.state === 'cooking' ? 'bg-process-soft text-process' : 'bg-panel-2 text-ink-3'}`}>
                        {g.state === 'done' ? <><CheckCircle2 size={11} strokeWidth={2} /> {ticket?.stage === 'selesai' ? 'Selesai' : 'Selesai Dimasak'}</> : g.state === 'cooking' ? <><CookingPot size={11} strokeWidth={2} /> Sedang Dimasak {g.done}/{g.items.length}</> : <><Clock3 size={11} strokeWidth={2} /> Menunggu</>}
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {g.items.map((it) => {
                        const cooked = ticket?.cooked.includes(it.uid) || ticket?.stage === 'selesai'
                        return (
                          <li key={it.uid} className="flex items-start gap-1.5 text-xs text-ink-2">
                            <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${cooked ? 'bg-success text-white' : 'border border-line bg-white'}`}>{cooked && <Check size={10} strokeWidth={3} />}</span>
                            <span><span className="font-display font-bold text-primary">{it.qty}×</span> {it.name}</span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="card p-4">
            <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Rincian Pesanan</h3>
            <ul className="mt-2.5 space-y-2 border-b border-line-soft pb-3">
              {tx.items.map((it) => (
                <li key={it.uid} className="text-xs">
                  <div className="flex justify-between gap-2"><span className="min-w-0 font-semibold text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</span><span className="shrink-0 font-display text-ink-2">{rupiah(itemSubtotal(it))}</span></div>
                  {itemModLines(it).map((l, i) => <p key={i} className="mt-0.5 text-[10px] leading-snug text-ink-3">• {l}</p>)}
                </li>
              ))}
            </ul>
            <div className="mt-2.5 space-y-1 text-xs text-ink-2">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-display">{rupiah(tx.subtotal)}</span></div>
              <div className="flex justify-between"><span>PB1 10%</span><span className="font-display">{rupiah(tx.pb1)}</span></div>
              <div className="flex items-baseline justify-between pt-1 text-ink"><span className="font-display text-[11px] font-bold">TOTAL</span><span className="font-display text-lg font-bold text-primary">{rupiah(tx.total)}</span></div>
            </div>
            <div className="mt-2.5 space-y-0.5 border-t border-line-soft pt-2.5 text-[11px] text-ink-3">
              <p>Metode: <span className="font-bold text-ink-2">{tx.method === 'qris' ? 'QRIS Dinamis' : 'Bayar di Kasir (Tunai/EDC)'}</span></p>
              {tx.splitBill && <p>Butuh Pisah Bon: <span className="font-bold text-ink-2">Ya</span></p>}
              {tx.note && <p>Catatan Meja: <span className="italic text-ink-2">“{tx.note}”</span></p>}
            </div>
          </aside>
        </div>
      </div>
    )
  }

  const renderRejected = (tx: Transaction) => (
    <div className="card overflow-hidden">
      <div className="flex flex-col items-center px-4 py-6 text-center sm:px-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-soft text-danger"><XCircle size={34} strokeWidth={1.75} /></div>
        <h2 className="mt-3 text-xl font-extrabold text-ink">Pesanan Ditolak Kasir</h2>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-2">Maaf, pesanan <span className="font-display font-bold text-ink">#{tx.orderNo}</span> ({rupiah(tx.total)}) belum dapat kami proses.</p>
        <div className="mt-4 w-full max-w-md rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-left text-xs leading-relaxed text-danger-dark">
          <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em]">Alasan penolakan</p>
          <p className="mt-1 text-sm font-bold">{tx.rejectReason || 'Pembayaran belum dapat diverifikasi'}</p>
          <p className="mt-1.5">{tx.rejectMessage || 'Silakan hubungi kasir untuk informasi lebih lanjut.'}</p>
          {tx.verifiedBy && <p className="mt-1.5 text-[10px] opacity-80">Diperiksa oleh {tx.verifiedBy} · {tx.verifiedAt ? new Date(tx.verifiedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''} WIB</p>}
        </div>
        <div className="mt-4 grid w-full max-w-md gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => { retryPayment(tx.id, 'qris'); toast('Kode QR baru dibuat — silakan bayar ulang via QRIS.', 'success', 3000) }} className="btn btn-primary"><QrCode size={16} strokeWidth={1.75} /> Bayar Ulang via QRIS</button>
          <button type="button" onClick={() => { retryPayment(tx.id, 'tunai'); toast('Pesanan dialihkan ke Bayar di Kasir.', 'info', 3000) }} className="btn btn-secondary"><Banknote size={16} strokeWidth={1.75} /> Bayar di Kasir</button>
        </div>
        <button type="button" onClick={() => { setTab('menu'); scrollTop() }} className="btn btn-ghost btn-sm mt-1">Pesan Menu Tambahan</button>
      </div>
    </div>
  )

  /* ----------------------------- Render: keranjang ----------------------------- */
  const renderCartScroll = () => {
    if (cart.items.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-panel text-ink-3"><ShoppingBag size={30} strokeWidth={1.75} /></div>
          <h3 className="mt-3 text-base font-extrabold text-ink">Keranjang masih kosong</h3>
          <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-ink-3">Yuk pilih mie kuah, camilan, atau minuman segar dari katalog Kedai Kuah Kuwi.</p>
          <button type="button" onClick={() => { setCartOpen(false); goMenu() }} className="btn btn-secondary btn-sm mt-4">Lihat Menu</button>
        </div>
      )
    }
    return (
      <>
        <ul>
          {cart.items.map((it) => {
            const bad = cartIssues.some((x) => x.uid === it.uid)
            const m = store.menus.find((x) => x.id === it.menuId)
            return (
              <li key={it.uid} className={`border-b border-line-soft py-3.5 last:border-0 ${bad ? '-mx-4 bg-danger-soft/50 px-4' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-extrabold leading-snug text-ink">{it.name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-3">{it.qty} × {rupiah(itemUnit(it))} / porsi</p>
                  </div>
                  <p className="shrink-0 font-display text-sm font-bold text-ink">{rupiah(itemSubtotal(it))}</p>
                </div>
                {itemModLines(it).length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {itemModLines(it).map((line, i) => <span key={i} className={`badge max-w-full truncate ${line.startsWith('Catatan') ? 'bg-process-soft text-process' : 'bg-panel-2 text-ink-2'}`} title={line}>{line}</span>)}
                  </div>
                )}
                {bad && <p className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold leading-snug text-danger"><AlertCircle size={13} className="mt-px shrink-0" /> Stok tidak mencukupi (tersisa {m?.stock ?? 0} porsi). Kurangi jumlah atau hapus item ini.</p>}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <QtyControl qty={it.qty} size="sm" max={Math.max(it.qty, m?.stock ?? 0)} onChange={(next) => changeCartQty(it.uid, next)} />
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(it)} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-primary hover:bg-panel"><Pencil size={13} strokeWidth={1.75} /> Ubah Racikan</button>
                    <button type="button" onClick={() => setRemoveUid(it.uid)} aria-label={`Hapus ${it.name} dari keranjang`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-3 hover:bg-danger-soft hover:text-danger"><Trash2 size={15} strokeWidth={1.75} /></button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        <div className="border-t border-line-soft pt-3.5">
          <div className="flex items-center justify-between">
            <label htmlFor="plg-cart-note" className="text-[13px] font-extrabold text-ink">Catatan Meja</label>
            <span className="font-display text-[11px] text-ink-3">{cart.note.length}/{NOTE_MAX}</span>
          </div>
          <textarea id="plg-cart-note" rows={2} maxLength={NOTE_MAX} value={cart.note} onChange={(e) => mutateCart((c) => { c.note = e.target.value.slice(0, NOTE_MAX) })} placeholder="Contoh: ambil piring kecil, tanpa sambal untuk anak..." className="input mt-1.5 resize-none text-[13px]" />
        </div>

        <div className="border-t border-line-soft pt-3.5">
          <button type="button" role="switch" aria-checked={cart.splitBill} onClick={() => mutateCart((c) => { c.splitBill = !c.splitBill })} className="flex w-full items-center justify-between gap-3 rounded-xl border border-line-soft bg-panel/40 px-3.5 py-3 text-left">
            <span className="flex min-w-0 items-center gap-2.5">
              <Scissors size={17} strokeWidth={1.75} className="shrink-0 text-primary" />
              <span>
                <span className="block text-[13px] font-extrabold text-ink">Butuh Pisah Bon?</span>
                <span className="block text-[11px] text-ink-3">Bon dipisah untuk tiap pelanggan di meja</span>
              </span>
            </span>
            <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${cart.splitBill ? 'bg-primary' : 'bg-panel-5'}`}>
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${cart.splitBill ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
            </span>
          </button>
        </div>

        <div className="mt-3.5 rounded-xl bg-panel px-4 py-3.5">
          <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">Ringkasan Pembayaran</h3>
          <div className="mt-2 space-y-1 text-[13px]">
            <div className="flex justify-between text-ink-2"><span>Subtotal</span><span className="font-display">{rupiah(cartTotals.subtotal)}</span></div>
            <div className="flex justify-between text-ink-2"><span>PB1 10%</span><span className="font-display">{rupiah(cartTotals.pb1)}</span></div>
            <div className="flex justify-between text-ink-2"><span>Layanan</span><span className="font-display font-bold text-success">GRATIS</span></div>
            <div className="flex items-baseline justify-between border-t border-dashed border-line pt-2 text-ink"><span className="font-display text-xs font-bold tracking-wide">TOTAL</span><span className="font-display text-[22px] font-bold leading-none text-primary">{rupiah(cartTotals.total)}</span></div>
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-snug text-ink-3"><Timer size={13} strokeWidth={1.75} className="mt-px shrink-0 text-primary" /> Estimasi masak ± {estimated} menit · {activeKds} tiket aktif di dapur saat ini.</p>
        </div>
      </>
    )
  }

  const renderCartFooter = () => (
    <>
      {cartIssues.length > 0 && (
        <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-danger-soft px-2.5 py-2 text-[11px] font-semibold leading-snug text-danger-dark"><AlertCircle size={13} className="mt-px shrink-0" /> {cartIssues.length} item stoknya tidak mencukupi. Perbaiki dulu sebelum melanjutkan pembayaran.</p>
      )}
      <button type="button" disabled={!canCheckout} onClick={startCheckout} className="btn btn-primary !min-h-[50px] w-full text-sm">
        Lanjut ke Pembayaran ({rupiah(cart.items.length ? cartTotals.total : 0)})
      </button>
      <p aria-live="polite" className={`mt-1.5 text-center text-[11px] leading-snug ${canCheckout ? 'text-ink-3' : 'font-semibold text-process'}`}>
        {cart.items.length === 0 ? 'Pilih minimal 1 menu untuk melanjutkan ke dapur.' : cartIssues.length > 0 ? 'Selesaikan peringatan stok di atas untuk melanjutkan.' : !online ? 'Anda sedang offline — pembayaran belum bisa dikirim.' : 'Pesanan masuk antrean kasir dulu, belum langsung dimasak.'}
      </p>
    </>
  )

  /* ----------------------------- Render: menu tab ----------------------------- */
  const renderCardBadge = (m: Menu) => {
    const qty = qtyInCart(m.id)
    if (qty <= 0) return null
    return <span className="badge absolute right-2 top-2 bg-primary text-white shadow-card"><ShoppingBag size={11} strokeWidth={2} /> {qty} di Keranjang</span>
  }

  const signatureAlt = (m: Menu) => availableMenus.find((x) => x.id !== m.id && x.station === m.station) || availableMenus.find((x) => x.id !== m.id)

  const renderSignatureCard = (m: Menu) => {
    const available = m.stock > 0
    const alt = signatureAlt(m)
    return (
      <article key={m.id} className={`card relative flex flex-col overflow-hidden ${!available ? 'opacity-90' : ''}`}>
        <div className="relative">
          <FoodImage src={m.photo} alt={m.name} className={`aspect-[4/3] w-full ${!available ? 'grayscale' : ''}`} />
          {m.bestSeller && available && <span className="badge absolute left-2.5 top-2.5 bg-primary text-white shadow-card">{m.bestSeller}</span>}
          {renderCardBadge(m)}
          {!available && <div className="absolute inset-0 flex items-center justify-center bg-ink/35"><span className="badge !bg-danger !px-3 !py-1 !text-xs !text-white">HABIS</span></div>}
        </div>
        <div className="flex flex-1 flex-col p-3.5">
          <h3 className="text-sm font-extrabold leading-snug text-ink">{m.name}</h3>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-3">{m.description}</p>
          <div className="mt-2.5 flex items-end justify-between gap-2">
            <div>
              <p className="font-display text-lg font-bold leading-none text-primary">{rupiah(m.price)}</p>
              <p className="mt-1 text-[10px] text-ink-3">{available ? `Stok ${m.stock}` : 'Stok habis'}</p>
            </div>
            {available ? (
              <button type="button" onClick={() => openAdd(m)} className="btn btn-primary btn-sm !min-h-[40px]"><Plus size={15} strokeWidth={2.25} /> Tambah</button>
            ) : (
              <button type="button" disabled className="btn btn-secondary btn-sm !min-h-[40px]"><X size={14} strokeWidth={2} /> Stok Habis</button>
            )}
          </div>
          {!available && alt && (
            <button type="button" onClick={() => openAdd(alt)} className="mt-2.5 flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-primary/40 bg-process-soft/40 px-2.5 text-[11px] font-bold text-primary hover:bg-process-soft">
              <SparkleIcon /> Saran alternatif: {alt.name} · {rupiah(alt.price)}
            </button>
          )}
        </div>
      </article>
    )
  }

  const renderCatalogRow = (m: Menu) => {
    const available = m.stock > 0
    const alt = signatureAlt(m)
    return (
      <article key={m.id} className={`card relative flex overflow-hidden ${!available ? 'opacity-90' : ''}`}>
        <div className="relative w-[104px] shrink-0 sm:w-[132px]">
          <FoodImage src={m.photo} alt={m.name} className={`h-full min-h-[140px] w-full ${!available ? 'grayscale' : ''}`} />
          {!available && <div className="absolute inset-0 flex items-center justify-center bg-ink/35"><span className="badge !bg-danger !px-2 !py-0.5 !text-[10px] !text-white">HABIS</span></div>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {m.bestSeller && available && <span className="badge bg-primary text-white">{m.bestSeller}</span>}
            {m.tags.slice(0, 2).map((t) => <span key={t} className="badge bg-panel-2 text-ink-2">{t}</span>)}
            {qtyInCart(m.id) > 0 && <span className="badge bg-primary text-white"><ShoppingBag size={11} strokeWidth={2} /> {qtyInCart(m.id)} di Keranjang</span>}
          </div>
          <h3 className="mt-1.5 text-[13px] font-extrabold leading-snug text-ink sm:text-sm">{m.name}</h3>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-3">{m.description}</p>
          <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2.5">
            <div>
              <p className="font-display text-base font-bold leading-none text-primary sm:text-lg">{rupiah(m.price)}</p>
              <p className={`mt-1 text-[10px] ${available ? 'text-ink-3' : 'font-semibold text-danger'}`}>{available ? `Stok ${m.stock} porsi` : 'Stok habis'}</p>
            </div>
            {available ? (
              <button type="button" onClick={() => openAdd(m)} className="btn btn-primary btn-sm !min-h-[38px]"><Plus size={14} strokeWidth={2.25} /> Tambah</button>
            ) : (
              <button type="button" disabled className="btn btn-secondary btn-sm !min-h-[38px]"><X size={13} strokeWidth={2} /> Stok Habis</button>
            )}
          </div>
          {!available && alt && (
            <button type="button" onClick={() => openAdd(alt)} className="mt-2 flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-dashed border-primary/40 bg-process-soft/40 px-2 text-[11px] font-bold text-primary hover:bg-process-soft">
              <SparkleIcon /> Saran alternatif: {alt.name} · {rupiah(alt.price)}
            </button>
          )}
        </div>
      </article>
    )
  }

  const renderMenuTab = () => (
    <div>
      {/* Mobile table card */}
      <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl border border-line-soft bg-white px-3.5 py-3 shadow-card lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-process-soft text-primary"><Table2 size={19} strokeWidth={1.75} /></span>
          <div className="min-w-0">
            <p className="font-display text-[13px] font-bold text-ink">MEJA {tableCode} · DINE-IN</p>
            <p className="truncate text-[11px] text-ink-3">Kedai Kuah Kuwi Surabaya · 11.00–20.00</p>
          </div>
        </div>
        {latestOrder && (
          <button type="button" onClick={() => { setTab('status'); scrollTop() }} className="btn btn-secondary btn-sm !min-h-[36px] shrink-0 !px-2.5 !text-[11px]">Status</button>
        )}
      </div>

      <div className="px-4 sm:px-6">
        {!browsing && (
          <section className="relative mt-3 overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-primary-dark px-5 py-6 text-white sm:mt-4 sm:px-7 sm:py-7" aria-label="Sambutan">
            <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full bg-white/5" />
            <div aria-hidden className="pointer-events-none absolute -bottom-16 right-20 h-40 w-40 rounded-full border border-white/10" />
            <div className="relative flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-process-soft">Kedai Kuah Kuwi Surabaya</p>
                <h1 className="mt-1.5 text-[24px] font-extrabold leading-[1.12] tracking-tight sm:text-[32px]">Sugeng Rawuh di Kedai Kuah Kuwi Surabaya!</h1>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-white/85 sm:text-[13px]">Mie Jebew pedas manis, bakmi kuah gurih, gyoza hangat, lan ombenan seger — pesen langsung saka meja, matur nuwun!</p>
                <button type="button" onClick={() => document.getElementById('signature')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="btn btn-secondary btn-sm mt-4 !border-white !bg-white !text-primary hover:!bg-process-soft">
                  Lihat Menu Andalan <ChevronRight size={15} strokeWidth={2} />
                </button>
              </div>
              <div className="hidden shrink-0 sm:block">
                <div className="h-32 w-32 rotate-3 overflow-hidden rounded-2xl border-4 border-white/20 shadow-lift lg:h-36 lg:w-36">
                  <FoodImage src="/food/mie.jpg" alt="Mie kuah andalan Kedai Kuah Kuwi" className="h-full w-full" />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Search + Filter Rasa */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1" onFocus={() => setSearchFocused(true)}>
            <Search size={17} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              ref={searchRef} id="plg-search" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setMobileCari(true) }}
              placeholder="Cari menu, rasa, atau bahan..." aria-label="Cari menu" autoComplete="off"
              className="input !min-h-[46px] pl-10 pr-10 text-sm"
            />
            {search && <button type="button" onClick={() => setSearch('')} aria-label="Bersihkan pencarian" className="icon-btn absolute right-1.5 top-1/2 h-8 w-8 -translate-y-1/2"><X size={15} strokeWidth={1.75} /></button>}
            {searchFocused && !search.trim() && (
              <div className="absolute inset-x-0 top-[calc(100%+6px)] z-30 rounded-xl border border-line-soft bg-white p-3 shadow-lift" onPointerDown={(e) => e.stopPropagation()}>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Pencarian Populer</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {POPULAR_SEARCHES.map((p) => (
                    <button key={p} type="button" onClick={() => { setSearch(p); setSearchFocused(false); searchRef.current?.blur() }} className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-line-soft bg-panel px-3 text-xs font-semibold text-ink-2 hover:border-primary hover:text-primary"><Search size={12} strokeWidth={1.75} /> {p}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="plg-taste" className="sr-only">Filter Rasa</label>
            <div className="relative flex-1 sm:w-[170px] sm:flex-none">
              <Utensils size={15} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <select id="plg-taste" value={taste} onChange={(e) => setTaste(e.target.value)} className="input !min-h-[46px] w-full appearance-none !py-2 pl-9 pr-8 text-xs font-bold">
                {TASTES.map((t) => <option key={t} value={t}>{t === 'Semua Rasa' ? 'Filter Rasa: Semua' : `Rasa ${t}`}</option>)}
              </select>
              <ChevronRight size={14} strokeWidth={1.75} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-ink-3" />
            </div>
          </div>
        </div>

        {searchFocused && !search.trim() && <div className="h-0" />}

        {/* Kategori sticky (PLG-02) */}
        <div className="sticky top-[52px] z-20 -mx-4 mt-3 border-b border-line-soft/70 bg-bg/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:top-[64px]">
          <div className="scroll-thin flex gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Kategori menu">
            {categories.map((c) => (
              <button key={c.name} type="button" role="tab" aria-selected={category === c.name} onClick={() => { setCategory(c.name); if (c.name !== 'Semua') scrollTop(false) }}
                className={`pill-tab shrink-0 border ${category === c.name ? 'border-primary bg-primary text-white' : 'border-line-soft bg-white text-ink-2 hover:border-line hover:bg-panel'}`}>
                {c.name} <span className={`rounded-full px-1.5 py-px font-display text-[10px] ${category === c.name ? 'bg-white/20 text-white' : 'bg-panel-2 text-ink-3'}`}>{c.count}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {!browsing && (
        <div className="px-4 sm:px-6">
          {/* Stok habis banner PLG-08 */}
          {outOfStockMenus.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-process-orange/40 bg-process-soft/70 px-3.5 py-3 text-process">
              <Info size={17} strokeWidth={1.75} className="shrink-0" />
              <p className="min-w-[180px] flex-1 text-xs leading-relaxed"><span className="font-bold">{outOfStockMenus.length} menu sedang habis hari ini:</span> {outOfStockMenus.map((m) => m.name).join(', ')}. Menu habis tidak bisa dipesan.</p>
              <button type="button" aria-pressed={availableOnly} onClick={() => setAvailableOnly(true)} className="btn btn-secondary btn-sm !min-h-[38px] !border-process-orange/60 !text-process"><Check size={14} strokeWidth={2} /> Hanya Tampilkan Yang Tersedia</button>
            </div>
          )}
        </div>
      )}

      {browsing ? (
        <div className="px-4 pb-4 pt-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink">{q ? `Hasil pencarian untuk “${search.trim()}”` : taste !== 'Semua Rasa' ? `Menu rasa ${taste.toLowerCase()}` : category !== 'Semua' ? category : 'Menu Tersedia'}</h2>
              <p className="mt-0.5 text-[11px] text-ink-3">{filtered.length} menu ditemukan{availableOnly ? ' · hanya yang tersedia' : ''}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {availableOnly && <button type="button" onClick={() => setAvailableOnly(false)} aria-pressed="true" className="chip !border-primary/20 !bg-primary !text-white"><Check size={12} strokeWidth={2.5} /> Hanya Tersedia ×</button>}
              {(q || category !== 'Semua' || taste !== 'Semua Rasa' || availableOnly) && (
                <button type="button" onClick={() => { setSearch(''); setCategory('Semua'); setTaste('Semua Rasa'); setAvailableOnly(false); setSearchFocused(false) }} className="btn btn-ghost btn-sm !min-h-[34px]"><RefreshCw size={13} strokeWidth={1.75} /> Reset Filter</button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card mt-4 p-6 text-center sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><SearchX size={26} strokeWidth={1.75} /></div>
              <h3 className="mt-3 text-base font-extrabold text-ink">Belum ada menu yang cocok</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-3">{availableOnly ? 'Semua menu pada filter ini sedang habis. Coba tampilkan menu lain.' : 'Coba kata kunci lain atau pilih rekomendasi menu andalan berikut.'}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => { setSearch(''); setCategory('Semua'); setTaste('Semua Rasa'); setAvailableOnly(false) }} className="btn btn-secondary btn-sm">Lihat Semua Menu</button>
                {availableOnly && <button type="button" onClick={() => setAvailableOnly(false)} className="btn btn-ghost btn-sm">Tampilkan Menu Habis</button>}
              </div>
              {availableMenus.length > 0 && (
                <div className="mx-auto mt-5 grid max-w-2xl gap-2.5 text-left sm:grid-cols-3">
                  {availableMenus.slice(0, 3).map((m) => (
                    <button key={m.id} type="button" onClick={() => openAdd(m)} className="flex items-center gap-2.5 rounded-xl border border-line-soft bg-panel/40 p-2.5 text-left transition-colors hover:border-primary hover:bg-white">
                      <FoodImage src={m.photo} alt={m.name} className="h-12 w-12 shrink-0 rounded-lg" />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-ink">{m.name}</span>
                        <span className="mt-0.5 block font-display text-[11px] font-bold text-primary">{rupiah(m.price)}</span>
                        <span className="mt-0.5 block text-[10px] font-semibold text-primary">+ Tambah</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {filtered.map((m) => renderCatalogRow(m))}
              </div>
              {filtered.some((m) => m.stock <= 0) && !availableOnly && (
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-3"><Info size={13} strokeWidth={1.75} /> Kartu abu-abu bertanda HABIS tidak dapat dipesan. Gunakan saran alternatif yang tersedia.</p>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="px-4 pb-4 sm:px-6">
          <section id="signature" className="scroll-mt-32 pt-5">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">Signature Terlaris</h2>
                <p className="mt-0.5 text-xs text-ink-3">Tiga menu andalan yang paling dicari di Kedai Kuah Kuwi.</p>
              </div>
              <span className="badge bg-primary text-white">Paling Dicari</span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {signature.map((m) => renderSignatureCard(m))}
            </div>
          </section>

          <section className="mt-6">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">Katalog Menu</h2>
                <p className="mt-0.5 text-xs text-ink-3">Semua menu Kedai Kuah Kuwi · harga belum termasuk PB1 10%.</p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {filtered.map((m) => renderCatalogRow(m))}
            </div>
          </section>
        </div>
      )}
    </div>
  )

  const desktopTab = (key: Tab, label: string, icon: typeof Search, withBadge?: boolean) => {
    const Icon = icon
    return (
      <button type="button" onClick={() => { setTab(key); setMobileCari(false); if (key !== 'menu') scrollTop() }} aria-current={tab === key ? 'page' : undefined}
        className={`relative inline-flex h-[64px] items-center gap-1.5 border-b-2 px-3 text-[13px] font-bold transition-colors ${tab === key ? 'border-primary text-primary' : 'border-transparent text-ink-2 hover:text-ink'}`}>
        <Icon size={15} strokeWidth={1.75} /> {label}
        {withBadge && latestOrder && <span className={`h-1.5 w-1.5 rounded-full ${tab === key ? 'bg-primary' : 'bg-process-orange'}`} />}
      </button>
    )
  }

  const billTx = latestOrder
  const lastQty = cartCount

  return (
    <div className="min-h-[100dvh] bg-bg pb-32 lg:pb-0">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-line-soft bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[52px] max-w-[1560px] items-center gap-3 px-4 sm:h-[64px] sm:px-6">
          <button type="button" onClick={() => { goMenu() }} className="flex items-center gap-2" aria-label="Kedai Kuah Kuwi — ke katalog">
            <Logo className="h-9 w-auto sm:h-10" />
          </button>
          <span className="badge hidden bg-process-soft text-process sm:inline-flex">KIOSK</span>
          <span className="hidden items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 font-display text-[11px] font-bold text-white lg:inline-flex"><MapPin size={13} strokeWidth={1.75} /> MEJA {tableCode} (DINE-IN)</span>
          <nav aria-label="Navigasi pelanggan" className="mx-auto hidden h-[64px] items-center lg:flex">
            {desktopTab('menu', 'Katalog Menu', UtensilsCrossed)}
            {desktopTab('status', 'Status Pesanan', ReceiptText, true)}
            {desktopTab('help', 'Bantuan Kasir', Bell)}
          </nav>
          <div className="ml-auto flex items-center gap-1.5 lg:gap-2">
            <span id="demo-dock-slot" className="flex items-center" />
            <button type="button" onClick={() => quickHelp('Panggil Pelayan')} className="btn btn-ghost btn-sm hidden !min-h-[40px] lg:inline-flex"><BellRing size={16} strokeWidth={1.75} /> Panggil Pelayan</button>
            <button type="button" onClick={() => setBillOpen(true)} className="btn btn-secondary btn-sm hidden !min-h-[40px] lg:inline-flex"><ReceiptText size={16} strokeWidth={1.75} /> Tagihan Meja</button>
            <button type="button" onClick={() => setHelpOpen(true)} aria-label="Bantuan Kasir" className="icon-btn relative border border-line-soft lg:hidden"><Bell size={18} strokeWidth={1.75} /><span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary font-display text-[9px] font-bold text-white">?</span></button>
            <span className="rounded-full bg-primary px-2.5 py-1 font-display text-[10px] font-bold text-white lg:hidden">Meja {tableCode}</span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1560px] lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6 lg:px-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <main className="min-w-0 lg:py-1">
          {tab === 'menu' && renderMenuTab()}
          {tab === 'status' && (
            <div className="px-4 pt-4 sm:px-6">
              <div className="mb-3 hidden items-center justify-between gap-2 lg:flex">
                <div><h1 className="text-lg font-extrabold tracking-tight text-ink">Status Pesanan</h1><p className="mt-0.5 text-xs text-ink-3">Meja {tableCode} · diperbarui otomatis secara live.</p></div>
              </div>
              {!latestOrder ? (
                <div className="card p-8 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-panel text-ink-3"><ReceiptText size={30} strokeWidth={1.75} /></div>
                  <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada pesanan di Meja {tableCode}</h2>
                  <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-ink-2">Pilih menu andalan, atur racikannya, lalu kirim pesanan. Status pesanan akan tampil di sini.</p>
                  <button type="button" onClick={() => { goMenu() }} className="btn btn-primary mt-4"><UtensilsCrossed size={16} strokeWidth={1.75} /> Lihat Menu</button>
                </div>
              ) : latestOrder.status === 'menunggu' && latestOrder.method === 'qris' && !latestOrder.paymentClaimed ? (
                renderQrPanel(latestOrder)
              ) : latestOrder.status === 'ditolak' ? (
                renderRejected(latestOrder)
              ) : (
                renderLive(latestOrder, latestTicket)
              )}
            </div>
          )}
          {tab === 'help' && (
            <div className="px-4 pt-4 pb-4 sm:px-6">
              <div className="mb-3">
                <h1 className="text-lg font-extrabold tracking-tight text-ink">Bantuan Kasir</h1>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-3">Butuh sendok, kuah tambahan, atau bantuan pembayaran? Pilih jenis bantuan, kasir akan menindaklanjuti.</p>
              </div>
              <div className="card p-4 sm:p-5"><HelpPanel tableId={tableId} tableCode={tableCode} /></div>
            </div>
          )}
        </main>

        {/* Desktop keranjang sticky kanan */}
        <aside className="hidden lg:block lg:sticky lg:top-[80px] lg:py-4 xl:py-6" aria-label="Keranjang saya">
          <div className="card flex max-h-[calc(100dvh-112px)] flex-col overflow-hidden">
            <div className="flex flex-none items-center justify-between gap-2 border-b border-line-soft px-4 py-3.5">
              <h2 className="flex items-center gap-2 font-display text-[15px] font-bold tracking-[0.02em] text-ink"><ShoppingBag size={18} strokeWidth={1.75} className="text-primary" /> Keranjang Saya</h2>
              <span className={`badge ${cartCount > 0 ? 'bg-primary text-white' : 'bg-panel-2 text-ink-3'}`}>{cartCount} item</span>
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4">{renderCartScroll()}</div>
            <div className="flex-none border-t border-line-soft bg-white px-4 pb-4 pt-3">{renderCartFooter()}</div>
          </div>
        </aside>
      </div>

      {/* Mobile: cart bar di atas bottom nav */}
      {tab === 'menu' && cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30 px-3 lg:hidden">
          <button type="button" onClick={() => setCartOpen(true)} className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-primary-dark px-4 py-2.5 text-white shadow-lift">
            <span className="flex items-center gap-2 text-xs font-bold"><span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white/15 px-1.5 font-display">{cartCount}</span> item di keranjang</span>
            <span className="flex items-center gap-1 font-display text-sm font-bold">Lihat Keranjang · {rupiah(cartTotals.total)} <ChevronRight size={15} strokeWidth={2} /></span>
          </button>
        </div>
      )}

      {/* Mobile bottom nav */}
      <nav aria-label="Navigasi bawah pelanggan" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line-soft bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[
          { key: 'menu', label: 'Menu', icon: UtensilsCrossed, active: tab === 'menu' && !mobileCari, onClick: () => { goMenu() } },
          { key: 'search', label: 'Cari', icon: Search, active: tab === 'menu' && mobileCari, onClick: focusSearch },
          { key: 'order', label: 'Pesanan', icon: ShoppingBag, active: tab === 'status' || cartOpen, onClick: () => { if (lastQty > 0) setCartOpen(true); else if (latestOrder) { setTab('status'); setMobileCari(false); scrollTop() } else setCartOpen(true) } },
          { key: 'bill', label: 'Tagihan', icon: ReceiptText, active: billOpen, onClick: () => setBillOpen(true) },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button key={item.key} type="button" onClick={item.onClick} aria-current={item.active ? 'page' : undefined} className={`relative flex min-h-[62px] flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${item.active ? 'text-primary' : 'text-ink-3 hover:text-ink'}`}>
              {item.active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
              <span className="relative">
                <Icon size={20} strokeWidth={1.75} />
                {item.key === 'order' && lastQty > 0 && <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-display text-[9px] font-bold text-white">{lastQty}</span>}
              </span>
              {item.label}
            </button>
          )
        })}
      </nav>

      {/* Mobile: cart sheet */}
      <div className="lg:hidden">
        <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title={`Keranjang Saya · Meja ${tableCode}`} subtitle={`${cartCount} item · harga belum termasuk PB1 10%`} maxWidth="sm:max-w-lg"
          footer={<div>{renderCartFooter()}</div>}>
          <div className="px-5 py-4">{renderCartScroll()}</div>
        </Sheet>
      </div>

      {/* Mobile: help sheet */}
      <div className="lg:hidden">
        <Sheet open={helpOpen} onClose={() => setHelpOpen(false)} title="Bantuan Kasir" subtitle={`Meja ${tableCode} · pilih bantuan yang Anda butuhkan`} maxWidth="sm:max-w-lg">
          <div className="px-5 py-4"><HelpPanel tableId={tableId} tableCode={tableCode} /></div>
        </Sheet>
      </div>

      {/* Product dialog PLG-05/06 */}
      {plg && variantAt && <ProductDialog key={`${plg.menuId}-${plg.editUid || 'new'}`} menu={variantAt} existing={plg.item} onClose={() => setPlg(null)} onSave={savePlg} />}

      {/* PLG-10 hapus item */}
      <Modal open={!!removeUid} onClose={() => setRemoveUid(null)} title="Hapus item dari keranjang?" size="sm"
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setRemoveUid(null)} className="btn btn-secondary">Batal</button>
            <button type="button" onClick={() => removeUid && removeCartItem(removeUid)} className="btn btn-danger"><Trash2 size={15} strokeWidth={1.75} /> Hapus Item</button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-2">{removeTarget ? <>Hapus <span className="font-bold text-ink">{removeTarget.qty}× {removeTarget.name}</span> ({rupiah(itemSubtotal(removeTarget))}) dari keranjang?</> : 'Item ini akan dihapus dari keranjang.'}</p>
      </Modal>

      {/* PLG-12/13/14 payment dialog */}
      <Sheet
        open={payOpen} onClose={closePayment} maxWidth="sm:max-w-lg"
        title="Pembayaran" subtitle={`Meja ${tableCode} · ${cartCount} item · ${rupiah(cartTotals.total)}`}
        footer={
          payStep === 1 ? (
            <div className="grid grid-cols-[1fr_1.5fr] gap-2.5">
              <button type="button" onClick={() => { setPayOpen(false); if (window.innerWidth < 1024) setCartOpen(true) }} className="btn btn-secondary">Kembali</button>
              <button type="button" disabled={!payMethod} onClick={() => setPayStep(2)} className="btn btn-primary">Lanjut ke Konfirmasi <ChevronRight size={16} strokeWidth={2} /></button>
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_1.7fr] gap-2.5">
              <button type="button" disabled={paySubmitting} onClick={() => { setPayStep(1); setSubmitError(null) }} className="btn btn-secondary">Ubah Metode</button>
              <button type="button" disabled={paySubmitting || !payMethod} onClick={() => { void submitOrder() }} className="btn btn-primary !min-h-[48px]">
                {paySubmitting ? <><Loader2 size={16} className="animate-spin" /> Mengirim...</> : submitError ? <><RefreshCw size={16} strokeWidth={1.75} /> Coba Kirim Lagi</> : <><Send size={16} strokeWidth={1.75} /> Kirim Pesanan ke Kasir</>}
              </button>
            </div>
          )
        }
      >
        <div className="px-5 py-4">
          <ol className="flex items-center gap-1.5 text-[11px] font-bold" aria-label="Langkah pembayaran">
            {[
              { n: 1, label: 'Keranjang', state: 'done' },
              { n: 2, label: 'Pilih Pembayaran', state: payStep === 1 ? 'current' : 'done' },
              { n: 3, label: 'Konfirmasi & Masak', state: payStep === 2 ? 'current' : 'todo' },
            ].map((s, i) => (
              <li key={s.n} className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-display text-[11px] font-bold ${s.state === 'current' ? 'bg-primary text-white' : s.state === 'done' ? 'bg-success text-white' : 'bg-panel-4 text-ink-3'}`}>{s.state === 'done' ? <Check size={12} strokeWidth={3} /> : s.n}</span>
                <span className={`truncate ${s.state === 'todo' ? 'text-ink-3' : 'text-ink'}`}>{s.label}</span>
                {i < 2 && <ChevronRight size={13} strokeWidth={1.75} className="ml-auto shrink-0 text-ink-3" />}
              </li>
            ))}
          </ol>

          {payStep === 1 ? (
            <div className="mt-4">
              <h3 className="text-sm font-extrabold text-ink">Pilih Metode Pembayaran</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-3">Kedua metode masuk antrean kasir untuk diverifikasi. Pesanan belum otomatis langsung dimasak.</p>
              <div className="mt-3 space-y-2.5">
                {[
                  { key: 'qris' as const, title: 'QRIS Dinamis', icon: QrCode, desc: 'Tampilkan kode QR untuk dibayar dari aplikasi bank atau e-wallet. Kasir memverifikasi dana masuk sebelum pesanan dikirim ke dapur.', tag: 'Disarankan · tanpa uang tunai' },
                  { key: 'tunai' as const, title: 'Bayar di Kasir (Tunai / EDC)', icon: Banknote, desc: 'Bayar langsung di meja kasir. Pesanan tetap menunggu antrean verifikasi kasir sebelum masuk dapur.', tag: 'Cocok bila membayar tunai' },
                ].map((m) => {
                  const Icon = m.icon
                  const on = payMethod === m.key
                  return (
                    <button key={m.key} type="button" onClick={() => setPayMethod(m.key)} aria-pressed={on}
                      className={`flex w-full items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors ${on ? 'border-primary bg-process-soft/40' : 'border-line-soft bg-white hover:border-line hover:bg-panel/50'}`}>
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-primary text-white' : 'bg-panel-2 text-ink-2'}`}><Icon size={22} strokeWidth={1.75} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-ink">{m.title}</span>
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-primary bg-primary text-white' : 'border-line'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                        </span>
                        <span className="mt-0.5 block text-[11px] font-bold text-primary">{m.tag}</span>
                        <span className="mt-1 block text-xs leading-relaxed text-ink-2">{m.desc}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-panel px-3.5 py-3 text-[11px] leading-relaxed text-ink-2">
                <Info size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-primary" />
                <span>Total tagihan <span className="font-display font-bold text-ink">{rupiah(cartTotals.total)}</span> (Subtotal {rupiah(cartTotals.subtotal)} + PB1 10% {rupiah(cartTotals.pb1)}). Harga menu belum termasuk PB1.</span>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <h3 className="text-sm font-extrabold text-ink">Konfirmasi Pesanan &amp; Metode</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-3">Periksa kembali pesanan Anda sebelum dikirim ke antrean kasir.</p>
              <div className="mt-3 rounded-xl border border-line-soft">
                <ul className="divide-y divide-line-soft px-3.5">
                  {cart.items.map((it) => (
                    <li key={it.uid} className="py-2.5">
                      <div className="flex justify-between gap-2 text-[13px]"><span className="min-w-0 font-bold text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</span><span className="shrink-0 font-display font-bold text-ink">{rupiah(itemSubtotal(it))}</span></div>
                      {itemModLines(it).map((l, i) => <p key={i} className="mt-0.5 text-[11px] leading-snug text-ink-3">• {l}</p>)}
                    </li>
                  ))}
                </ul>
                <div className="space-y-1 border-t border-line-soft bg-panel/50 px-3.5 py-3 text-xs text-ink-2">
                  <div className="flex justify-between"><span>Subtotal</span><span className="font-display">{rupiah(cartTotals.subtotal)}</span></div>
                  <div className="flex justify-between"><span>PB1 10%</span><span className="font-display">{rupiah(cartTotals.pb1)}</span></div>
                  <div className="flex justify-between"><span>Layanan</span><span className="font-display font-bold text-success">GRATIS</span></div>
                  <div className="flex items-baseline justify-between text-ink"><span className="font-display text-[11px] font-bold">TOTAL</span><span className="font-display text-lg font-bold text-primary">{rupiah(cartTotals.total)}</span></div>
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-panel px-3.5 py-2.5"><span className="text-ink-3">Meja</span><span className="font-bold text-ink">Meja {tableCode} · Dine-In</span></div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-panel px-3.5 py-2.5"><span className="text-ink-3">Metode pembayaran</span><span className="font-bold text-ink">{payMethod === 'qris' ? 'QRIS Dinamis' : 'Bayar di Kasir (Tunai/EDC)'}</span></div>
                {cart.note.trim() && <div className="flex items-start justify-between gap-2 rounded-xl bg-panel px-3.5 py-2.5"><span className="shrink-0 text-ink-3">Catatan Meja</span><span className="text-right font-semibold italic text-ink-2">“{cart.note.trim()}”</span></div>}
                {cart.splitBill && <div className="flex items-center justify-between gap-2 rounded-xl bg-panel px-3.5 py-2.5"><span className="text-ink-3">Pisah Bon</span><span className="font-bold text-ink">Ya, minta bon dipisah</span></div>}
              </div>
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-process-orange/40 bg-process-soft/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-process"><Info size={15} strokeWidth={1.75} className="mt-px shrink-0" /> Setelah dikirim, status awal pesanan adalah <span className="font-bold">Menunggu Verifikasi Kasir</span>. {payMethod === 'qris' ? 'Kode QRIS 15 menit akan tampil di langkah berikutnya.' : 'Silakan lanjutkan pembayaran di meja kasir.'}</p>
              {submitError && (
                <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-danger-dark">
                  <AlertCircle size={16} strokeWidth={1.75} className="mt-px shrink-0" /> <span>{submitError}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </Sheet>

      {/* PLG-16 sheet bon / tagihan */}
      <Sheet
        open={billOpen} onClose={() => setBillOpen(false)} title={`Tagihan Meja ${tableCode}`}
        subtitle={billTx ? `Order #${billTx.orderNo} · ${belumLunasLabel(billTx)}` : 'Belum ada tagihan'} maxWidth="sm:max-w-lg"
        footer={billTx ? (
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => { downloadFile(`Struk-${billTx.orderNo}.txt`, receiptPlainText(billTx)); toast('Struk disimpan ke perangkat.', 'success', 2400) }} className="btn btn-secondary btn-sm !min-h-[52px] flex-col gap-1 !px-2 !py-2 text-center text-[11px] leading-tight"><Download size={17} strokeWidth={1.75} /> Simpan Struk</button>
            <button type="button" onClick={() => { window.open(`https://wa.me/?text=${encodeURIComponent(receiptPlainText(billTx))}`, '_blank', 'noopener,noreferrer'); toast('Membuka WhatsApp untuk mengirim struk...', 'info', 2400) }} className="btn btn-secondary btn-sm !min-h-[52px] flex-col gap-1 !px-2 !py-2 text-center text-[11px] leading-tight"><MessageCircle size={17} strokeWidth={1.75} /> Kirim ke WhatsApp</button>
            <button type="button" onClick={() => { printReceipt(billTx); toast('Menyiapkan struk untuk dicetak...', 'info', 2000) }} className="btn btn-primary btn-sm !min-h-[52px] flex-col gap-1 !px-2 !py-2 text-center text-[11px] leading-tight"><Printer size={17} strokeWidth={1.75} /> Cetak</button>
          </div>
        ) : undefined}
      >
        {billTx ? (
          <div className="px-5 py-4">
            <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${billTx.status === 'lunas' ? 'border-success/25 bg-success-soft text-success-dark' : billTx.status === 'ditolak' ? 'border-danger/25 bg-danger-soft text-danger-dark' : 'border-process-orange/40 bg-process-soft/70 text-process'}`}>
              {billTx.status === 'lunas' ? <CheckCircle2 size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" /> : billTx.status === 'ditolak' ? <XCircle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" /> : <Clock3 size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />}
              <div>
                <p className="font-bold">{billTx.status === 'lunas' ? 'LUNAS' : billTx.status === 'ditolak' ? 'DITOLAK' : 'BELUM LUNAS'}</p>
                <p className="mt-0.5">{billTx.status === 'lunas' ? `Sudah dibayar via ${billTx.method === 'qris' ? 'QRIS' : 'Tunai'} dan diverifikasi kasir.` : billTx.status === 'ditolak' ? `Pesanan ditolak: ${billTx.rejectReason || 'lihat status pesanan'}.` : billTx.method === 'qris' ? 'Selesaikan pembayaran QRIS agar pesanan diproses.' : 'Bayar di meja kasir (Tunai/EDC).'}</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-line-soft">
              <ul className="divide-y divide-line-soft px-3.5">
                {billTx.items.map((it) => (
                  <li key={it.uid} className="py-2.5">
                    <div className="flex justify-between gap-2 text-[13px]"><span className="min-w-0 font-bold text-ink"><span className="font-display text-primary">{it.qty}×</span> {it.name}</span><span className="shrink-0 font-display font-bold text-ink">{rupiah(itemSubtotal(it))}</span></div>
                    {itemModLines(it).map((l, i) => <p key={i} className="mt-0.5 text-[11px] leading-snug text-ink-3">• {l}</p>)}
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-line-soft bg-panel/50 px-3.5 py-3 text-xs text-ink-2">
                <div className="flex justify-between"><span>Subtotal</span><span className="font-display">{rupiah(billTx.subtotal)}</span></div>
                <div className="flex justify-between"><span>PB1 10%</span><span className="font-display">{rupiah(billTx.pb1)}</span></div>
                <div className="flex items-baseline justify-between text-ink"><span className="font-display text-[11px] font-bold">TOTAL</span><span className="font-display text-xl font-bold text-primary">{rupiah(billTx.total)}</span></div>
              </div>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-ink-3">{OUTLET.name} · {OUTLET.hours}<br />{OUTLET.address}</p>
            <p className="mt-1 text-center text-[11px] text-ink-3">Matur Nuwun Sanget!</p>
          </div>
        ) : (
          <div className="px-5 py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><ReceiptText size={26} strokeWidth={1.75} /></div>
            <h3 className="mt-3 text-base font-extrabold text-ink">Belum ada tagihan di Meja {tableCode}</h3>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-3">Tagihan akan muncul setelah Anda mengirim pesanan ke kasir.</p>
            <button type="button" onClick={() => { setBillOpen(false); goMenu() }} className="btn btn-primary btn-sm mt-4"><UtensilsCrossed size={15} strokeWidth={1.75} /> Lihat Menu</button>
          </div>
        )}
      </Sheet>
    </div>
  )
}

function SparkleIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />
    </svg>
  )
}

function belumLunasLabel(tx: Transaction) {
  if (tx.status === 'lunas') return `LUNAS · ${tx.method === 'qris' ? 'QRIS' : 'Tunai'}`
  if (tx.status === 'ditolak') return 'DITOLAK'
  return tx.method === 'qris' && !tx.paymentClaimed ? 'Menunggu Pembayaran QRIS' : 'BELUM LUNAS · Menunggu Verifikasi Kasir'
}
