import { useSyncExternalStore } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { dismissToast, getToasts, subscribeToast } from '../lib/toast'

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToast, getToasts, getToasts)
  return (
    <div className="fixed top-4 right-4 z-[120] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 print:hidden" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? AlertCircle : Info
        const tone = t.tone === 'success' ? 'border-success/25 bg-success-dark text-white' : t.tone === 'error' ? 'border-danger/30 bg-danger-dark text-white' : 'border-line bg-white text-ink'
        return (
          <div key={t.id} role="status" className={`animate-slideUp flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-semibold shadow-lift ${tone}`}>
            <Icon size={18} strokeWidth={1.75} className="mt-px shrink-0" />
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button onClick={() => dismissToast(t.id)} className="rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Tutup notifikasi">
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
