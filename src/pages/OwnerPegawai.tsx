import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, Check, Dices, Eye, EyeOff, Info, Pencil, Plus, Search, SearchX, ShieldCheck, Snowflake, Trash2, UserCheck, UserRound, Users, UserX,
} from 'lucide-react'
import { OwnerShell } from '../components/Shell'
import { Modal } from '../components/Modal'
import { useStore, setStore, pushLog, nextStaffId } from '../lib/store'
import { useSession } from '../lib/auth'
import { lastActiveLabel, pad2, roleLabel, waLink } from '../lib/format'
import { normalize } from '../lib/files'
import { toast } from '../lib/toast'
import type { Access, Employee, Role } from '../lib/types'

type RoleTab = 'semua' | Role
type ShiftFilter = 'semua' | 'Shift 1' | 'Shift 2' | 'Semua Shift'
type StatusFilter = 'semua' | 'aktif' | 'nonaktif'

const ROLE_TABS: Array<{ key: RoleTab; label: string }> = [
  { key: 'semua', label: 'Semua Peran' }, { key: 'owner', label: 'Owner' }, { key: 'kasir', label: 'Kasir' }, { key: 'dapur', label: 'Dapur' }, { key: 'produksi', label: 'Produksi & Bar' },
]
const STATIONS_BY_ROLE: Record<Role, string[]> = {
  owner: ['Owner'], kasir: ['Kasir / Front'], dapur: ['Wok & Kuah', 'Mie & Chili', 'Fryer', 'Bar', 'Mie & Fryer'], produksi: ['Bar', 'Produksi & Bar'],
}
const ACCESS_TEMPLATES: Record<Access['template'], Omit<Access, 'template'>> = {
  'Kasir Standar': { kasir: true, sensitif: false, laporan: false },
  Supervisor: { kasir: true, sensitif: true, laporan: true },
  Kustom: { kasir: false, sensitif: false, laporan: false },
}

interface StaffForm {
  name: string
  whatsapp: string
  role: Role
  station: string
  shift: Employee['shift']
  pin: string
  status: Employee['status']
  template: Access['template']
  aksesKasir: boolean
  sensitif: boolean
  laporan: boolean
}

const EMPTY_FORM: StaffForm = {
  name: '', whatsapp: '', role: 'kasir', station: 'Kasir / Front', shift: 'Shift 1', pin: '',
  status: 'aktif', template: 'Kasir Standar', aksesKasir: true, sensitif: false, laporan: false,
}

function roleTitleOf(role: Role, station: string) {
  if (role === 'owner') return 'Owner'
  if (role === 'kasir') return 'Kasir'
  if (role === 'produksi') return 'Produksi & Bar'
  return `Dapur (${station})`
}

function makeUsername(name: string, existing: Employee[]) {
  const base = normalize(name).replace(/[^a-z0-9]/g, '') || 'staf'
  let candidate = base
  let n = 2
  while (existing.some((e) => e.username === candidate)) { candidate = `${base}${n}`; n += 1 }
  return candidate
}

function randomPin(existing: Employee[], exceptId?: string) {
  const taken = new Set(existing.filter((e) => e.id !== exceptId).map((e) => e.pin))
  for (let i = 0; i < 50; i += 1) {
    const pin = String(Math.floor(100000 + Math.random() * 900000))
    if (!taken.has(pin)) return pin
  }
  return ''
}

function SkeletonPegawai() {
  return (
    <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6" aria-busy="true" aria-label="Memuat data pegawai">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="skeleton h-7 w-56" /><div className="skeleton mt-2 h-3 w-80" /></div>
        <div className="skeleton h-10 w-40 rounded-xl" />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="card space-y-3 p-4"><div className="skeleton h-3 w-24" /><div className="skeleton h-8 w-16" /><div className="skeleton h-3 w-32" /></div>)}</div>
      <div className="card mt-5 overflow-hidden">
        <div className="flex flex-wrap gap-2 border-b border-line-soft p-4"><div className="skeleton h-9 w-28 rounded-full" /><div className="skeleton h-9 w-24 rounded-full" /><div className="skeleton h-9 w-24 rounded-full" /><div className="skeleton ml-auto h-9 w-56 rounded-xl" /></div>
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="flex items-center gap-4 border-b border-line-soft px-4 py-4"><div className="skeleton h-10 w-10 rounded-full" /><div className="skeleton h-4 w-44" /><div className="skeleton h-4 w-24" /><div className="skeleton ml-auto h-4 w-28" /><div className="skeleton h-8 w-20" /></div>)}
      </div>
    </div>
  )
}

export default function OwnerPegawai() {
  const store = useStore()
  const session = useSession()
  const actor = store.employees.find((e) => e.id === session?.empId)?.name || 'Owner'
  const stateParam = useMemo(() => new URLSearchParams(window.location.search).get('state') || '', [])
  const slow = stateParam === 'loading'
  const forceEmpty = stateParam === 'empty'
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<RoleTab>('semua')
  const [search, setSearch] = useState(stateParam === 'nihil' ? 'pegawai yang tidak ada' : '')
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>('semua')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua')
  const [revealId, setRevealId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<StaffForm>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Employee | null>(null)

  useEffect(() => {
    if (slow) { setLoading(true); return }
    const t = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(t)
  }, [slow])

  useEffect(() => {
    if (!revealId) return
    const t = window.setTimeout(() => setRevealId(null), 6000)
    return () => window.clearTimeout(t)
  }, [revealId])

  const all = forceEmpty ? [] : store.employees
  const counts = useMemo(() => ({
    total: all.length,
    aktif: all.filter((e) => e.status === 'aktif').length,
    nonaktif: all.filter((e) => e.status === 'nonaktif').length,
    sensitif: all.filter((e) => e.access.sensitif).length,
  }), [all])

  const q = normalize(search)
  const filtered = useMemo(() => {
    return all.filter((e) => {
      if (tab !== 'semua' && e.role !== tab) return false
      if (shiftFilter !== 'semua' && e.shift !== shiftFilter) return false
      if (statusFilter !== 'semua' && e.status !== statusFilter) return false
      if (!q) return true
      const hay = normalize(`${e.name} ${e.id} ${e.username} ${e.roleTitle} ${e.station} ${e.shift} ${roleLabel(e)}`)
      return q.split(/\s+/).every((w) => hay.includes(w))
    }).sort((a, b) => a.id.localeCompare(b.id))
  }, [all, tab, shiftFilter, statusFilter, q])

  const filtersActive = tab !== 'semua' || shiftFilter !== 'semua' || statusFilter !== 'semua' || !!q
  const resetFilters = () => { setTab('semua'); setShiftFilter('semua'); setStatusFilter('semua'); setSearch('') }

  const openCreate = () => {
    setEditingId(null); setFormError(null)
    setForm({ ...EMPTY_FORM, pin: randomPin(store.employees), template: 'Kasir Standar', aksesKasir: true, sensitif: false, laporan: false })
    setModalOpen(true)
  }

  const openEdit = (e: Employee) => {
    setEditingId(e.id); setFormError(null)
    setForm({
      name: e.name, whatsapp: e.whatsapp, role: e.role, station: e.station, shift: e.shift, pin: e.pin, status: e.status,
      template: e.access.template, aksesKasir: e.access.kasir, sensitif: e.access.sensitif, laporan: e.access.laporan,
    })
    setModalOpen(true)
  }

  const applyTemplate = (template: Access['template']) => {
    if (template === 'Kustom') { setForm((f) => ({ ...f, template })); return }
    const preset = ACCESS_TEMPLATES[template]
    setForm((f) => ({ ...f, template, aksesKasir: preset.kasir, sensitif: preset.sensitif, laporan: preset.laporan }))
  }

  const toggleAccess = (key: 'aksesKasir' | 'sensitif' | 'laporan') => {
    setForm((f) => {
      const next = { ...f, [key]: !f[key] }
      const match = (Object.keys(ACCESS_TEMPLATES) as Array<Access['template']>).find((t) => {
        const p = ACCESS_TEMPLATES[t]
        return p.kasir === next.aksesKasir && p.sensitif === next.sensitif && p.laporan === next.laporan
      })
      return { ...next, template: match || 'Kustom' }
    })
  }

  const changeRole = (role: Role) => {
    const stations = STATIONS_BY_ROLE[role]
    setForm((f) => ({
      ...f, role, station: stations[0], shift: role === 'owner' ? 'Semua Shift' : f.shift,
      template: role === 'owner' ? 'Supervisor' : f.template,
      aksesKasir: role === 'owner' ? true : f.aksesKasir,
    }))
  }

  const saveStaff = () => {
    const name = form.name.trim()
    const wa = form.whatsapp.replace(/[^\d+]/g, '')
    const pin = form.pin.trim()
    if (!name) return setFormError('Nama lengkap wajib diisi.')
    if (wa.length < 9) return setFormError('Nomor WhatsApp tidak valid. Gunakan minimal 9 digit angka.')
    if (!/^\d{6}$/.test(pin)) return setFormError('PIN harus 6 digit angka.')
    const dup = store.employees.find((e) => e.pin === pin && e.id !== editingId)
    if (dup) {
      const suggestion = randomPin(store.employees, editingId || undefined)
      return setFormError(`PIN ${pin} sudah dipakai oleh ${dup.name} (${dup.id}). Gunakan PIN lain, misalnya ${suggestion}.`)
    }
    const access: Access = { kasir: form.aksesKasir, sensitif: form.sensitif, laporan: form.laporan, template: form.template }
    const wasEditing = !!editingId
    let newId = ''
    setStore((d) => {
      if (editingId) {
        const e = d.employees.find((x) => x.id === editingId)
        if (!e) return
        const before = e.name
        e.name = name; e.whatsapp = wa; e.role = form.role; e.roleTitle = roleTitleOf(form.role, form.station); e.station = form.station
        e.shift = form.shift; e.pin = pin; e.status = form.status; e.access = access
        pushLog(d, actor, 'pegawai', `Data pegawai ${e.id} ${before} diperbarui (${roleLabel(e)} · ${e.shift} · ${e.status}).`)
      } else {
        newId = nextStaffId(d)
        const username = makeUsername(name, d.employees)
        const emp: Employee = {
          id: newId, name, role: form.role, roleTitle: roleTitleOf(form.role, form.station), username, password: `${username}123`,
          pin, station: form.station, shift: form.shift, status: form.status, whatsapp: wa, lastActive: new Date().toISOString(), access,
        }
        d.employees.push(emp)
        pushLog(d, actor, 'pegawai', `Pegawai baru ${emp.id} ${emp.name} (${roleLabel(emp)} · ${emp.shift}) ditambahkan.`)
      }
    })
    setModalOpen(false); setEditingId(null)
    toast(wasEditing ? `Data pegawai ${name} berhasil diperbarui.` : `Pegawai baru ${name}${newId ? ` (${newId})` : ''} berhasil ditambahkan.`, 'success', 3200)
  }

  const freezeStaff = (e: Employee) => {
    setStore((d) => {
      const x = d.employees.find((k) => k.id === e.id)
      if (!x) return
      x.status = 'nonaktif'
      pushLog(d, actor, 'pegawai', `Pegawai ${x.id} ${x.name} dibekukan (nonaktif) — akses masuk dicabut sementara.`)
    })
    setDeactivateTarget(null)
    toast(`${e.name} dibekukan. Akun nonaktif dan dapat diaktifkan kembali kapan saja.`, 'success', 3000)
  }

  const deleteStaff = (e: Employee) => {
    setStore((d) => {
      d.employees = d.employees.filter((k) => k.id !== e.id)
      pushLog(d, actor, 'pegawai', `Pegawai ${e.id} ${e.name} dihapus permanen dari daftar staf.`)
    })
    setDeactivateTarget(null)
    toast(`${e.name} dihapus permanen dari daftar pegawai.`, 'success', 2800)
  }

  const toggleStatusQuick = (e: Employee) => {
    setStore((d) => {
      const x = d.employees.find((k) => k.id === e.id)
      if (!x) return
      x.status = x.status === 'aktif' ? 'nonaktif' : 'aktif'
      pushLog(d, actor, 'pegawai', `Status pegawai ${x.id} ${x.name} diubah menjadi ${x.status.toUpperCase()}.`)
    })
    toast(`${e.name} kini ${e.status === 'aktif' ? 'nonaktif' : 'aktif'}.`, 'info', 2400)
  }

  if (loading || slow) return <OwnerShell active="pegawai"><SkeletonPegawai /></OwnerShell>

  const roleBadgeCls = (role: Role) => role === 'owner' ? 'bg-primary text-white' : role === 'kasir' ? 'bg-process-soft text-process' : role === 'dapur' ? 'bg-panel-2 text-ink-2' : 'bg-success-soft text-success-dark'
  const roleCount = (r: RoleTab) => r === 'semua' ? all.length : all.filter((e) => e.role === r).length
  const suggestionPin = formError && /PIN/.test(formError) ? randomPin(store.employees, editingId || undefined) : ''

  return (
    <OwnerShell active="pegawai">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">Kelola Pegawai &amp; Staf</h1>
            <p className="mt-1 text-xs leading-relaxed text-ink-3 sm:text-[13px]">Atur akun, peran, shift, PIN kasir, dan hak akses seluruh tim Kedai Kuah Kuwi.</p>
          </div>
          <button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={16} strokeWidth={2.25} /> Tambah Pegawai</button>
        </div>

        {/* 4 kartu ringkasan */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Total Pegawai</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-ink">{counts.total}</p><p className="mt-1.5 text-[11px] text-ink-3">Terdaftar di sistem</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-white"><Users size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Aktif</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-success-dark">{counts.aktif}</p><p className="mt-1.5 text-[11px] text-ink-3">Dapat login &amp; bertugas</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-success-soft text-success"><UserCheck size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Dibekukan</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-process">{counts.nonaktif}</p><p className="mt-1.5 text-[11px] text-ink-3">Nonaktif sementara</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-process-soft text-process"><Snowflake size={22} strokeWidth={1.75} /></span>
          </div>
          <div className="card flex items-center justify-between gap-3 p-4">
            <div><p className="label">Akses Sensitif</p><p className="mt-1 font-display text-[30px] font-bold leading-none text-ink">{counts.sensitif}</p><p className="mt-1.5 text-[11px] text-ink-3">Diskon, void, buka laci</p></div>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-panel-2 text-ink-2"><ShieldCheck size={22} strokeWidth={1.75} /></span>
          </div>
        </div>

        {all.length === 0 ? (
          /* OWN-25 empty */
          <div className="card mt-5 p-8 text-center sm:p-12">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-process-soft text-primary"><UserRound size={30} strokeWidth={1.75} /></div>
            <h2 className="mt-3 text-lg font-extrabold text-ink">Belum ada data pegawai</h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Tambahkan anggota tim pertama untuk mulai mengatur akun kasir, dapur, dan produksi.</p>
            <button type="button" onClick={openCreate} className="btn btn-primary btn-sm mt-4"><Plus size={15} strokeWidth={2.25} /> Tambah Pegawai Pertama</button>
          </div>
        ) : (
          <div className="card mt-5 overflow-hidden">
            <div className="border-b border-line-soft px-3 pt-3 sm:px-4">
              <div className="scroll-thin flex gap-1.5 overflow-x-auto pb-2.5" role="tablist" aria-label="Peran pegawai">
                {ROLE_TABS.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`pill-tab shrink-0 border ${tab === t.key ? 'border-primary bg-primary text-white' : 'border-line-soft bg-panel/60 text-ink-2 hover:bg-panel'}`}>
                    {t.label} <span className={`rounded-full px-1.5 py-px font-display text-[10px] ${tab === t.key ? 'bg-white/20 text-white' : 'bg-white text-ink-3'}`}>{roleCount(t.key)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-3 sm:px-4">
              <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
                <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, ID, atau stasiun..." aria-label="Cari pegawai" className="input !min-h-[40px] pl-9 text-xs" />
              </div>
              <select value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value as ShiftFilter)} aria-label="Filter shift" className="input !min-h-[40px] w-auto min-w-[130px] flex-none !py-1.5 text-xs font-bold">
                <option value="semua">Shift: Semua</option><option value="Shift 1">Shift 1 · 11.00–15.00</option><option value="Shift 2">Shift 2 · 15.00–20.00</option><option value="Semua Shift">Semua Shift</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)} aria-label="Filter status" className="input !min-h-[40px] w-auto min-w-[125px] flex-none !py-1.5 text-xs font-bold">
                <option value="semua">Status: Semua</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
              </select>
              {filtersActive && <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm !min-h-[40px]"><XIcon /> Reset</button>}
            </div>

            {filtered.length === 0 ? (
              /* OWN-24 search zero */
              <div className="px-4 py-10 text-center sm:py-14">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><SearchX size={26} strokeWidth={1.75} /></div>
                <h3 className="mt-3 text-base font-extrabold text-ink">Tidak ada pegawai yang cocok{q ? <> dengan “{search.trim()}”</> : null}</h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-3">Coba kata kunci lain atau reset filter peran, shift, dan status.</p>
                <button type="button" onClick={resetFilters} className="btn btn-secondary btn-sm mt-4">Reset Pencarian &amp; Filter</button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-line-soft bg-panel/60 font-display text-[10px] uppercase tracking-[0.06em] text-ink-3">
                      <th className="px-4 py-3 font-bold">Nama &amp; ID</th>
                      <th className="px-3 py-3 font-bold">Peran</th>
                      <th className="px-3 py-3 font-bold">Stasiun &amp; Shift</th>
                      <th className="px-3 py-3 font-bold">PIN</th>
                      <th className="px-3 py-3 text-center font-bold">Status</th>
                      <th className="px-3 py-3 font-bold">Terakhir Aktif</th>
                      <th className="px-4 py-3 text-right font-bold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e) => {
                      const self = e.id === session?.empId
                      const protectedOwner = e.role === 'owner'
                      const revealed = revealId === e.id
                      return (
                        <tr key={e.id} className="border-b border-line-soft last:border-0 hover:bg-panel/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${e.status === 'aktif' ? 'bg-primary text-white' : 'bg-panel-4 text-ink-3'}`}>{e.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}</div>
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-extrabold text-ink">{e.name}{self ? <span className="ml-1.5 font-normal text-[10px] text-ink-3">(Anda)</span> : null}</p>
                                <p className="mt-0.5 font-display text-[10px] font-semibold tracking-wide text-ink-3">{e.id} · @{e.username}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3"><span className={`badge ${roleBadgeCls(e.role)}`}>{roleLabel(e)}</span><p className="mt-1 text-[10px] text-ink-3">{e.roleTitle}</p></td>
                          <td className="px-3 py-3"><p className="font-semibold text-ink-2">{e.station}</p><p className="mt-0.5 text-[10px] text-ink-3">{e.shift}</p></td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-[13px] font-bold tracking-[0.12em] text-ink">{revealed ? e.pin : '••••••'}</span>
                              <button type="button" onClick={() => setRevealId(revealed ? null : e.id)} aria-label={revealed ? `Sembunyikan PIN ${e.name}` : `Tampilkan PIN ${e.name}`} aria-pressed={revealed} className="icon-btn h-8 w-8">{revealed ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}</button>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <button type="button" role="switch" aria-checked={e.status === 'aktif'} disabled={self || protectedOwner} title={protectedOwner ? 'Akun owner utama tidak dapat dinonaktifkan' : self ? 'Tidak dapat menonaktifkan akun sendiri' : undefined}
                              onClick={() => toggleStatusQuick(e)} className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${e.status === 'aktif' ? 'border-success/25 bg-success-soft text-success-dark' : 'border-line bg-panel text-ink-3'}`}>
                              <span className={`h-2 w-2 rounded-full ${e.status === 'aktif' ? 'bg-success' : 'bg-ink-3/50'}`} /> {e.status === 'aktif' ? 'AKTIF' : 'NONAKTIF'}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-ink-2">{lastActiveLabel(e.lastActive)}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <a href={waLink(`Halo ${e.name}, ini dari manajemen Kedai Kuah Kuwi.`)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm !min-h-[34px] !px-2 !text-[11px]" aria-label={`Hubungi ${e.name} via WhatsApp`}>WA</a>
                              <button type="button" onClick={() => openEdit(e)} aria-label={`Edit ${e.name}`} title="Edit data & hak akses" className="icon-btn h-8 w-8"><Pencil size={15} strokeWidth={1.75} /></button>
                              <button type="button" onClick={() => setDeactivateTarget(e)} disabled={protectedOwner || self} aria-label={`Nonaktifkan atau hapus ${e.name}`} title={protectedOwner ? 'Akun owner utama dilindungi' : self ? 'Tidak dapat menghapus akun sendiri' : 'Nonaktifkan / hapus'} className="icon-btn h-8 w-8 hover:!bg-danger-soft hover:!text-danger disabled:opacity-35"><UserX size={15} strokeWidth={1.75} /></button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-line-soft px-4 py-3 text-[11px] text-ink-3">Menampilkan <span className="font-bold text-ink-2">{filtered.length}</span> dari <span className="font-bold text-ink-2">{all.length}</span> pegawai · PIN ditampilkan sementara selama 6 detik.</div>
          </div>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> Akun owner utama dan akun Anda sendiri tidak dapat dibekukan atau dihapus untuk mencegah terkunci dari portal.</p>
      </div>

      {/* OWN-19/20/23 modal */}
      <Modal open={modalOpen} onClose={() => { setModalOpen(false); setFormError(null) }}
        title={editingId ? 'Edit Pegawai' : 'Tambah Pegawai Baru'}
        subtitle={editingId ? `${editingId} · Perbarui data, shift, PIN, atau hak akses.` : 'Lengkapi data pegawai. ID pegawai dibuat otomatis oleh sistem.'}
        size="xl"
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => { setModalOpen(false); setFormError(null) }} className="btn btn-secondary">Batal</button>
            <button type="button" onClick={saveStaff} className="btn btn-primary">{editingId ? 'Simpan Perubahan' : 'Simpan Pegawai'}</button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-xs font-semibold leading-relaxed text-danger-dark">
              <AlertCircle size={16} strokeWidth={1.75} className="mt-px shrink-0" />
              <div className="min-w-0 flex-1">
                <p>{formError}</p>
                {suggestionPin && <button type="button" onClick={() => { setForm({ ...form, pin: suggestionPin }); setFormError(null); toast(`PIN disarankan ${suggestionPin} dipakai.`, 'info', 2000) }} className="btn btn-secondary btn-sm mt-2"><Dices size={14} strokeWidth={1.75} /> Pakai Saran PIN {suggestionPin}</button>}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-name" className="label">Nama Lengkap</label>
              <input id="staff-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} placeholder="Contoh: Dewi Lestari" className="input mt-1.5 text-sm" />
            </div>
            <div>
              <label htmlFor="staff-wa" className="label">Nomor WhatsApp</label>
              <input id="staff-wa" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} inputMode="tel" placeholder="0812xxxxxxx" className="input mt-1.5 font-display text-sm" />
            </div>
            <div>
              <label htmlFor="staff-id" className="label">ID Pegawai <span className="font-normal text-ink-3">(otomatis)</span></label>
              <input id="staff-id" value={editingId || `STF-${String(store.counters.staff).padStart(3, '0')}`} readOnly disabled className="input mt-1.5 bg-panel font-display text-sm font-bold disabled:opacity-80" />
            </div>
            <div>
              <label htmlFor="staff-role" className="label">Peran</label>
              <select id="staff-role" value={form.role} onChange={(e) => changeRole(e.target.value as Role)} className="input mt-1.5 text-sm">
                <option value="kasir">Kasir</option><option value="dapur">Dapur</option><option value="produksi">Produksi &amp; Bar</option><option value="owner">Owner</option>
              </select>
            </div>
            <div>
              <label htmlFor="staff-station" className="label">Stasiun Tugas</label>
              <select id="staff-station" value={form.station} onChange={(e) => setForm({ ...form, station: e.target.value })} className="input mt-1.5 text-sm">
                {STATIONS_BY_ROLE[form.role].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="staff-shift" className="label">Shift Kerja</label>
              <select id="staff-shift" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value as Employee['shift'] })} className="input mt-1.5 text-sm">
                <option value="Shift 1">Shift 1 · 11.00–15.00</option><option value="Shift 2">Shift 2 · 15.00–20.00</option><option value="Semua Shift">Semua Shift</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="staff-pin" className="label">PIN 6 Digit</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <input id="staff-pin" value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} inputMode="numeric" maxLength={6} placeholder="6 digit angka" className="input !w-[180px] font-display text-base font-bold tracking-[0.3em]" />
              <button type="button" onClick={() => setForm({ ...form, pin: randomPin(store.employees, editingId || undefined) })} className="btn btn-secondary btn-sm !min-h-[44px]"><Dices size={15} strokeWidth={1.75} /> Acak PIN</button>
            </div>
            <p className="mt-1 text-[11px] text-ink-3">PIN dipakai untuk konfirmasi cepat di layar kasir. PIN duplikat antar pegawai ditolak.</p>
          </div>

          {/* OWN-20 hak akses */}
          <div className="rounded-xl border border-line-soft bg-panel/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-extrabold text-ink">Hak Akses</p>
                <p className="mt-0.5 text-[11px] text-ink-3">Pilih template atau atur izin secara manual.</p>
              </div>
              <select value={form.template} onChange={(e) => applyTemplate(e.target.value as Access['template'])} aria-label="Template hak akses" className="input !min-h-[38px] w-auto min-w-[160px] flex-none !py-1.5 text-xs font-bold">
                <option value="Kasir Standar">Kasir Standar</option><option value="Supervisor">Supervisor</option><option value="Kustom">Kustom</option>
              </select>
            </div>
            <div className="mt-3 space-y-2">
              {([
                { key: 'aksesKasir' as const, title: 'Operasional Kasir', desc: 'Transaksi POS, verifikasi pembayaran, dan buka antrean.' },
                { key: 'sensitif' as const, title: 'Kewenangan Sensitif', desc: 'Diskon maks 10%, void transaksi, dan buka laci kas.' },
                { key: 'laporan' as const, title: 'Akses Laporan', desc: 'Melihat laporan penjualan, rekap kas, dan ekspor data.' },
              ]).map((a) => (
                <label key={a.key} className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-lg border border-line-soft bg-white px-3 py-2.5">
                  <span><span className="block text-xs font-bold text-ink">{a.title}</span><span className="mt-0.5 block text-[11px] text-ink-3">{a.desc}</span></span>
                  <input type="checkbox" checked={form[a.key]} onChange={() => toggleAccess(a.key)} className="h-5 w-5 shrink-0 accent-[#85101F]" />
                </label>
              ))}
            </div>
          </div>

          {editingId && (
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-soft px-3.5 py-2.5">
              <span><span className="block text-[13px] font-bold text-ink">Akun Aktif</span><span className="mt-0.5 block text-[11px] text-ink-3">Nonaktifkan untuk membekukan akses masuk pegawai.</span></span>
              <input type="checkbox" checked={form.status === 'aktif'} disabled={editingId === session?.empId || form.role === 'owner'} onChange={(e) => setForm({ ...form, status: e.target.checked ? 'aktif' : 'nonaktif' })} className="h-5 w-5 accent-[#85101F] disabled:opacity-50" />
            </label>
          )}
        </div>
      </Modal>

      {/* OWN-21 nonaktifkan modal */}
      <Modal open={!!deactivateTarget} onClose={() => setDeactivateTarget(null)} title="Nonaktifkan Pegawai?" size="lg"
        subtitle={deactivateTarget ? `${deactivateTarget.id} · ${deactivateTarget.name} (${roleLabel(deactivateTarget)})` : undefined}
        footer={<button type="button" onClick={() => setDeactivateTarget(null)} className="btn btn-secondary w-full">Batal</button>}
      >
        {deactivateTarget && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink-2">Pilih tindakan untuk pegawai ini. Sebagai alternatif aman, gunakan <span className="font-bold text-ink">Bekukan</span> agar akun bisa diaktifkan kembali.</p>
            <button type="button" onClick={() => freezeStaff(deactivateTarget)} className="flex w-full items-start gap-3 rounded-xl border-2 border-primary bg-process-soft/40 p-3.5 text-left transition-colors hover:bg-process-soft">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><Snowflake size={19} strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-ink">Bekukan Akun <span className="badge bg-primary text-white">Disarankan</span></span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">Status berubah menjadi NONAKTIF dan pegawai tidak bisa masuk. Data, riwayat, dan hak akses tetap tersimpan dan bisa diaktifkan kembali kapan saja.</span>
              </span>
            </button>
            <button type="button" onClick={() => deleteStaff(deactivateTarget)} className="flex w-full items-start gap-3 rounded-xl border border-danger/30 bg-white p-3.5 text-left transition-colors hover:bg-danger-soft/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger"><Trash2 size={19} strokeWidth={1.75} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold text-danger-dark">Hapus Permanen</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">Pegawai dihapus dari daftar staf secara permanen. Riwayat transaksi yang pernah diproses tetap tersimpan dengan nama kasir.</span>
              </span>
            </button>
          </div>
        )}
      </Modal>
    </OwnerShell>
  )
}

function XIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
}
