import { useEffect, useRef, useState } from 'react'
import { Clock3, Search, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { dateKeyOf, dateShort, timeHM } from '../lib/format'
import type { LogType } from '../lib/types'

const LOG_TYPES: Array<{ key: 'semua' | LogType; label: string }> = [
  { key: 'semua', label: 'Semua' }, { key: 'menu', label: 'Menu' }, { key: 'stok', label: 'Stok' }, { key: 'verifikasi', label: 'Verifikasi' },
  { key: 'transaksi', label: 'Transaksi' }, { key: 'kds', label: 'KDS' }, { key: 'pegawai', label: 'Pegawai' }, { key: 'bantuan', label: 'Bantuan' }, { key: 'sistem', label: 'Sistem' },
]

/* Log Aktivitas Shift drawer [TANPA DESAIN] — dipakai di semua halaman Owner lewat OwnerShell. */
export function LogDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore()
  const [type, setType] = useState<'semua' | LogType>('semua')
  const [search, setSearch] = useState('')
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => panelRef.current?.focus(), 60)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])

  const q = search.trim().toLowerCase()
  const logs = store.logs.filter((l) => (type === 'semua' || l.type === type) && (!q || `${l.actor} ${l.message} ${l.id}`.toLowerCase().includes(q)))

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-black/40 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Log Aktivitas Shift" className="animate-fadeIn flex h-full w-full max-w-md flex-col bg-white shadow-modal outline-none">
        <div className="flex items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">Log Aktivitas Shift</h2>
            <p className="mt-0.5 text-xs text-ink-3">Jejak audit perubahan menu, stok, verifikasi, transaksi, dan KDS.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup log aktivitas" className="icon-btn -mr-1.5"><X size={18} strokeWidth={1.75} /></button>
        </div>
        <div className="border-b border-line-soft px-5 py-3">
          <div className="relative">
            <Search size={15} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari aktivitas, aktor, atau ID log..." aria-label="Cari log" className="input !min-h-[40px] pl-9 text-xs" />
          </div>
          <div className="scroll-thin mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {LOG_TYPES.map((t) => (
              <button key={t.key} type="button" onClick={() => setType(t.key)} aria-pressed={type === t.key} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${type === t.key ? 'bg-primary text-white' : 'bg-panel text-ink-2 hover:bg-panel-2'}`}>{t.label}</button>
            ))}
          </div>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">
          {logs.length === 0 ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-panel text-ink-3"><Clock3 size={26} strokeWidth={1.75} /></div>
              <p className="mt-3 text-sm font-bold text-ink-2">Belum ada aktivitas yang cocok</p>
              <p className="mt-1 text-xs text-ink-3">Ubah filter jenis log atau kata kunci pencarian.</p>
            </div>
          ) : (
            <ol className="space-y-3">
              {logs.map((l) => (
                <li key={l.id} className="flex gap-3">
                  <div className="flex flex-col items-center pt-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                    <span className="mt-1 w-px flex-1 bg-line-soft" />
                  </div>
                  <div className="min-w-0 flex-1 rounded-xl border border-line-soft bg-panel/40 px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="badge bg-white text-ink-2">{l.type.toUpperCase()}</span>
                      <span className="font-display text-[10px] font-semibold text-ink-3">{timeHM(l.at)} WIB · {dateShort(dateKeyOf(l.at))}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink">{l.message}</p>
                    <p className="mt-1 text-[11px] font-semibold text-ink-3">oleh {l.actor} <span className="font-display font-normal">· {l.id}</span></p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="border-t border-line-soft bg-panel/40 px-5 py-3 text-[11px] text-ink-3">Menampilkan {logs.length} dari {store.logs.length} log · maksimal 300 entri terakhir.</div>
      </div>
    </div>
  )
}
