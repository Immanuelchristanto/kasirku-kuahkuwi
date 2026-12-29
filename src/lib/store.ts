import { useSyncExternalStore } from 'react'
import type { Employee, KdsStage, KdsTicket, LogType, OrderItem, StoreState, Transaction } from './types'
import { STORE_VERSION, createSeed } from '../data/seed'
import { itemDefault, itemsSubtotal, pb1Of, todayKey } from './format'
import { toast } from './toast'

export const STORAGE_KEY = 'kasirku_kuahkuwi_state_v1'
export const CHANNEL_NAME = 'kasirku_kuahkuwi_sync'

function persist(s: StoreState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    return true
  } catch (e) {
    console.error('Gagal menyimpan state KASIRKU', e)
    return false
  }
}

function load(): StoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoreState
      if (parsed?.meta?.version === STORE_VERSION && parsed?.meta?.seedDay === todayKey()) return parsed
    }
  } catch (e) {
    console.error('Gagal membaca state KASIRKU', e)
  }
  const fresh = createSeed()
  persist(fresh)
  return fresh
}

let state: StoreState = load()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

let bc: BroadcastChannel | null = null
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    bc = new BroadcastChannel(CHANNEL_NAME)
    bc.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { type?: string; state?: StoreState }
      if (msg?.type === 'state' && msg.state?.meta?.version === STORE_VERSION) {
        state = msg.state
        emit()
      }
    }
  } catch {
    bc = null
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const next = JSON.parse(e.newValue) as StoreState
        if (next?.meta?.version === STORE_VERSION && next.meta.updatedAt !== state.meta.updatedAt) {
          state = next
          emit()
        }
      } catch { /* ignore malformed cross-tab payload */ }
    }
  })
}

let version = 0
function emitChange() {
  version += 1
  emit()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
const getSnapshot = () => state

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
export function getStore() {
  return state
}
export function getStoreVersion() {
  return version
}

/** Atomic-ish update: clone, mutate draft, persist, broadcast to other tabs. */
export function setStore(mutator: (draft: StoreState) => void): boolean {
  const draft = structuredClone(state)
  mutator(draft)
  draft.meta = { ...draft.meta, updatedAt: new Date().toISOString() }
  if (!persist(draft)) {
    toast('Penyimpanan lokal penuh. Perubahan tidak tersimpan — coba hapus foto menu yang terlalu besar.', 'error', 5000)
    return false
  }
  state = draft
  emitChange()
  try { bc?.postMessage({ type: 'state', state: draft }) } catch (e) { console.warn('Broadcast gagal', e) }
  return true
}

export function resetDemo(): StoreState {
  const fresh = createSeed()
  persist(fresh)
  state = fresh
  emitChange()
  try { bc?.postMessage({ type: 'state', state: fresh }) } catch { /* ignore */ }
  return fresh
}

// ---------------- helpers ----------------

export function pushLog(draft: StoreState, actor: string, type: LogType, message: string) {
  draft.counters.log += 1
  draft.logs.unshift({
    id: `LOG-${draft.counters.log}`, at: new Date().toISOString(), actor, type, message,
  })
  if (draft.logs.length > 300) draft.logs.length = 300
}

export function nextOrderNo(draft: StoreState) {
  const n = draft.counters.order
  draft.counters.order += 1
  return `T-${n}`
}
function nextTrxId(draft: StoreState) {
  const n = draft.counters.trx
  draft.counters.trx += 1
  return `TRX-${n}`
}
export function nextStaffId(draft: StoreState) {
  const n = draft.counters.staff
  draft.counters.staff += 1
  return `STF-${String(n).padStart(3, '0')}`
}
export function nextHelpId(draft: StoreState) {
  const n = draft.counters.help
  draft.counters.help += 1
  return `HLP-${String(n).padStart(3, '0')}`
}
export function nextSKU(draft: StoreState) {
  const max = draft.menus.reduce((acc, m) => {
    const n = parseInt(m.sku.replace(/\D/g, ''), 10)
    return Number.isFinite(n) && n > acc ? n : acc
  }, 0)
  return `MN-${String(max + 1).padStart(3, '0')}`
}

export function isMenuAvailable(m: { active: boolean; archived?: boolean; stock: number }) {
  return !!m.active && !m.archived && m.stock > 0
}

function validateStock(draft: StoreState, items: OrderItem[]) {
  for (const it of items) {
    const m = draft.menus.find((x) => x.id === it.menuId)
    if (!m || !m.active || m.archived) throw new Error(`${it.name} sudah tidak tersedia. Silakan hapus dari keranjang.`)
    if (m.stock < it.qty) throw new Error(`Stok ${it.name} tersisa ${m.stock} porsi. Kurangi jumlah terlebih dahulu.`)
  }
}

function decreaseStock(draft: StoreState, items: OrderItem[], actor: string) {
  items.forEach((it) => {
    const m = draft.menus.find((x) => x.id === it.menuId)
    if (!m) return
    const before = m.stock
    m.stock = Math.max(0, m.stock - it.qty)
    if (before > 0 && m.stock === 0) {
      pushLog(draft, actor, 'stok', `Stok ${m.name} (${m.sku}) habis — menu dikunci di Kasir & Pelanggan.`)
    }
  })
}

function createKdsTicket(draft: StoreState, tx: Transaction, paymentLabel: string, note?: string): KdsTicket {
  const ticket: KdsTicket = {
    id: `KDS-${draft.counters.ticket}`,
    trxId: tx.id, orderNo: tx.orderNo, tableId: tx.tableId,
    counterLabel: tx.tableId ? undefined : 'KASIR #1',
    channel: tx.channel, orderType: tx.orderType, paymentLabel,
    items: structuredClone(tx.items), note: note ?? tx.note, stage: 'diterima',
    createdAt: new Date().toISOString(), cooked: [], archived: false,
  }
  draft.counters.ticket += 1
  draft.kds.unshift(ticket)
  return ticket
}

// ---------------- self-order (Pelanggan) ----------------

export function placeSelfOrder(input: { tableId: number; customerId: string; items: OrderItem[]; note: string; splitBill: boolean; method: 'qris' | 'tunai' }): { trx?: Transaction; error?: string } {
  let created: Transaction | undefined
  let error: string | undefined
  setStore((d) => {
    try {
      if (!input.items.length) throw new Error('Keranjang masih kosong.')
      if (!Number.isInteger(input.tableId) || input.tableId < 1 || input.tableId > 12) throw new Error('Nomor meja tidak valid. Scan ulang QR meja Anda.')
      validateStock(d, input.items)
      const now = Date.now()
      const subtotal = itemsSubtotal(input.items)
      const pb1 = pb1Of(subtotal)
      const total = subtotal + pb1
      const id = nextTrxId(d)
      const trx: Transaction = {
        id, orderNo: nextOrderNo(d), dateKey: todayKey(), createdAt: new Date(now).toISOString(),
        tableId: input.tableId, channel: 'self_order', orderType: 'dine-in', method: input.method,
        cashierName: '', items: structuredClone(input.items), subtotal, pb1, total, status: 'menunggu',
        note: input.note.trim() || undefined, splitBill: input.splitBill, paymentClaimed: input.method === 'tunai',
        expiresAt: input.method === 'qris' ? new Date(now + 15 * 60000).toISOString() : undefined,
        customerId: input.customerId,
      }
      d.transactions.push(trx)
      delete d.customerCarts[input.customerId]
      pushLog(d, 'Pelanggan Meja ' + String(input.tableId).padStart(2, '0'), 'verifikasi',
        `${input.method === 'qris' ? 'Pesanan QRIS' : 'Pesanan Bayar di Kasir'} ${trx.orderNo} • Rp ${new Intl.NumberFormat('id-ID').format(total)} masuk antrean verifikasi kasir.`)
      created = structuredClone(trx)
    } catch (e) {
      error = (e as Error).message
    }
  })
  return { trx: created, error }
}

export function simulateQrisPaid(trxId: string) {
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (tx && tx.status === 'menunggu') tx.paymentClaimed = true
  })
}

export function regenerateQr(trxId: string) {
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (tx && tx.status === 'menunggu') {
      tx.paymentClaimed = false
      tx.expiresAt = new Date(Date.now() + 15 * 60000).toISOString()
      tx.method = 'qris'
    }
  })
}

export function switchToCashierPayment(trxId: string) {
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (tx && tx.status === 'menunggu') {
      tx.method = 'tunai'
      tx.paymentClaimed = true
      tx.expiresAt = undefined
      tx.bankId = undefined
      pushLog(d, 'Pelanggan', 'verifikasi', `${tx.orderNo} beralih ke Bayar di Kasir.`)
    }
  })
}

export function retryPayment(trxId: string, method: 'qris' | 'tunai') {
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (!tx || tx.status !== 'ditolak') return
    const now = Date.now()
    tx.status = 'menunggu'
    tx.method = method
    tx.paymentClaimed = method === 'tunai'
    tx.expiresAt = method === 'qris' ? new Date(now + 15 * 60000).toISOString() : undefined
    tx.createdAt = new Date(now).toISOString()
    tx.dateKey = todayKey()
    tx.paidAt = undefined
    tx.verifiedAt = undefined
    tx.verifiedBy = undefined
    tx.rejectReason = undefined
    tx.rejectMessage = undefined
    tx.bankId = undefined
    pushLog(d, 'Pelanggan', 'verifikasi', `${tx.orderNo} mencoba bayar ulang via ${method === 'qris' ? 'QRIS' : 'Bayar di Kasir'}.`)
  })
}

// ---------------- Kasir verifikasi ----------------

export function confirmVerification(trxId: string, cashier: Employee): { ticketId?: string; error?: string } {
  let ticketId: string | undefined
  let error: string | undefined
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (!tx || tx.status !== 'menunggu') { error = 'Pesanan sudah tidak ada di antrean verifikasi.'; return }
    try { validateStock(d, tx.items) } catch (e) { error = (e as Error).message; return }
    const now = new Date().toISOString()
    decreaseStock(d, tx.items, cashier.name)
    tx.status = 'lunas'
    tx.paidAt = now
    tx.verifiedAt = now
    tx.verifiedBy = cashier.name
    tx.cashierId = cashier.id
    tx.cashierName = cashier.name
    tx.received = tx.method === 'tunai' ? tx.total : undefined
    tx.change = tx.method === 'tunai' ? 0 : undefined
    if (tx.method === 'qris' && !tx.bankId) tx.bankId = `QRIS-${todayKey().replace(/-/g, '')}-${tx.orderNo.replace(/\D/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`
    const ticket = createKdsTicket(d, tx, tx.method === 'qris' ? 'QRIS LUNAS' : 'TUNAI LUNAS')
    ticketId = ticket.id
    const label = tx.tableId ? `Meja ${String(tx.tableId).padStart(2, '0')}` : tx.orderNo
    pushLog(d, cashier.name, 'verifikasi', `${tx.method === 'qris' ? 'QRIS' : 'Tunai'} ${label} ${tx.orderNo} Rp ${new Intl.NumberFormat('id-ID').format(tx.total)} dikonfirmasi — tiket dikirim ke Dapur.`)
    pushLog(d, cashier.name, 'transaksi', `Transaksi ${tx.orderNo} lunas via ${tx.method === 'qris' ? 'QRIS' : 'Tunai'} • Rp ${new Intl.NumberFormat('id-ID').format(tx.total)}.`)
  })
  return { ticketId, error }
}

export function rejectVerification(trxId: string, reason: string, message: string, cashier: Employee): { error?: string } {
  let error: string | undefined
  setStore((d) => {
    const tx = d.transactions.find((t) => t.id === trxId)
    if (!tx || tx.status !== 'menunggu') { error = 'Pesanan sudah tidak ada di antrean verifikasi.'; return }
    tx.status = 'ditolak'
    tx.rejectReason = reason
    tx.rejectMessage = message.trim() || `Pembayaran ditolak: ${reason}.`
    tx.verifiedAt = new Date().toISOString()
    tx.verifiedBy = cashier.name
    tx.cashierId = cashier.id
    pushLog(d, cashier.name, 'verifikasi', `${tx.orderNo} ditolak — alasan: ${reason}.`)
  })
  return { error }
}

// ---------------- Kasir transaksi ----------------

export function createPosTransaction(input: {
  cashier: Employee
  items: OrderItem[]
  orderType: 'dine-in' | 'bungkus'
  tableId: number
  method: 'qris' | 'tunai'
  received?: number
  note?: string
}): { trx?: Transaction; error?: string } {
  let created: Transaction | undefined
  let error: string | undefined
  setStore((d) => {
    try {
      if (!input.items.length) throw new Error('Keranjang masih kosong.')
      if (input.orderType === 'dine-in' && (!Number.isInteger(input.tableId) || input.tableId < 1 || input.tableId > 99)) throw new Error('Nomor meja wajib diisi (angka 1–99).')
      validateStock(d, input.items)
      const now = Date.now()
      const subtotal = itemsSubtotal(input.items)
      const pb1 = pb1Of(subtotal)
      const total = subtotal + pb1
      if (input.method === 'tunai' && (input.received || 0) < total) throw new Error('Uang yang diterima kurang dari total tagihan.')
      const id = nextTrxId(d)
      const channel = input.orderType === 'bungkus' ? 'bungkus' : 'kasir'
      const tx: Transaction = {
        id, orderNo: nextOrderNo(d), dateKey: todayKey(), createdAt: new Date(now).toISOString(), paidAt: new Date(now).toISOString(),
        tableId: input.orderType === 'bungkus' ? null : input.tableId, channel, orderType: input.orderType, method: input.method,
        cashierId: input.cashier.id, cashierName: input.cashier.name, items: structuredClone(input.items),
        subtotal, pb1, total, status: 'lunas',
        received: input.method === 'tunai' ? input.received : undefined,
        change: input.method === 'tunai' ? (input.received || 0) - total : 0,
        bankId: input.method === 'qris' ? `QRIS-${todayKey().replace(/-/g, '')}-${String(d.counters.order + 1)}-${Math.floor(1000 + Math.random() * 9000)}` : undefined,
        note: input.note?.trim() || undefined,
        verifiedAt: new Date(now).toISOString(), verifiedBy: input.cashier.name,
      }
      decreaseStock(d, tx.items, input.cashier.name)
      d.transactions.push(tx)
      createKdsTicket(d, tx, input.method === 'qris' ? 'QRIS LUNAS' : 'TUNAI LUNAS')
      d.posCart.items = []
      pushLog(d, input.cashier.name, 'transaksi', `Transaksi ${tx.orderNo} (${channel === 'bungkus' ? 'Bungkus' : 'Dine-In Meja ' + String(input.tableId).padStart(2, '0')}) • ${input.method === 'qris' ? 'QRIS' : 'Tunai'} • Rp ${new Intl.NumberFormat('id-ID').format(total)} tersimpan, tiket dikirim ke Dapur.`)
      created = structuredClone(tx)
    } catch (e) {
      error = (e as Error).message
    }
  })
  return { trx: created, error }
}

// ---------------- Demo dock & misc ----------------

export function simulateQrisOrder(): Transaction | undefined {
  let created: Transaction | undefined
  setStore((d) => {
    const usedTables = new Set(d.transactions.filter((t) => t.status === 'menunggu').map((t) => t.tableId))
    const tableId = [6, 9, 10, 11, 1, 4, 5, 2, 8].find((t) => !usedTables.has(t)) || 6
    const mk = (sku: string, qty = 1): OrderItem | null => {
      const m = d.menus.find((x) => x.sku === sku && isMenuAvailable(x))
      return m ? { ...itemDefault(m), qty } : null
    }
    const items = [mk('MN-001'), mk('MN-014'), mk('MN-025')].filter(Boolean) as OrderItem[]
    if (!items.length) return
    const now = Date.now()
    const subtotal = itemsSubtotal(items)
    const pb1 = pb1Of(subtotal)
    const tx: Transaction = {
      id: nextTrxId(d), orderNo: nextOrderNo(d), dateKey: todayKey(), createdAt: new Date(now).toISOString(),
      tableId, channel: 'self_order', orderType: 'dine-in', method: 'qris', cashierName: '', items,
      subtotal, pb1, total: subtotal + pb1, status: 'menunggu', paymentClaimed: true,
      expiresAt: new Date(now + 15 * 60000).toISOString(),
    }
    d.transactions.push(tx)
    pushLog(d, 'Demo Dock', 'verifikasi', `Simulasi order QRIS Meja ${String(tableId).padStart(2, '0')} • ${tx.orderNo} • Rp ${new Intl.NumberFormat('id-ID').format(tx.total)} menunggu verifikasi.`)
    created = structuredClone(tx)
  })
  return created
}

export function setKdsOffline(offline: boolean) {
  setStore((d) => { d.settings.kdsOffline = offline })
}

export function updateSettings(partial: Partial<StoreState['settings']>) {
  setStore((d) => { d.settings = { ...d.settings, ...partial } })
}

export function logAction(actor: string, type: LogType, message: string) {
  setStore((d) => pushLog(d, actor, type, message))
}

/** Move a KDS ticket to a stage, with timestamps. Used for transitions and undo. */
export function moveKdsTicket(ticketId: string, to: KdsStage, actor: string) {
  setStore((d) => {
    const t = d.kds.find((x) => x.id === ticketId)
    if (!t) return
    const now = new Date().toISOString()
    const from = t.stage
    t.stage = to
    if (to === 'diproses') t.startedAt = now
    if (to === 'selesai') { t.finishedAt = now; t.cooked = Array.from(new Set([...t.cooked, ...t.items.map((i) => i.uid)])) }
    if (to === 'diterima') { t.startedAt = undefined; t.finishedAt = undefined }
    if (to === 'diproses') t.finishedAt = undefined
    if (from !== to) {
      const label = t.tableId ? `Meja ${String(t.tableId).padStart(2, '0')}` : (t.counterLabel || 'Kasir #1')
      pushLog(d, actor, 'kds', `${label} (${t.orderNo}) dipindahkan ke kolom ${to.toUpperCase()}.`)
    }
  })
}
