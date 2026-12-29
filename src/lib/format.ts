import type { Employee, KdsTicket, Menu, ModifierGroup, OrderItem, Role, Transaction } from './types'

export const pad2 = (n: number) => String(n).padStart(2, '0')

export const rupiah = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n))}`
export const numberID = (n: number) => new Intl.NumberFormat('id-ID').format(Math.round(n))
export const pb1Of = (subtotal: number) => Math.round(subtotal * 0.1)
export const marginOf = (price: number, hpp: number) => (price <= 0 ? 0 : Math.round(((price - hpp) / price) * 100))

export const itemUnit = (it: Pick<OrderItem, 'basePrice' | 'mods'>) =>
  it.basePrice + it.mods.reduce((a, m) => a + m.price, 0)
export const itemSubtotal = (it: OrderItem) => itemUnit(it) * it.qty
export const itemsSubtotal = (items: OrderItem[]) => items.reduce((a, it) => a + itemSubtotal(it), 0)
export const itemsHpp = (items: OrderItem[]) => items.reduce((a, it) => a + it.hpp * it.qty, 0)
export const itemsQty = (items: OrderItem[]) => items.reduce((a, it) => a + it.qty, 0)
export const totalsOf = (items: OrderItem[]) => {
  const subtotal = itemsSubtotal(items)
  const pb1 = pb1Of(subtotal)
  return { subtotal, pb1, total: subtotal + pb1 }
}

export const uid = (prefix = 'it') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

export function todayKey(d: Date = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
export function keyToDate(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}
export function addDaysKey(key: string, delta: number) {
  const d = keyToDate(key)
  d.setDate(d.getDate() + delta)
  return todayKey(d)
}
export function dateKeyOf(iso: string) {
  return todayKey(new Date(iso))
}
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
export function dateLong(key: string) {
  const d = keyToDate(key)
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
export function dateShort(key: string) {
  const d = keyToDate(key)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}
export function clockWIB(d: Date = new Date()) {
  // WIB = UTC+7, formatted regardless of device timezone
  const w = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000)
  return `${pad2(w.getHours())}.${pad2(w.getMinutes())}.${pad2(w.getSeconds())} WIB`
}
export function hourWIB(d: Date = new Date()) {
  const w = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000)
  return w.getHours()
}
export function timeHM(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return `${pad2(d.getHours())}.${pad2(d.getMinutes())}`
}
export function timeHMS(iso: string) {
  const d = new Date(iso)
  return `${pad2(d.getHours())}.${pad2(d.getMinutes())}.${pad2(d.getSeconds())}`
}
export function dateTimeShort(iso: string) {
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}.${pad2(d.getMinutes())}`
}
export function timerStr(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  if (m >= 60) return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}:${pad2(r)}`
  return `${pad2(m)}:${pad2(r)}`
}
export function secondsSince(iso: string, now: number = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000))
}
export function lastActiveLabel(iso: string) {
  const s = secondsSince(iso)
  if (s < 90) return 'Baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return dateTimeShort(iso)
}

export function roleHome(role: Role) {
  if (role === 'owner') return '/owner/menu'
  if (role === 'kasir') return '/kasir/transaksi'
  return '/kds'
}
export function roleLabel(emp: Pick<Employee, 'role'> | Role) {
  const r = typeof emp === 'string' ? emp : emp.role
  return r === 'owner' ? 'Owner' : r === 'kasir' ? 'Kasir' : r === 'dapur' ? 'Dapur' : 'Produksi & Bar'
}
export function tableLabel(tx: Pick<Transaction, 'tableId' | 'channel'> | Pick<KdsTicket, 'tableId' | 'channel'> | { tableId: number | null; channel?: string }, counterLabel?: string) {
  if (counterLabel) return counterLabel
  if (tx.tableId) return `Meja ${pad2(tx.tableId)}`
  if (tx.channel === 'bungkus') return 'Bungkus'
  return 'Kasir #1'
}
export function channelLabel(ch: string) {
  return ch === 'self_order' ? 'Self-Order QR' : ch === 'kasir' ? 'Kasir Onsite' : 'Bungkus'
}
export function methodLabel(m: string) {
  return m === 'qris' ? 'QRIS' : 'Tunai'
}
export function shiftOfTime(iso: string): 1 | 2 {
  const h = new Date(iso).getHours()
  return h < 15 ? 1 : 2
}
export function shiftLabel(n: 1 | 2) {
  return n === 1 ? 'Shift 1 · 11.00–15.00' : 'Shift 2 · 15.00–20.00'
}
export function currentShift(): 1 | 2 {
  return hourWIB() < 15 ? 1 : 2
}

export function itemModLines(it: OrderItem): string[] {
  const lines: string[] = []
  it.mods.forEach((m) => lines.push(`${m.groupLabel}: ${m.label}${m.price ? ` (+${rupiah(m.price)})` : ''}`))
  if (it.preference?.length) lines.push(`Preferensi: ${it.preference.join(', ')}`)
  if (it.note) lines.push(`Catatan: ${it.note}`)
  return lines
}

export function kitchenFormat(it: OrderItem, idx: number): string {
  const lines = [`${idx + 1}. ${it.qty}x ${it.name.toUpperCase()}`]
  it.mods.forEach((m) => lines.push(`   • ${m.groupLabel}: ${m.label}${m.price ? ` (+${rupiah(m.price)})` : ''}`))
  if (it.preference?.length) lines.push(`   • Preferensi: ${it.preference.join(', ')}`)
  if (it.note) lines.push(`   • Catatan: ${it.note}`)
  return lines.join('\n')
}

export const MOD_TEMPLATES: Record<string, ModifierGroup[]> = {
  sosis: [
    {
      id: 'saji', label: 'Pilih Sajian', required: true,
      options: [{ label: 'Goreng', price: 0 }, { label: 'Rebus', price: 0 }],
    },
  ],
  'gyoza-dua': [
    {
      id: 'saji', label: 'Pilih Sajian', required: true,
      options: [{ label: 'Goreng', price: 0 }, { label: 'Rebus', price: 0 }],
    },
  ],
  'gyoza-kuah': [
    {
      id: 'kuah', label: 'Pilih Kuah', required: true,
      options: [{ label: 'Ori', price: 0 }, { label: 'Pedas', price: 0 }, { label: 'Laksa', price: 0 }],
    },
  ],
}

export function groupsForMenu(menu: Pick<Menu, 'modifierTemplate'> | string | null | undefined): ModifierGroup[] {
  let tpl: string | null | undefined
  if (typeof menu === 'string' || menu == null) tpl = menu
  else tpl = menu.modifierTemplate
  return tpl && MOD_TEMPLATES[tpl] ? MOD_TEMPLATES[tpl] : []
}

export const KASIR_PREFERENCES = ['Tanpa Daun Bawang', 'Ekstra Kuah Gurih', 'Tanpa Bawang Goreng']
export const NOTE_MAX = 100

export function itemDefault(menu: Menu): OrderItem {
  const groups = groupsForMenu(menu)
  const mods = groups
    .filter((g) => g.required)
    .map((g) => ({ groupId: g.id, groupLabel: g.label, label: g.options[0].label, price: g.options[0].price }))
  return {
    uid: uid('it'), menuId: menu.id, sku: menu.sku, name: menu.name, category: menu.category,
    station: menu.station, basePrice: menu.price, hpp: menu.hpp, qty: 1, mods, preference: [], note: '',
  }
}

export function chiliLevel(it: Pick<OrderItem, 'mods'>): string | null {
  const pedas = it.mods.find((m) => /pedas/i.test(m.groupLabel) || m.label.startsWith('Lv '))
  return pedas ? pedas.label : null
}

export function paymentLabelOf(tx: Pick<Transaction, 'method' | 'status'> | Pick<KdsTicket, 'paymentLabel'>) {
  if ('paymentLabel' in tx) return tx.paymentLabel
  if (tx.status === 'menunggu') return tx.method === 'qris' ? 'MENUNGGU VERIFIKASI QRIS' : 'BAYAR DI KASIR'
  return tx.method === 'qris' ? 'QRIS LUNAS' : 'TUNAI LUNAS'
}

export function waLink(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
