import type {
  Employee, HelpCall, KdsTicket, LogEntry, Menu, OrderItem, SelectedMod, StoreState, Transaction,
} from '../lib/types'
import {
  addDaysKey, dateKeyOf, groupsForMenu, itemsSubtotal, pb1Of, todayKey,
} from '../lib/format'

export const STORE_VERSION = 5
export const CATEGORIES = ['Noodle', 'AddOns', 'Takeaway', 'Gyoza', 'Additional', 'Drink']
export const STATIONS = ['Wok & Kuah', 'Mie & Chili', 'Fryer', 'Bar'] as const

const MENU_SEED: Array<Omit<Menu, 'id' | 'active'>> = [
  // NOODLE
  { sku: 'MN-001', name: 'Mie Jebew', category: 'Noodle', station: 'Mie & Chili', price: 11000, hpp: 5000, stock: 30, description: 'Mie kering pedas manis.', bestSeller: 'Best Seller #1', tags: ['Pedas', 'Manis'], photo: '/food/jebew.jpg', modifierTemplate: null },
  { sku: 'MN-002', name: 'Mie Gurih', category: 'Noodle', station: 'Mie & Chili', price: 11000, hpp: 5000, stock: 30, description: 'Mie kering manis gurih.', tags: ['Gurih', 'Manis'], photo: '/food/noodle2.jpg', modifierTemplate: null },
  { sku: 'MN-003', name: '+ Bakar Keju', category: 'Noodle', station: 'Mie & Chili', price: 5000, hpp: 2500, stock: 25, description: 'Red cheddar slice bakar untuk mie kering.', tags: ['Gurih'], photo: '/food/bakar-keju.jpg', modifierTemplate: null },
  { sku: 'MN-004', name: 'Bakmi Polos', category: 'Noodle', station: 'Wok & Kuah', price: 10000, hpp: 4000, stock: 25, description: 'Mie kuah tanpa topping lauk.', tags: ['Gurih'], photo: '/food/bakmi-polos.jpg', modifierTemplate: null },
  { sku: 'MN-005', name: 'Bakmi Original', category: 'Noodle', station: 'Wok & Kuah', price: 14000, hpp: 6500, stock: 28, description: 'Mie kuah topping ayam & gyoza.', bestSeller: 'Best Seller #2', tags: ['Gurih'], photo: '/food/bakmi-original.jpg', modifierTemplate: null },
  { sku: 'MN-006', name: 'Bakmi Ayam Panggang', category: 'Noodle', station: 'Wok & Kuah', price: 18000, hpp: 9000, stock: 25, description: 'Mie kuah topping ayam panggang.', tags: ['Gurih'], photo: '/food/bakmi-ayam-panggang.jpg', modifierTemplate: null },
  { sku: 'MN-007', name: 'Bakmi Latte', category: 'Noodle', station: 'Wok & Kuah', price: 21000, hpp: 11000, stock: 20, description: 'Mie kuah susu topping ayam panggang.', tags: ['Gurih'], photo: '/food/bakmi-latte.jpg', modifierTemplate: null },
  { sku: 'MN-008', name: 'Bakmi Laksa', category: 'Noodle', station: 'Wok & Kuah', price: 21000, hpp: 11000, stock: 20, description: 'Mie kuah laksa topping ayam panggang.', tags: ['Gurih', 'Pedas'], photo: '/food/bakmi-laksa.jpg', modifierTemplate: null },
  // AddOns for Noodle
  { sku: 'MN-009', name: 'Sosis Jumbo Goreng/Rebus', category: 'AddOns', station: 'Fryer', price: 5000, hpp: 2500, stock: 30, description: 'Sosis jumbo, pilih goreng atau rebus.', tags: ['Gurih'], photo: '/food/sosis.jpg', modifierTemplate: 'sosis' },
  { sku: 'MN-010', name: 'Gyoza Rebus/Goreng', category: 'AddOns', station: 'Fryer', price: 3000, hpp: 1500, stock: 40, description: 'Add-on gyoza untuk noodle, pilih rebus atau goreng.', tags: ['Gurih'], photo: '/food/gyoza.jpg', modifierTemplate: 'gyoza-dua' },
  // Takeaway Options
  { sku: 'MN-011', name: 'Mie Jebew lv 1-3', category: 'Takeaway', station: 'Mie & Chili', price: 0, hpp: 0, stock: 50, description: 'Takeaway option Mie Jebew level 1–3, tanpa biaya tambahan.', tags: ['Pedas'], photo: '/food/mie-jebew-lv1.jpg', modifierTemplate: null },
  { sku: 'MN-012', name: 'Mie Jebew lv 4-6', category: 'Takeaway', station: 'Mie & Chili', price: 1000, hpp: 500, stock: 50, description: 'Takeaway option Mie Jebew level 4–6 (tambahan Rp 1.000).', tags: ['Pedas'], photo: '/food/mie-jebew-lv2.jpg', modifierTemplate: null },
  { sku: 'MN-013', name: 'Chili Oil', category: 'Takeaway', station: 'Mie & Chili', price: 3000, hpp: 1200, stock: 40, description: 'Chili oil spesial untuk pelengkap mie.', tags: ['Pedas'], photo: '/food/chili-oil.jpg', modifierTemplate: null },
  // GYOZA
  { sku: 'MN-014', name: 'Gyoza Goreng', category: 'Gyoza', station: 'Fryer', price: 14000, hpp: 6500, stock: 24, description: '5pcs + saus sambal.', bestSeller: 'Best Seller #3', tags: ['Gurih'], photo: '/food/gyoza-goreng.jpg', modifierTemplate: null },
  { sku: 'MN-015', name: 'Gyoza Panggang', category: 'Gyoza', station: 'Fryer', price: 14000, hpp: 6500, stock: 0, description: '5pcs + chili oil.', tags: ['Gurih', 'Pedas'], photo: '/food/gyoza-panggang.jpg', modifierTemplate: null },
  { sku: 'MN-016', name: 'Gyoza Pedas (goreng/rebus)', category: 'Gyoza', station: 'Fryer', price: 16000, hpp: 7500, stock: 20, description: '5pcs dengan saus pedas.', tags: ['Pedas'], photo: '/food/gyoza-pedas.jpg', modifierTemplate: 'gyoza-dua' },
  { sku: 'MN-017', name: 'Gyoza Kuah (ori/pedas/laksa)', category: 'Gyoza', station: 'Wok & Kuah', price: 16000, hpp: 7500, stock: 20, description: '5pcs dengan kuah pilihan.', tags: ['Gurih'], photo: '/food/gyoza-kuah.jpg', modifierTemplate: 'gyoza-kuah' },
  { sku: 'MN-018', name: 'Gyoza Mentai', category: 'Gyoza', station: 'Fryer', price: 16000, hpp: 8000, stock: 20, description: '5pcs + saus mentai & nori.', tags: ['Gurih'], photo: '/food/gyoza-mentai.jpg', modifierTemplate: null },
  { sku: 'MN-019', name: 'Gyoza Kuah Keju (goreng/rebus)', category: 'Gyoza', station: 'Wok & Kuah', price: 16000, hpp: 8000, stock: 20, description: '5pcs + kuah keju & parsley.', tags: ['Gurih'], photo: '/food/gyoza-kuah-keju.jpg', modifierTemplate: 'gyoza-dua' },
  { sku: 'MN-020', name: 'Gyoza Mix', category: 'Gyoza', station: 'Fryer', price: 25000, hpp: 12000, stock: 16, description: '10pcs mix panggang & goreng.', tags: ['Gurih'], photo: '/food/gyoza-mix.jpg', modifierTemplate: null },
  // ADDITIONAL
  { sku: 'MN-021', name: 'Cireng Kuah Keju', category: 'Additional', station: 'Fryer', price: 11000, hpp: 5000, stock: 24, description: 'Cireng renyah kenyal dengan kuah keju gurih.', tags: ['Gurih'], photo: '/food/cireng-kuah-keju.jpg', modifierTemplate: null },
  { sku: 'MN-022', name: 'Kentang Mentai', category: 'Additional', station: 'Fryer', price: 12000, hpp: 5500, stock: 0, description: 'Kentang goreng renyah dengan saus mentai.', tags: ['Gurih'], photo: '/food/kentang-mentai.jpg', modifierTemplate: null },
  // DRINK
  { sku: 'MN-023', name: 'Es Batu', category: 'Drink', station: 'Bar', price: 1000, hpp: 300, stock: 60, description: 'Es batu gelas, segar untuk pelengkap minuman.', tags: ['Segar'], photo: '/food/es-batu.jpg', modifierTemplate: null },
  { sku: 'MN-024', name: 'Air Mineral', category: 'Drink', station: 'Bar', price: 4000, hpp: 2000, stock: 50, description: 'Air mineral botol, dingin dan menyegarkan.', tags: ['Segar'], photo: '/food/air-mineral.jpg', modifierTemplate: null },
  { sku: 'MN-025', name: 'Jasmine Tea', category: 'Drink', station: 'Bar', price: 5000, hpp: 1800, stock: 45, description: 'Teh melati seduh segar disajikan dingin.', tags: ['Segar', 'Manis'], photo: '/food/jasmine-tea.jpg', modifierTemplate: null },
  { sku: 'MN-026', name: 'Lemon Tea', category: 'Drink', station: 'Bar', price: 7000, hpp: 2500, stock: 40, description: 'Teh dingin dengan perasan lemon segar.', tags: ['Segar', 'Manis'], photo: '/food/lemon-tea.jpg', modifierTemplate: null },
  { sku: 'MN-027', name: 'Lychee Tea', category: 'Drink', station: 'Bar', price: 7000, hpp: 2800, stock: 40, description: 'Teh dingin dengan aroma dan rasa leci.', tags: ['Segar', 'Manis'], photo: '/food/lychee-tea.jpg', modifierTemplate: null },
  { sku: 'MN-028', name: 'Matcha', category: 'Drink', station: 'Bar', price: 10000, hpp: 4500, stock: 30, description: 'Matcha latte creamy, disajikan dingin.', tags: ['Manis', 'Segar'], photo: '/food/matcha.jpg', modifierTemplate: null },
  { sku: 'MN-029', name: 'Thai Tea', category: 'Drink', station: 'Bar', price: 10000, hpp: 4500, stock: 30, description: 'Thai tea manis creamy khas Thailand.', tags: ['Manis'], photo: '/food/thai-tea.jpg', modifierTemplate: null },
]

function seedEmployees(now: number): Employee[] {
  const iso = (minAgo: number) => new Date(now - minAgo * 60000).toISOString()
  const full = { kasir: true, sensitif: true, laporan: true, template: 'Supervisor' as const }
  const none = { kasir: false, sensitif: false, laporan: false, template: 'Kustom' as const }
  return [
    { id: 'STF-001', name: 'Pemilik Kedai', role: 'owner', roleTitle: 'Owner', username: 'owner', password: 'kuahkuwi123', pin: '481210', station: 'Owner', shift: 'Semua Shift', status: 'aktif', whatsapp: '081230001001', lastActive: iso(12), access: full },
    { id: 'STF-002', name: 'Sari Handayani', role: 'kasir', roleTitle: 'Kasir', username: 'kasir', password: 'kasir123', pin: '593702', station: 'Kasir / Front', shift: 'Shift 1', status: 'aktif', whatsapp: '081230001002', lastActive: iso(2), access: { kasir: true, sensitif: false, laporan: false, template: 'Kasir Standar' } },
    { id: 'STF-003', name: 'Raka Pratama', role: 'dapur', roleTitle: 'Dapur (Wok & Kuah)', username: 'dapur', password: 'dapur123', pin: '264808', station: 'Wok & Kuah', shift: 'Shift 1', status: 'aktif', whatsapp: '081230001003', lastActive: iso(4), access: none },
    { id: 'STF-004', name: 'Dimas Saputra', role: 'dapur', roleTitle: 'Dapur (Mie & Fryer)', username: 'dapur2', password: 'dapur123', pin: '735119', station: 'Mie & Chili', shift: 'Shift 2', status: 'aktif', whatsapp: '081230001004', lastActive: iso(64), access: none },
    { id: 'STF-005', name: 'Nadia Rahma', role: 'produksi', roleTitle: 'Produksi & Bar', username: 'produksi', password: 'prod123', pin: '916424', station: 'Bar', shift: 'Shift 1', status: 'aktif', whatsapp: '081230001005', lastActive: iso(8), access: { kasir: false, sensitif: false, laporan: true, template: 'Kustom' } },
  ]
}

function makeMenus(): Menu[] {
  return MENU_SEED.map((m, i) => ({ ...m, id: `M-${String(i + 101)}`, active: true }))
}

let itemSeq = 0
function seedItem(menus: Menu[], sku: string, qty = 1, picks: Record<string, string | string[]> = {}, extra: Partial<OrderItem> = {}): OrderItem {
  const menu = menus.find((m) => m.sku === sku)
  if (!menu) throw new Error(`Menu ${sku} tidak ditemukan`)
  const groups = groupsForMenu(menu)
  const mods: SelectedMod[] = []
  groups.forEach((g) => {
    const raw = picks[g.id]
    const labels = raw === undefined ? (g.required ? [g.options[0].label] : []) : Array.isArray(raw) ? raw : [raw]
    labels.forEach((label) => {
      const opt = g.options.find((o) => o.label === label)
      if (!opt) throw new Error(`Opsi ${label} tidak ada di ${g.label}`)
      mods.push({ groupId: g.id, groupLabel: g.label, label: opt.label, price: opt.price })
    })
  })
  itemSeq += 1
  return {
    uid: `seed_${itemSeq}`, menuId: menu.id, sku: menu.sku, name: menu.name, category: menu.category, station: menu.station,
    basePrice: menu.price, hpp: menu.hpp, qty, mods, preference: [], note: '', ...extra,
  }
}

interface TxInput {
  trxNo: number
  orderNo: number
  dateKey: string
  createdAt: string
  channel: Transaction['channel']
  orderType: 'dine-in' | 'bungkus'
  method: Transaction['method']
  tableId: number | null
  items: OrderItem[]
  status?: Transaction['status']
  cashierName?: string
  paidAt?: string
  note?: string
  paymentClaimed?: boolean
  expiresAt?: string
  rejectReason?: string
  rejectMessage?: string
}

function makeTx(seededNow: number, inp: TxInput): Transaction {
  const subtotal = itemsSubtotal(inp.items)
  const pb1 = pb1Of(subtotal)
  const total = subtotal + pb1
  const status = inp.status || 'lunas'
  const isQrisPaid = inp.method === 'qris' && status === 'lunas'
  return {
    id: `TRX-${inp.trxNo}`, orderNo: `T-${inp.orderNo}`, dateKey: inp.dateKey, createdAt: inp.createdAt,
    paidAt: inp.paidAt || (status === 'lunas' ? inp.createdAt : undefined),
    tableId: inp.tableId, channel: inp.channel, orderType: inp.orderType, method: inp.method,
    cashierId: inp.channel === 'self_order' ? undefined : 'STF-002',
    cashierName: inp.cashierName || 'Sari Handayani',
    items: inp.items, subtotal, pb1, total, status,
    received: status === 'lunas' && inp.method === 'tunai' ? total : undefined,
    change: status === 'lunas' && inp.method === 'tunai' ? 0 : undefined,
    bankId: isQrisPaid ? `QRIS-${inp.dateKey.replace(/-/g, '')}-${inp.orderNo}` : undefined,
    note: inp.note, splitBill: false, paymentClaimed: inp.paymentClaimed, expiresAt: inp.expiresAt,
    rejectReason: inp.rejectReason, rejectMessage: inp.rejectMessage,
    verifiedAt: status === 'lunas' ? inp.createdAt : undefined, verifiedBy: status === 'lunas' ? 'Sari Handayani' : undefined,
  }
}

// 16 base transactions: [minutes from 11:00, channel, method, tableId, specs]
const BASE_SPECS: Array<{
  m: number; ch: Transaction['channel']; method: Transaction['method']; table: number | null
  items: Array<[string, number, Record<string, string | string[]>?]>
}> = [
  { m: 5, ch: 'self_order', method: 'qris', table: 4, items: [['MN-001', 1], ['MN-025', 1]] },
  { m: 20, ch: 'kasir', method: 'tunai', table: 2, items: [['MN-005', 1], ['MN-027', 1]] },
  { m: 35, ch: 'bungkus', method: 'tunai', table: null, items: [['MN-001', 1], ['MN-014', 1], ['MN-024', 1]] },
  { m: 48, ch: 'self_order', method: 'qris', table: 6, items: [['MN-006', 1], ['MN-026', 1]] },
  { m: 65, ch: 'self_order', method: 'qris', table: 9, items: [['MN-020', 1], ['MN-023', 1]] },
  { m: 78, ch: 'kasir', method: 'tunai', table: 5, items: [['MN-007', 1], ['MN-021', 1], ['MN-028', 1]] },
  { m: 90, ch: 'self_order', method: 'qris', table: 3, items: [['MN-002', 1], ['MN-017', 1], ['MN-026', 1]] },
  { m: 102, ch: 'bungkus', method: 'tunai', table: null, items: [['MN-008', 1], ['MN-029', 1]] },
  { m: 120, ch: 'kasir', method: 'tunai', table: 8, items: [['MN-018', 1], ['MN-016', 1], ['MN-025', 1]] },
  { m: 135, ch: 'self_order', method: 'qris', table: 11, items: [['MN-001', 2], ['MN-027', 2]] },
  { m: 150, ch: 'kasir', method: 'qris', table: 1, items: [['MN-019', 1], ['MN-029', 1]] },
  { m: 165, ch: 'self_order', method: 'qris', table: 4, items: [['MN-004', 1], ['MN-013', 1], ['MN-021', 1], ['MN-025', 1]] },
  { m: 185, ch: 'bungkus', method: 'tunai', table: null, items: [['MN-001', 1], ['MN-012', 1], ['MN-014', 1], ['MN-026', 1], ['MN-023', 1]] },
  { m: 305, ch: 'self_order', method: 'qris', table: 10, items: [['MN-006', 1], ['MN-025', 1]] },
  { m: 380, ch: 'kasir', method: 'tunai', table: 7, items: [['MN-005', 1], ['MN-010', 1], ['MN-028', 1]] },
  { m: 460, ch: 'self_order', method: 'qris', table: 2, items: [['MN-002', 1], ['MN-003', 1], ['MN-025', 1]] },
]

// Yesterday transactions (for period comparisons and "Kemarin")
const YESTERDAY_SPECS: Array<{
  h: number; mi: number; ch: Transaction['channel']; method: Transaction['method']; table: number | null
  items: Array<[string, number, Record<string, string | string[]>?]>
}> = [
  { h: 11, mi: 20, ch: 'self_order', method: 'qris', table: 3, items: [['MN-001', 1], ['MN-025', 1]] },
  { h: 12, mi: 10, ch: 'kasir', method: 'tunai', table: 5, items: [['MN-006', 1], ['MN-014', 1]] },
  { h: 13, mi: 0, ch: 'self_order', method: 'qris', table: 8, items: [['MN-017', 1], ['MN-026', 1]] },
  { h: 14, mi: 15, ch: 'bungkus', method: 'tunai', table: null, items: [['MN-005', 1], ['MN-024', 1]] },
  { h: 16, mi: 30, ch: 'kasir', method: 'tunai', table: 1, items: [['MN-002', 1], ['MN-025', 1]] },
  { h: 18, mi: 5, ch: 'self_order', method: 'qris', table: 6, items: [['MN-008', 1], ['MN-029', 1]] },
]

export function createSeed(): StoreState {
  const nowDate = new Date()
  const now = nowDate.getTime()
  const today = todayKey(nowDate)
  const yesterday = addDaysKey(today, -1)
  itemSeq = 0
  const employees = seedEmployees(now)
  const menus = makeMenus()
  const transactions: Transaction[] = []
  const kds: KdsTicket[] = []

  // ---- Base history today: spread between 11.00 and min(now - 4 min, 19.00) ----
  const open = new Date(nowDate); open.setHours(11, 0, 0, 0)
  const close = new Date(nowDate); close.setHours(19, 0, 0, 0)
  let end = new Date(Math.min(now - 4 * 60000, close.getTime()))
  let start = new Date(open.getTime())
  if (end.getTime() - start.getTime() < 90 * 60000) {
    start = new Date(Math.max(new Date(nowDate).setHours(0, 5, 0, 0), end.getTime() - 90 * 60000))
  }
  const span = Math.max(1, end.getTime() - start.getTime())
  BASE_SPECS.forEach((spec, idx) => {
    const at = new Date(start.getTime() + (spec.m / 460) * span)
    const items = spec.items.map(([sku, qty, picks]) => seedItem(menus, sku, qty, picks || {}))
    transactions.push(makeTx(now, {
      trxNo: idx + 1, orderNo: 1001 + idx, dateKey: today, createdAt: at.toISOString(),
      channel: spec.ch, orderType: spec.ch === 'bungkus' ? 'bungkus' : 'dine-in', method: spec.method,
      tableId: spec.table, items, status: 'lunas',
    }))
  })

  // ---- Live KDS seeds ----
  const pushLive = (opts: {
    trxNo: number; orderNo: number; agoSec: number; channel: Transaction['channel']; method: Transaction['method']
    tableId: number | null; items: OrderItem[]; stage: KdsTicket['stage']; startedAgo?: number; finishedAgo?: number
    note?: string; cookedAll?: boolean; counterLabel?: string; paymentLabel?: string; cashierName?: string
  }) => {
    const created = new Date(now - opts.agoSec * 1000).toISOString()
    const tx = makeTx(now, {
      trxNo: opts.trxNo, orderNo: opts.orderNo, dateKey: today, createdAt: created, channel: opts.channel,
      orderType: opts.channel === 'bungkus' ? 'bungkus' : 'dine-in', method: opts.method, tableId: opts.tableId,
      items: opts.items, status: 'lunas', note: opts.note, cashierName: opts.cashierName,
    })
    transactions.push(tx)
    const ticket: KdsTicket = {
      id: `KDS-${2000 + kds.length + 1}`, trxId: tx.id, orderNo: tx.orderNo, tableId: opts.tableId,
      counterLabel: opts.counterLabel, channel: opts.channel, orderType: tx.orderType,
      paymentLabel: opts.paymentLabel || (opts.method === 'qris' ? 'QRIS LUNAS' : 'TUNAI LUNAS'),
      items: opts.items, note: opts.note, stage: opts.stage, createdAt: created,
      startedAt: opts.startedAgo !== undefined ? new Date(now - opts.startedAgo * 1000).toISOString() : undefined,
      finishedAt: opts.finishedAgo !== undefined ? new Date(now - opts.finishedAgo * 1000).toISOString() : undefined,
      cooked: opts.cookedAll ? opts.items.map((i) => i.uid) : [], archived: false,
    }
    kds.push(ticket)
  }

  // Done: Meja 05, Meja 02, Meja 08 (katalog)
  pushLive({ trxNo: 17, orderNo: 1017, agoSec: 24 * 60, channel: 'kasir', method: 'tunai', tableId: 5, stage: 'selesai', startedAgo: 21 * 60, finishedAgo: 12 * 60, cookedAll: true,
    items: [seedItem(menus, 'MN-008', 1), seedItem(menus, 'MN-027', 1)] })
  pushLive({ trxNo: 18, orderNo: 1018, agoSec: 31 * 60, channel: 'self_order', method: 'qris', tableId: 2, stage: 'selesai', startedAgo: 27 * 60, finishedAgo: 19 * 60, cookedAll: true,
    items: [seedItem(menus, 'MN-020', 1), seedItem(menus, 'MN-026', 1)] })
  pushLive({ trxNo: 19, orderNo: 1019, agoSec: 17 * 60, channel: 'kasir', method: 'tunai', tableId: 8, stage: 'selesai', startedAgo: 15 * 60, finishedAgo: 6 * 60, cookedAll: true,
    items: [seedItem(menus, 'MN-005', 1), seedItem(menus, 'MN-029', 1)] })
  // Diproses: Meja 03, catatan saus cabai dipisah
  pushLive({ trxNo: 20, orderNo: 1020, agoSec: 11 * 60 + 20, channel: 'self_order', method: 'qris', tableId: 3, stage: 'diproses', startedAgo: 4 * 60,
    note: 'saus cabai dipisah', items: [seedItem(menus, 'MN-016', 1, { saji: 'Rebus' }), seedItem(menus, 'MN-023', 1)] })
  // Diterima: Meja 07 (pesanan pelanggan lain, QRIS lunas) 40.000
  pushLive({ trxNo: 21, orderNo: 1021, agoSec: 4 * 60 + 20, channel: 'self_order', method: 'qris', tableId: 7, stage: 'diterima',
    items: [seedItem(menus, 'MN-007', 1), seedItem(menus, 'MN-014', 1), seedItem(menus, 'MN-025', 1)] })
  // Diterima: Kasir #1 Bungkus Tunai Cireng + Lychee Tea 18.000
  pushLive({ trxNo: 22, orderNo: 1022, agoSec: 110, channel: 'bungkus', method: 'tunai', tableId: null, stage: 'diterima',
    counterLabel: 'KASIR #1', paymentLabel: 'TUNAI LUNAS', cashierName: 'Sari Handayani',
    items: [seedItem(menus, 'MN-021', 1), seedItem(menus, 'MN-027', 1)] })

  // ---- Pending verification (QRIS) ----
  const pending = (trxNo: number, orderNo: number, tableId: number, agoSec: number, items: OrderItem[]) => {
    const created = new Date(now - agoSec * 1000)
    transactions.push(makeTx(now, {
      trxNo, orderNo, dateKey: today, createdAt: created.toISOString(), channel: 'self_order', orderType: 'dine-in',
      method: 'qris', tableId, items, status: 'menunggu', cashierName: '',
      paymentClaimed: true, expiresAt: new Date(created.getTime() + 15 * 60000).toISOString(),
    }))
  }
  pending(23, 1023, 12, 65, [seedItem(menus, 'MN-021', 2), seedItem(menus, 'MN-026', 1)]) // 29.000
  pending(24, 1024, 3, 160, [seedItem(menus, 'MN-014', 1), seedItem(menus, 'MN-025', 1)]) // 19.000
  pending(25, 1025, 7, 372, [seedItem(menus, 'MN-001', 1), seedItem(menus, 'MN-014', 1), seedItem(menus, 'MN-026', 1)]) // 32.000

  // ---- Yesterday history ----
  YESTERDAY_SPECS.forEach((spec, i) => {
    const d = new Date(nowDate); d.setDate(d.getDate() - 1); d.setHours(spec.h, spec.mi, 0, 0)
    transactions.push(makeTx(now, {
      trxNo: 900 + i, orderNo: 901 + i, dateKey: yesterday, createdAt: d.toISOString(), channel: spec.ch,
      orderType: spec.ch === 'bungkus' ? 'bungkus' : 'dine-in', method: spec.method, tableId: spec.table,
      items: spec.items.map(([sku, qty, picks]) => seedItem(menus, sku, qty, picks || {})), status: 'lunas',
    }))
  })

  // ---- Help calls ----
  const helpCalls: HelpCall[] = [
    { id: 'HLP-001', tableId: 6, type: 'Sendok/Garpu', note: 'Minta sendok dan garpu tambahan, ya.', createdAt: new Date(now - 4 * 60000).toISOString(), status: 'terkirim' },
    { id: 'HLP-002', tableId: 2, type: 'Pisah Bon', note: '', createdAt: new Date(now - 26 * 60000).toISOString(), status: 'ditangani', handledAt: new Date(now - 22 * 60000).toISOString() },
  ]

  // ---- Logs ----
  const log = (minAgo: number, actor: string, type: LogEntry['type'], message: string): LogEntry => ({
    id: `LOG-S${minAgo}-${Math.random().toString(36).slice(2, 5)}`, at: new Date(now - minAgo * 60000).toISOString(), actor, type, message,
  })
  const logs: LogEntry[] = [
    log(1, 'Sistem', 'verifikasi', 'Antrean QRIS baru: Meja 12 • Rp 29.000 menunggu verifikasi kasir.'),
    log(2, 'Sari Handayani', 'transaksi', 'Transaksi Kasir #1 Bungkus • Tunai • Rp 18.000 tersimpan.'),
    log(3, 'Sistem', 'verifikasi', 'Antrean QRIS baru: Meja 03 • Rp 19.000 menunggu verifikasi kasir.'),
    log(4, 'Raka Pratama', 'kds', 'Meja 03 dipindahkan ke kolom DIPROSES.'),
    log(6, 'Sistem', 'verifikasi', 'Antrean QRIS baru: Meja 07 • Rp 32.000 menunggu verifikasi kasir.'),
    log(12, 'Raka Pratama', 'kds', 'Meja 08 ditandai SELESAI — siap diantar waiter.'),
    log(19, 'Raka Pratama', 'kds', 'Meja 02 ditandai SELESAI — siap diantar waiter.'),
    log(24, 'Raka Pratama', 'kds', 'Meja 05 ditandai SELESAI — siap diantar waiter.'),
    log(26, 'Sari Handayani', 'bantuan', 'Panggilan bantuan Meja 02 (Pisah Bon) ditandai ditangani.'),
    log(35, 'Pemilik Kedai', 'stok', 'Stok Gyoza Panggang (MN-015) menjadi 0 — menu dikunci di Kasir & Pelanggan.'),
    log(36, 'Pemilik Kedai', 'stok', 'Stok Kentang Mentai (MN-022) menjadi 0 — menu dikunci di Kasir & Pelanggan.'),
    log(48, 'Pemilik Kedai', 'menu', 'Menu MN-002 Mie Gurih diperbarui: harga Rp 11.000, HPP Rp 5.000.'),
    log(70, 'Pemilik Kedai', 'pegawai', 'Data pegawai STF-005 Nadia Rahma (Produksi & Bar) diperbarui.'),
  ]

  return {
    meta: { version: STORE_VERSION, seedDay: today, updatedAt: new Date(now).toISOString() },
    employees, menus, posCart: { orderType: 'dine-in', tableId: 1, items: [] }, customerCarts: {},
    transactions, kds, helpCalls, logs, settings: { verifySound: true, kdsSound: true, kdsOffline: false },
    counters: { order: 1026, trx: 26, ticket: 2007, staff: 6, help: 3, log: 100 },
  }
}

export { dateKeyOf }
