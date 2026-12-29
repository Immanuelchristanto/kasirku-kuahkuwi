import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, Archive, ChevronLeft, ChevronRight, Copy, Download, FileSpreadsheet, ImageOff, Info, LayoutGrid, Pencil, Plus, RefreshCw, Search, SearchX, Sparkles, Trash2, Upload, X,
} from 'lucide-react'
import { OwnerShell } from '../components/Shell'
import { Modal } from '../components/Modal'
import { FoodImage } from '../components/FoodImage'
import { useStore, setStore, pushLog, nextSKU } from '../lib/store'
import { useSession } from '../lib/auth'
import { CATEGORIES, STATIONS } from '../data/seed'
import { marginOf, rupiah, uid } from '../lib/format'
import { downloadCSV, downloadFile, normalize } from '../lib/files'
import { toast } from '../lib/toast'
import type { Menu, ModifierTemplate, Station } from '../lib/types'

const PAGE_SIZE = 7
type StatusFilter = 'semua' | 'tersedia' | 'habis'
type StationFilter = 'semua' | Station
const PHOTO_PRESETS = ['/food/mie-jebew-lv1.jpg', '/food/bakmi-laksa.jpg', '/food/bakmi-original.jpg', '/food/bakar-keju.jpg', '/food/bakmi-latte.jpg', '/food/gyoza-goreng.jpg', '/food/gyoza-mentai.jpg', '/food/cireng-kuah-keju.jpg', '/food/kentang-mentai.jpg', '/food/matcha.jpg', '/food/thai-tea.jpg', '/food/lemon-tea.jpg']
const CATEGORY_FOR_STATION: Record<string, string> = { 'Wok & Kuah': 'Noodle', 'Mie & Chili': 'Noodle', 'Fryer': 'Gyoza', 'Bar': 'Drink' }

interface FormState {
  sku: string
  name: string
  category: string
  description: string
  hpp: string
  price: string
  stock: string
  station: Station
  photo: string
  modifierTemplate: '' | ModifierTemplate
  bestSeller: string
  active: boolean
}

const EMPTY_FORM: FormState = {
  sku: '', name: '', category: CATEGORIES[0], description: '', hpp: '', price: '', stock: '20',
  station: 'Wok & Kuah', photo: PHOTO_PRESETS[0], modifierTemplate: '', bestSeller: '', active: true,
}

function formFromMenu(m: Menu): FormState {
  return {
    sku: m.sku, name: m.name, category: m.category, description: m.description, hpp: String(m.hpp), price: String(m.price),
    stock: String(m.stock), station: m.station, photo: m.photo, modifierTemplate: m.modifierTemplate || '', bestSeller: m.bestSeller || '', active: m.active && !m.archived,
  }
}

function SkeletonMenu() {
  return (
    <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6" aria-busy="true" aria-label="Memuat kelola menu">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="skeleton h-7 w-52" /><div className="skeleton mt-2 h-3 w-80" /></div>
        <div className="flex gap-2"><div className="skeleton h-10 w-28 rounded-xl" /><div className="skeleton h-10 w-40 rounded-xl" /></div>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => <div key={i} className="card space-y-3 p-4"><div className="skeleton h-3 w-24" /><div className="skeleton h-8 w-16" /><div className="skeleton h-3 w-32" /></div>)}
      </div>
      <div className="card mt-5 overflow-hidden">
        <div className="flex flex-wrap gap-2 border-b border-line-soft p-4"><div className="skeleton h-9 w-24 rounded-full" /><div className="skeleton h-9 w-28 rounded-full" /><div className="skeleton h-9 w-28 rounded-full" /><div className="skeleton ml-auto h-9 w-56 rounded-xl" /></div>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line-soft px-4 py-3.5">
            <div className="skeleton h-12 w-12 rounded-lg" /><div className="skeleton h-4 w-44" /><div className="skeleton h-4 w-24" /><div className="skeleton ml-auto h-4 w-20" /><div className="skeleton h-7 w-12" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function OwnerMenu() {
  const store = useStore()
  const session = useSession()
  const actor = store.employees.find((e) => e.id === session?.empId)?.name || 'Owner'
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const forceEmpty = stateParam === 'empty'
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState('Semua')
  const [search, setSearch] = useState(stateParam === 'nihil' ? 'menu yang tidak ada' : '')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua')
  const [stationFilter, setStationFilter] = useState<StationFilter>('semua')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Menu | null>(null)
  const [stockDraft, setStockDraft] = useState<{ id: string; value: string } | null>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (slow) { setLoading(true); return }
    if (stateParam === 'gagal') { setLoadError(true); setLoading(false); return }
    const t = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(t)
  }, [slow, stateParam])

  useEffect(() => { setPage(1) }, [tab, search, statusFilter, stationFilter])

  const allMenus = forceEmpty ? [] : store.menus
  const counts = useMemo(() => ({
    total: allMenus.length,
    tersedia: allMenus.filter((m) => m.active && !m.archived && m.stock > 0).length,
    habis: allMenus.filter((m) => m.archived || !m.active || m.stock <= 0).length,
    kategori: new Set(allMenus.filter((m) => !m.archived).map((m) => m.category)).size,
  }), [allMenus])

  const tabs = useMemo(() => ['Semua', ...CATEGORIES], [])
  const q = normalize(search)
  const filtered = useMemo(() => {
    return allMenus
      .filter((m) => {
        if (tab !== 'Semua' && m.category !== tab) return false
        if (stationFilter !== 'semua' && m.station !== stationFilter) return false
        const available = m.active && !m.archived && m.stock > 0
        if (statusFilter === 'tersedia' && !available) return false
        if (statusFilter === 'habis' && available) return false
        if (!q) return true
        const hay = normalize(`${m.name} ${m.sku} ${m.category} ${m.station} ${m.description}`)
        return q.split(/\s+/).every((w) => hay.includes(w))
      })
      .sort((a, b) => a.sku.localeCompare(b.sku))
  }, [allMenus, tab, stationFilter, statusFilter, q])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const exportCSV = () => {
    downloadCSV(`Menu-Kedai-Kuah-Kuwi-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['SKU', 'Nama Menu', 'Kategori', 'Stasiun', 'Harga', 'HPP', 'Margin %', 'Stok', 'Status', 'Modifier', 'Best Seller', 'Deskripsi'],
      ...filtered.map((m) => [m.sku, m.name, m.category, m.station, m.price, m.hpp, marginOf(m.price, m.hpp), m.stock, m.active && !m.archived && m.stock > 0 ? 'TERSEDIA' : 'HABIS', m.modifierTemplate || '-', m.bestSeller || '-', m.description]),
    ])
    toast(`${filtered.length} menu diekspor ke CSV (UTF-8 BOM).`, 'success', 2600)
  }

  const downloadTemplate = () => {
    downloadFile('template-impor-menu-kasirku.csv', '\uFEFF' + 'sku,nama,kategori,stasiun,harga,hpp,stok,deskripsi,foto\r\nMN-100,Contoh Menu Baru,Noodle,Wok & Kuah,28000,13000,20,Deskripsi singkat menu,/food/mie.jpg\r\n', 'text/csv;charset=utf-8')
    toast('Template CSV diunduh.', 'info', 2200)
  }

  const importCSV = async (file: File) => {
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '')
      const lines = text.split(/\r?\n/).filter((l) => l.trim())
      if (lines.length < 2) throw new Error('File CSV kosong atau tidak memiliki baris data.')
      const head = lines[0].split(',').map((h) => h.trim().toLowerCase())
      const idx = (names: string[]) => head.findIndex((h) => names.includes(h))
      const iSku = idx(['sku']), iName = idx(['nama', 'nama menu', 'name']), iCat = idx(['kategori', 'category']), iSta = idx(['stasiun', 'station'])
      const iPrice = idx(['harga', 'price']), iHpp = idx(['hpp']), iStock = idx(['stok', 'stock']), iDesc = idx(['deskripsi', 'description']), iPhoto = idx(['foto', 'photo'])
      if (iName < 0 || iPrice < 0) throw new Error('Kolom nama dan harga wajib ada. Gunakan template yang disediakan.')
      let added = 0
      const skipped: string[] = []
      setStore((d) => {
        lines.slice(1).forEach((line) => {
          const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
          const name = cells[iName]
          const price = Number(cells[iPrice])
          if (!name || !Number.isFinite(price) || price <= 0) { skipped.push(line.slice(0, 24)); return }
          const station = (STATIONS as readonly string[]).includes(cells[iSta]) ? (cells[iSta] as Station) : 'Wok & Kuah'
          const category = CATEGORIES.find((c) => normalize(c) === normalize(cells[iCat] || '')) || CATEGORY_FOR_STATION[station]
          const autoSku = nextSKU(d)
          const sku = cells[iSku] && !d.menus.some((m) => m.sku === cells[iSku]) ? cells[iSku] : autoSku
          const hpp = Number(cells[iHpp]) || 0
          const stock = cells[iStock] !== undefined && cells[iStock] !== '' && Number.isFinite(Number(cells[iStock])) ? Math.max(0, Math.floor(Number(cells[iStock]))) : 20
          d.menus.push({
            id: `M-${uid('menu')}`, sku, name, category, station, price: Math.round(price), hpp: Math.max(0, Math.round(hpp)), stock,
            description: cells[iDesc] || 'Menu baru hasil impor CSV.', tags: ['Gurih'], photo: cells[iPhoto] || PHOTO_PRESETS[0], modifierTemplate: null, active: true,
          })
          added += 1
        })
        if (added > 0) pushLog(d, actor, 'menu', `${added} menu diimpor dari CSV oleh ${actor}.`)
      })
      if (added > 0) toast(`${added} menu berhasil diimpor dari CSV.`, 'success', 2800)
      if (skipped.length) toast(`${skipped.length} baris dilewati karena data tidak valid.`, 'error', 3600)
    } catch (e) {
      toast((e as Error).message || 'Gagal membaca file CSV.', 'error', 3800)
    }
  }

  const openCreate = (prefill?: Partial<FormState>) => {
    setEditingId(null)
    setFormError(null)
    setForm({ ...EMPTY_FORM, sku: nextSKU(store), photo: PHOTO_PRESETS[0], ...prefill })
    setModalOpen(true)
    window.setTimeout(() => nameRef.current?.focus(), 80)
  }

  const openEdit = (m: Menu) => {
    setEditingId(m.id)
    setFormError(null)
    setForm(formFromMenu(m))
    setModalOpen(true)
  }

  const openDuplicate = (m: Menu) => {
    openCreate({ ...formFromMenu(m), sku: nextSKU(store), name: `${m.name} (Salinan)`, active: true, bestSeller: '' })
  }

  const quickFillT6 = () => {
    const has030 = store.menus.some((m) => m.sku === 'MN-030' && m.id !== editingId)
    setForm((f) => ({
      ...f,
      sku: has030 ? f.sku : 'MN-030',
      name: 'Bakmi Pedas Gila',
      category: 'Noodle',
      station: 'Wok & Kuah',
      price: '16000',
      hpp: '7500',
      stock: '20',
      description: 'Bakmi kuah pedas gurih dengan topping ayam suwir dan cabai rawit segar.',
      photo: '/food/bakmi-original.jpg',
      modifierTemplate: '',
      active: true,
    }))
    setFormError(null)
  }

  const saveMenu = () => {
    const sku = form.sku.trim().toUpperCase()
    const name = form.name.trim()
    const price = Number(form.price)
    const hpp = Number(form.hpp)
    const stock = Number(form.stock)
    if (!sku) return setFormError('SKU wajib diisi.')
    if (!name) return setFormError('Nama menu wajib diisi.')
    if (!Number.isFinite(price) || price <= 0) return setFormError('Harga jual harus lebih dari Rp 0.')
    if (!Number.isFinite(hpp) || hpp < 0) return setFormError('HPP tidak boleh negatif.')
    if (!Number.isFinite(stock) || stock < 0) return setFormError('Stok porsi tidak boleh negatif.')
    if (hpp > price) return setFormError(`Margin negatif: HPP ${rupiah(hpp)} lebih tinggi dari harga jual ${rupiah(price)}. Naikkan harga atau turunkan HPP sebelum menyimpan.`)
    if (store.menus.some((m) => m.sku.toUpperCase() === sku && m.id !== editingId)) return setFormError(`SKU ${sku} sudah dipakai menu lain. Gunakan SKU unik, misalnya ${nextSKU(store)}.`)
    if (form.description.length > 250) return setFormError('Deskripsi maksimal 250 karakter.')

    const payload = {
      sku, name, category: form.category, description: form.description.trim(), price: Math.round(price), hpp: Math.round(hpp), stock: Math.floor(stock),
      station: form.station, photo: form.photo.trim() || PHOTO_PRESETS[0], modifierTemplate: form.modifierTemplate || null,
      bestSeller: form.bestSeller.trim() || undefined, active: form.active, archived: false,
      tags: form.category === 'Drink' ? ['Segar'] : form.category === 'Takeaway' ? ['Pedas'] : ['Gurih'],
    }
    const wasEditing = !!editingId
    setStore((d) => {
      if (editingId) {
        const m = d.menus.find((x) => x.id === editingId)
        if (!m) return
        const before = `${m.sku} ${m.name}`
        Object.assign(m, payload)
        pushLog(d, actor, 'menu', `Menu ${before} diperbarui: harga ${rupiah(payload.price)}, HPP ${rupiah(payload.hpp)}, stok ${payload.stock}.`)
        if (payload.stock === 0) pushLog(d, actor, 'stok', `Stok ${payload.name} (${payload.sku}) menjadi 0 — menu dikunci di Kasir & Pelanggan.`)
      } else {
        d.menus.push({ id: `M-${uid('menu')}`, ...payload })
        pushLog(d, actor, 'menu', `Menu baru ${payload.sku} ${payload.name} ditambahkan (${rupiah(payload.price)}).`)
      }
    })
    setModalOpen(false)
    setEditingId(null)
    toast(wasEditing ? `Menu ${sku} — ${name} berhasil diperbarui.` : `Menu baru ${sku} — ${name} berhasil ditambahkan.`, 'success', 3200)
  }

  const toggleAvailable = (m: Menu) => {
    const available = m.active && !m.archived && m.stock > 0
    setStore((d) => {
      const x = d.menus.find((k) => k.id === m.id)
      if (!x) return
      if (available) {
        // ponytail: toggle HABIS sets stock to 0 (not active=false) so Kasir & Pelanggan still show the locked "HABIS" card. Add a separate stock-restore field if previous stock must be remembered.
        x.stock = 0
        pushLog(d, actor, 'stok', `Stok ${x.name} (${x.sku}) diubah menjadi 0 lewat toggle HABIS — menu dikunci di Kasir & Pelanggan.`)
      } else {
        x.active = true
        x.archived = false
        if (x.stock <= 0) x.stock = 10
        pushLog(d, actor, 'stok', `${x.name} (${x.sku}) diaktifkan kembali dengan stok ${x.stock} porsi.`)
      }
    })
    toast(available ? `${m.name} ditandai HABIS — terkunci di Kasir & Pelanggan.` : `${m.name} kembali TERSEDIA (stok ${m.stock > 0 ? m.stock : 10} porsi).`, 'success', 2800)
  }

  const quickStock = (m: Menu, raw: string) => {
    const next = Number(raw)
    setStockDraft(null)
    if (!Number.isFinite(next) || next < 0) { toast('Stok harus angka 0 atau lebih.', 'error', 2400); return }
    const stock = Math.floor(next)
    if (stock === m.stock) return
    setStore((d) => {
      const x = d.menus.find((k) => k.id === m.id)
      if (!x) return
      x.stock = stock
      if (stock === 0) {
        pushLog(d, actor, 'stok', `Stok ${x.name} (${x.sku}) diubah cepat menjadi 0 — menu dikunci di Kasir & Pelanggan.`)
      } else {
        x.active = true
        x.archived = false
        pushLog(d, actor, 'stok', `Stok ${x.name} (${x.sku}) diubah cepat dari ${m.stock} menjadi ${stock} porsi.`)
      }
    })
    toast(`Stok ${m.name}: ${stock} porsi.`, 'success', 2000)
  }

  const archiveMenu = (m: Menu) => {
    setStore((d) => {
      const x = d.menus.find((k) => k.id === m.id)
      if (!x) return
      x.active = false
      x.archived = true
      pushLog(d, actor, 'menu', `Menu ${x.sku} ${x.name} diarsipkan/nonaktif — riwayat transaksi tetap tersimpan.`)
    })
    setDeleteTarget(null)
    toast(`${m.name} diarsipkan. Menu tidak tampil di Kasir & Pelanggan, riwayat transaksi tetap utuh.`, 'success', 3200)
  }

  const permanentDelete = (m: Menu) => {
    setStore((d) => {
      d.menus = d.menus.filter((k) => k.id !== m.id)
      pushLog(d, actor, 'menu', `Menu ${m.sku} ${m.name} dihapus permanen. Riwayat transaksi tetap tersimpan.`)
    })
    setDeleteTarget(null)
    toast(`${m.name} dihapus permanen. Riwayat transaksi lama tetap tersimpan.`, 'success', 3000)
  }

  if (loading || slow) return <OwnerShell active="menu"><SkeletonMenu /></OwnerShell>

  const priceNum = Number(form.price) || 0
  const hppNum = Number(form.hpp) || 0
  const marginPreview = marginOf(priceNum, hppNum)
  const profitPreview = priceNum - hppNum

  return (
    <OwnerShell active="menu">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Kelola Menu</h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-3 sm:text-[13px]">Atur katalog, harga, HPP, stok harian, dan ketersediaan menu Kedai Kuah Kuwi. Perubahan langsung tersinkron ke Kasir &amp; Pelanggan.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCSV} disabled={allMenus.length === 0} className="btn btn-secondary btn-sm"><Download size={15} strokeWidth={1.75} /> Ekspor CSV</button>
            <button type="button" onClick={() => openCreate()} className="btn btn-primary btn-sm"><Plus size={16} strokeWidth={2.25} /> Tambah Menu Baru</button>
          </div>
        </div>

        {loadError && (
          <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-xs text-danger-dark">
            <AlertCircle size={17} strokeWidth={1.75} className="shrink-0" />
            <p className="min-w-[200px] flex-1"><span className="font-bold">Gagal memuat katalog menu.</span> Data lokal tidak merespons. Coba muat ulang.</p>
            <button type="button" onClick={() => { setLoadError(false); setLoading(true); window.setTimeout(() => setLoading(false), 500) }} className="btn btn-primary btn-sm"><RefreshCw size={14} strokeWidth={1.75} /> Coba Lagi</button>
          </div>
        )}

        {/* 4 KPI */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Total Menu</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-ink">{counts.total}</p><p className="mt-1.5 text-[11px] text-ink-3">Seluruh item di katalog</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-white"><LayoutGrid size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Tersedia</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-success-dark">{counts.tersedia}</p><p className="mt-1.5 text-[11px] text-ink-3">Aktif &amp; stok &gt; 0</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-success-soft text-success"><Sparkles size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Habis / Nonaktif</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-process">{counts.habis}</p><p className="mt-1.5 text-[11px] text-ink-3">Terkunci di Kasir &amp; Pelanggan</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-process-soft text-process"><AlertCircle size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Kategori</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-ink">{counts.kategori}</p><p className="mt-1.5 text-[11px] text-ink-3">Kelompok menu aktif</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-panel-2 text-ink-2"><FileSpreadsheet size={22} strokeWidth={1.75} /></span>
          </div>
        </div>

        {allMenus.length === 0 ? (
          /* OWN-05 empty */
          <div className="card mt-5 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-process-soft text-primary"><FileSpreadsheet size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada menu di katalog</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Mulai dengan menambahkan menu pertama, atau impor katalog dari file CSV. Menu yang ditambahkan langsung tampil di Kasir dan halaman Pelanggan.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openCreate()} className="btn btn-primary btn-sm"><Plus size={15} strokeWidth={2.25} /> Tambah Menu Baru</button>
              <button type="button" onClick={() => importRef.current?.click()} className="btn btn-secondary btn-sm"><Upload size={15} strokeWidth={1.75} /> Impor CSV</button>
              <button type="button" onClick={downloadTemplate} className="btn btn-ghost btn-sm"><Download size={15} strokeWidth={1.75} /> Unduh Template CSV</button>
            </div>
            <input ref={importRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCSV(f); e.target.value = '' }} />
          </div>
        ) : (
          <div className="card mt-5 overflow-hidden">
            {/* OWN-01 toolbar */}
            <div className="border-b border-line-soft px-3 pt-3 sm:px-4">
              <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-2.5" role="tablist" aria-label="Kategori menu">
                {tabs.map((t) => {
                  const count = t === 'Semua' ? counts.total : allMenus.filter((m) => m.category === t).length
                  return (
                    <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`pill-tab shrink-0 border ${tab === t ? 'border-primary bg-primary text-white' : 'border-line-soft bg-panel/60 text-ink-2 hover:bg-panel'}`}>
                      {t} <span className={`rounded-full px-1.5 py-px font-display text-[10px] ${tab === t ? 'bg-white/20 text-white' : 'bg-white text-ink-3'}`}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-3 sm:px-4">
              <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
                <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama menu, SKU, kategori..." aria-label="Cari menu" className="input !min-h-[40px] pl-9 text-xs" />
              </div>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)} aria-label="Filter status" className="input !min-h-[40px] w-auto min-w-[130px] flex-none !py-1.5 text-xs font-bold">
                <option value="semua">Status: Semua</option><option value="tersedia">Tersedia</option><option value="habis">Habis / Nonaktif</option>
              </select>
              <select value={stationFilter} onChange={(e) => setStationFilter(e.target.value as StationFilter)} aria-label="Filter stasiun" className="input !min-h-[40px] w-auto min-w-[140px] flex-none !py-1.5 text-xs font-bold">
                <option value="semua">Stasiun: Semua</option>{STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {(q || statusFilter !== 'semua' || stationFilter !== 'semua' || tab !== 'Semua') && (
                <button type="button" onClick={() => { setSearch(''); setStatusFilter('semua'); setStationFilter('semua'); setTab('Semua') }} className="btn btn-ghost btn-sm !min-h-[40px]"><X size={14} strokeWidth={1.75} /> Reset</button>
              )}
              <button type="button" onClick={() => importRef.current?.click()} className="btn btn-secondary btn-sm !min-h-[40px] ml-auto"><Upload size={14} strokeWidth={1.75} /> Impor CSV</button>
              <input ref={importRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCSV(f); e.target.value = '' }} />
            </div>

            {filtered.length === 0 ? (
              /* OWN-07 search zero */
              <div className="px-4 py-10 text-center sm:py-14">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><SearchX size={26} strokeWidth={1.75} /></div>
                <h3 className="mt-3 text-base font-extrabold text-ink">Tidak ada menu yang cocok{q ? <> dengan “{search.trim()}”</> : null}</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-3">Coba kata kunci lain, longgarkan filter, atau buat menu baru langsung dari kata kunci pencarian.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => { setSearch(''); setStatusFilter('semua'); setStationFilter('semua'); setTab('Semua') }} className="btn btn-secondary btn-sm"><RefreshCw size={14} strokeWidth={1.75} /> Reset Pencarian &amp; Filter</button>
                  <button type="button" onClick={() => openCreate(search.trim() ? { name: search.trim().replace(/\b\w/g, (c) => c.toUpperCase()) } : undefined)} className="btn btn-primary btn-sm"><Plus size={15} strokeWidth={2.25} /> Buat Menu “{search.trim() || 'Baru'}”</button>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[940px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line-soft bg-panel/60 font-display text-[10px] uppercase tracking-[0.06em] text-ink-3">
                        <th className="px-4 py-3 font-bold">Menu</th>
                        <th className="px-3 py-3 font-bold">Kategori</th>
                        <th className="px-3 py-3 font-bold">Stasiun</th>
                        <th className="px-3 py-3 text-right font-bold">Harga</th>
                        <th className="px-3 py-3 text-right font-bold">HPP</th>
                        <th className="px-3 py-3 text-right font-bold">Margin</th>
                        <th className="px-3 py-3 text-center font-bold">Stok</th>
                        <th className="px-3 py-3 text-center font-bold">Status</th>
                        <th className="px-4 py-3 text-right font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((m) => {
                        const available = m.active && !m.archived && m.stock > 0
                        const margin = marginOf(m.price, m.hpp)
                        return (
                          <tr key={m.id} className="border-b border-line-soft last:border-0 hover:bg-panel/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-line-soft bg-panel">
                                  {m.photo ? <FoodImage src={m.photo} alt={m.name} className="h-full w-full" /> : <span className="flex h-full w-full items-center justify-center text-ink-3"><ImageOff size={18} /></span>}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-extrabold text-ink">{m.name}</p>
                                  <p className="mt-0.5 font-display text-[10px] font-semibold tracking-wide text-ink-3">{m.sku}{m.bestSeller ? ` · ${m.bestSeller}` : ''}{m.archived ? ' · DIARSIPKAN' : ''}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-ink-2">{m.category}</td>
                            <td className="px-3 py-3"><span className="chip !px-2 !py-0.5 !text-[10px]">{m.station}</span></td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-display font-bold text-ink">{rupiah(m.price)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-display text-ink-2">{rupiah(m.hpp)}</td>
                            <td className="px-3 py-3 text-right"><span className={`badge ${margin < 0 ? 'bg-danger-soft text-danger-dark' : margin >= 60 ? 'bg-success-soft text-success-dark' : 'bg-panel-2 text-ink-2'}`}>{margin}%</span></td>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="number" min={0} aria-label={`Stok porsi ${m.name}`}
                                value={stockDraft?.id === m.id ? stockDraft.value : m.stock}
                                onFocus={() => setStockDraft({ id: m.id, value: String(m.stock) })}
                                onChange={(e) => setStockDraft({ id: m.id, value: e.target.value })}
                                onBlur={(e) => quickStock(m, e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                                className="h-8 w-[62px] rounded-lg border border-line-soft bg-white px-2 text-center font-display text-xs font-bold tabular-nums text-ink focus:border-primary focus:outline-none"
                              />
                            </td>
                            <td className="px-3 py-3 text-center">
                              <button type="button" role="switch" aria-checked={available} aria-label={`Ubah status ${m.name}`} onClick={() => toggleAvailable(m)} className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-bold transition-colors ${available ? 'border-success/25 bg-success-soft text-success-dark' : 'border-line bg-panel text-ink-3'}`}>
                                <span className={`h-2 w-2 rounded-full ${available ? 'bg-success' : 'bg-ink-3/50'}`} /> {available ? 'TERSEDIA' : 'HABIS'}
                              </button>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button type="button" onClick={() => openEdit(m)} aria-label={`Edit ${m.name}`} title="Edit" className="icon-btn h-8 w-8"><Pencil size={15} strokeWidth={1.75} /></button>
                                <button type="button" onClick={() => openDuplicate(m)} aria-label={`Duplikat ${m.name}`} title="Duplikat" className="icon-btn h-8 w-8"><Copy size={15} strokeWidth={1.75} /></button>
                                <button type="button" onClick={() => setDeleteTarget(m)} aria-label={`Hapus ${m.name}`} title="Hapus" className="icon-btn h-8 w-8 hover:!bg-danger-soft hover:!text-danger"><Trash2 size={15} strokeWidth={1.75} /></button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-3">
                  <p className="text-[11px] text-ink-3">Menampilkan <span className="font-bold text-ink-2">{filtered.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(safePage * PAGE_SIZE, filtered.length)}</span> dari <span className="font-bold text-ink-2">{filtered.length}</span> menu</p>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="btn btn-secondary btn-sm !min-h-[36px] !px-2.5" aria-label="Halaman sebelumnya"><ChevronLeft size={15} strokeWidth={1.75} /></button>
                    {Array.from({ length: totalPages }).map((_, i) => (
                      <button key={i} type="button" onClick={() => setPage(i + 1)} aria-current={safePage === i + 1 ? 'page' : undefined} className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 font-display text-xs font-bold transition-colors ${safePage === i + 1 ? 'bg-primary text-white' : 'border border-line-soft bg-white text-ink-2 hover:bg-panel'}`}>{i + 1}</button>
                    ))}
                    <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} className="btn btn-secondary btn-sm !min-h-[36px] !px-2.5" aria-label="Halaman berikutnya"><ChevronRight size={15} strokeWidth={1.75} /></button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> Stok porsi bisa diubah cepat langsung di kolom Stok. Stok 0 atau toggle HABIS langsung mengunci menu di Kasir dan halaman Pelanggan.</p>
      </div>

      {/* OWN-02 / OWN-03 modal */}
      <Modal
        open={modalOpen} onClose={() => { setModalOpen(false); setFormError(null) }}
        title={editingId ? 'Edit Menu' : 'Tambah Menu Baru'}
        subtitle={editingId ? `Perbarui detail menu ${form.sku}. Perubahan langsung tersinkron.` : 'Lengkapi detail menu. SKU dibuat otomatis dan bisa disesuaikan.'}
        size="2xl"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {!editingId
              ? <button type="button" onClick={quickFillT6} className="btn btn-ghost btn-sm !min-h-[42px] self-start"><Sparkles size={15} strokeWidth={1.75} /> Isi Contoh Cepat (T6)</button>
              : <span className="hidden text-[11px] text-ink-3 sm:block">SKU dan harga dapat diubah kapan saja.</span>}
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => { setModalOpen(false); setFormError(null) }} className="btn btn-secondary">Batal</button>
              <button type="button" onClick={saveMenu} className="btn btn-primary">{editingId ? 'Simpan Perubahan' : 'Simpan Menu'}</button>
            </div>
          </div>
        }
      >
        <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
          {/* Foto */}
          <div>
            <p className="label">Foto Menu</p>
            <div className="mt-1.5 overflow-hidden rounded-xl border border-line-soft bg-panel">
              <FoodImage src={form.photo} alt="Pratinjau foto menu" className="aspect-[4/3] w-full" />
            </div>
            <label htmlFor="menu-photo-url" className="label mt-3 block">URL Foto</label>
            <input id="menu-photo-url" value={form.photo} onChange={(e) => setForm({ ...form, photo: e.target.value })} placeholder="/food/mie.jpg atau https://..." className="input mt-1.5 text-xs" />
            <p className="label mt-3">Pilih Cepat Dari Galeri</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {PHOTO_PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => setForm({ ...form, photo: p })} aria-label={`Pakai foto ${p}`} className={`overflow-hidden rounded-lg border-2 ${form.photo === p ? 'border-primary' : 'border-transparent hover:border-line'}`}>
                  <FoodImage src={p} alt="" className="aspect-square w-full" />
                </button>
              ))}
            </div>
          </div>

          {/* Fields */}
          <div className="min-w-0 space-y-4">
            {formError && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-danger-dark">
                <AlertCircle size={16} strokeWidth={1.75} className="mt-px shrink-0" /> <span>{formError}</span>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="menu-sku" className="label">SKU Menu</label>
                <input id="menu-sku" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })} placeholder="MN-030" className="input mt-1.5 font-display text-sm font-bold uppercase" />
                <p className="mt-1 text-[10px] text-ink-3">Otomatis dari nomor terakhir. Ubah bila perlu; SKU duplikat ditolak.</p>
              </div>
              <div>
                <label htmlFor="menu-name" className="label">Nama Menu</label>
                <input id="menu-name" ref={nameRef} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} placeholder="Contoh: Bakmi Pedas Gila" className="input mt-1.5 text-sm" />
              </div>
              <div>
                <label htmlFor="menu-category" className="label">Kategori</label>
                <select id="menu-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input mt-1.5 text-sm">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="menu-station" className="label">Stasiun Dapur</label>
                <select id="menu-station" value={form.station} onChange={(e) => setForm({ ...form, station: e.target.value as Station })} className="input mt-1.5 text-sm">
                  {STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="menu-desc" className="label">Deskripsi Menu</label>
                <span className="font-display text-[11px] text-ink-3">{form.description.length}/250</span>
              </div>
              <textarea id="menu-desc" rows={2} maxLength={250} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value.slice(0, 250) })} placeholder="Ceritakan rasa dan isi menu singkat..." className="input mt-1.5 resize-none text-sm" />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="menu-hpp" className="label">HPP (Rp)</label>
                <input id="menu-hpp" type="number" min={0} inputMode="numeric" value={form.hpp} onChange={(e) => setForm({ ...form, hpp: e.target.value })} placeholder="16000" className="input mt-1.5 font-display text-sm" />
              </div>
              <div>
                <label htmlFor="menu-price" className="label">Harga Jual (Rp)</label>
                <input id="menu-price" type="number" min={0} inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="32000" className="input mt-1.5 font-display text-sm" />
              </div>
              <div>
                <label htmlFor="menu-stock" className="label">Stok Porsi Harian</label>
                <input id="menu-stock" type="number" min={0} inputMode="numeric" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="20" className="input mt-1.5 font-display text-sm" />
              </div>
            </div>

            <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-3 ${profitPreview < 0 ? 'border-danger/30 bg-danger-soft' : 'border-success/25 bg-success-soft/60'}`}>
              <div>
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Estimasi Laba per Porsi</p>
                <p className={`mt-0.5 font-display text-lg font-bold ${profitPreview < 0 ? 'text-danger-dark' : 'text-success-dark'}`}>{rupiah(profitPreview)}</p>
              </div>
              <div className="text-right">
                <p className="font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-3">Margin</p>
                <p className={`mt-0.5 font-display text-lg font-bold ${marginPreview < 0 ? 'text-danger-dark' : 'text-success-dark'}`}>{marginPreview}%</p>
              </div>
              {profitPreview < 0 && <p className="w-full text-[11px] font-semibold text-danger-dark">Harga jual di bawah HPP — margin negatif tidak dapat disimpan.</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="menu-modifier" className="label">Grup Modifier</label>
                <select id="menu-modifier" value={form.modifierTemplate} onChange={(e) => setForm({ ...form, modifierTemplate: e.target.value as FormState['modifierTemplate'] })} className="input mt-1.5 text-sm">
                  <option value="">Tanpa modifier (langsung tambah)</option>
                  <option value="sosis">Sosis — pilih goreng / rebus</option>
                  <option value="gyoza-dua">Gyoza Dua Sajian — pilih goreng / rebus</option>
                  <option value="gyoza-kuah">Gyoza Kuah — pilih ori / pedas / laksa</option>
                </select>
              </div>
              <div>
                <label htmlFor="menu-bestseller" className="label">Label Best Seller <span className="font-normal text-ink-3">(opsional)</span></label>
                <input id="menu-bestseller" value={form.bestSeller} onChange={(e) => setForm({ ...form, bestSeller: e.target.value })} maxLength={28} placeholder="Best Seller #3" className="input mt-1.5 text-sm" />
              </div>
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-soft bg-panel/50 px-3.5 py-2.5">
              <span>
                <span className="block text-[13px] font-bold text-ink">Aktifkan di POS &amp; QR Pelanggan</span>
                <span className="mt-0.5 block text-[11px] text-ink-3">Jika nonaktif atau stok 0, menu langsung terkunci di Kasir &amp; Pelanggan.</span>
              </span>
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-5 w-5 accent-[#85101F]" />
            </label>
          </div>
        </div>
      </Modal>

      {/* OWN-04 delete modal */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Hapus Menu dari Katalog?" size="lg"
        subtitle={deleteTarget ? `${deleteTarget.sku} · ${deleteTarget.name}` : undefined}
        footer={<button type="button" onClick={() => setDeleteTarget(null)} className="btn btn-secondary w-full">Batal</button>}
      >
        {deleteTarget && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink-2">Pilih cara menghapus menu ini. Riwayat transaksi yang sudah tercatat tidak akan berubah pada kedua opsi.</p>
            <button type="button" onClick={() => archiveMenu(deleteTarget)} className="flex w-full items-start gap-3 rounded-xl border-2 border-primary bg-process-soft/40 p-3.5 text-left transition-colors hover:bg-process-soft">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><Archive size={19} strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-ink">Arsipkan / Nonaktifkan <span className="badge bg-primary text-white">Disarankan</span></span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">Menu langsung hilang dari Kasir &amp; Pelanggan, tetapi data menu dan riwayat transaksi tetap tersimpan. Bisa diaktifkan kembali kapan saja.</span>
              </span>
            </button>
            <button type="button" onClick={() => permanentDelete(deleteTarget)} className="flex w-full items-start gap-3 rounded-xl border border-danger/30 bg-white p-3.5 text-left transition-colors hover:bg-danger-soft/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger"><Trash2 size={19} strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold text-danger-dark">Hapus Permanen</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">Menu dihapus dari katalog secara permanen dan tidak bisa dikembalikan. Transaksi lama tetap utuh karena menyimpan salinan item.</span>
              </span>
            </button>
          </div>
        )}
      </Modal>
    </OwnerShell>
  )
}
