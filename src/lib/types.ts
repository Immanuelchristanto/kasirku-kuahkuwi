export type Role = 'owner' | 'kasir' | 'dapur' | 'produksi'
export type Station = 'Wok & Kuah' | 'Mie & Chili' | 'Fryer' | 'Bar'
export type ModifierTemplate = 'sosis' | 'gyoza-dua' | 'gyoza-kuah'
export type Channel = 'self_order' | 'kasir' | 'bungkus'
export type KdsStage = 'diterima' | 'diproses' | 'selesai'

export interface Access {
  kasir: boolean
  sensitif: boolean
  laporan: boolean
  template: 'Kasir Standar' | 'Supervisor' | 'Kustom'
}

export interface Employee {
  id: string
  name: string
  role: Role
  roleTitle: string
  username: string
  password: string
  pin: string
  station: string
  shift: 'Shift 1' | 'Shift 2' | 'Semua Shift'
  status: 'aktif' | 'nonaktif'
  whatsapp: string
  lastActive: string
  access: Access
}

export interface ModifierOption {
  label: string
  price: number
}

export interface ModifierGroup {
  id: string
  label: string
  required: boolean
  options: ModifierOption[]
}

export interface Menu {
  id: string
  sku: string
  name: string
  category: string
  station: Station
  price: number
  hpp: number
  stock: number
  description: string
  bestSeller?: string
  tags: string[]
  photo: string
  modifierTemplate?: ModifierTemplate | null
  active: boolean
  archived?: boolean
}

export interface SelectedMod {
  groupId: string
  groupLabel: string
  label: string
  price: number
}

export interface OrderItem {
  uid: string
  menuId: string
  sku: string
  name: string
  category: string
  station: Station
  basePrice: number
  hpp: number
  qty: number
  mods: SelectedMod[]
  preference?: string[]
  note?: string
}

export interface PosCart {
  orderType: 'dine-in' | 'bungkus'
  tableId: number
  items: OrderItem[]
}

export interface CustomerCart {
  items: OrderItem[]
  note: string
  splitBill: boolean
  updatedAt: string
}

export type TrxStatus = 'menunggu' | 'lunas' | 'ditolak'

export interface Transaction {
  id: string
  orderNo: string
  dateKey: string
  createdAt: string
  paidAt?: string
  tableId: number | null
  channel: Channel
  orderType: 'dine-in' | 'bungkus'
  method: 'qris' | 'tunai'
  cashierId?: string
  cashierName: string
  items: OrderItem[]
  subtotal: number
  pb1: number
  total: number
  received?: number
  change?: number
  status: TrxStatus
  rejectReason?: string
  rejectMessage?: string
  verifiedAt?: string
  verifiedBy?: string
  bankId?: string
  note?: string
  splitBill?: boolean
  paymentClaimed?: boolean
  expiresAt?: string
  /** Per-device customer session id (sessionStorage) so a table never shows someone else's cart/order. */
  customerId?: string
}

export interface KdsTicket {
  id: string
  trxId: string
  orderNo: string
  tableId: number | null
  counterLabel?: string
  channel: Channel
  orderType: 'dine-in' | 'bungkus'
  paymentLabel: string
  items: OrderItem[]
  note?: string
  stage: KdsStage
  createdAt: string
  startedAt?: string
  finishedAt?: string
  cooked: string[]
  archived?: boolean
  archivedAt?: string
}

export interface HelpCall {
  id: string
  tableId: number | null
  type: string
  note: string
  createdAt: string
  status: 'terkirim' | 'ditangani'
  handledAt?: string
}

export type LogType = 'menu' | 'stok' | 'verifikasi' | 'transaksi' | 'kds' | 'pegawai' | 'bantuan' | 'sistem'

export interface LogEntry {
  id: string
  at: string
  actor: string
  type: LogType
  message: string
}

export interface Settings {
  verifySound: boolean
  kdsSound: boolean
  kdsOffline: boolean
}

export interface StoreState {
  meta: { version: number; seedDay: string; updatedAt: string }
  employees: Employee[]
  menus: Menu[]
  posCart: PosCart
  customerCarts: Record<string, CustomerCart>
  transactions: Transaction[]
  kds: KdsTicket[]
  helpCalls: HelpCall[]
  logs: LogEntry[]
  settings: Settings
  counters: { order: number; trx: number; ticket: number; staff: number; help: number; log: number }
}

export interface Session {
  empId: string
  lastActive: number
}
