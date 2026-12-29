import { useEffect, useId, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  onClose?: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  closeOnEsc?: boolean
  hideClose?: boolean
  panelClassName?: string
  headerClassName?: string
  bodyClassName?: string
}

const SIZES: Record<string, string> = {
  sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl', '2xl': 'sm:max-w-4xl',
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', closeOnEsc = true, hideClose, panelClassName = '', headerClassName = '', bodyClassName = '' }: ModalProps) {
  const titleId = useId()
  useEffect(() => {
    if (!open || !closeOnEsc || !onClose) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, closeOnEsc])
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} className={`animate-slideUp relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-modal sm:rounded-2xl ${SIZES[size]} ${panelClassName}`}>
        {(title || !hideClose) && (
          <div className={`flex items-start justify-between gap-4 border-b border-line-soft px-5 py-4 sm:px-6 ${headerClassName}`}>
            <div className="min-w-0">
              {title && <h2 id={titleId} className="text-lg font-extrabold leading-tight text-ink sm:text-xl">{title}</h2>}
              {subtitle && <p className="mt-1 text-xs leading-relaxed text-ink-3">{subtitle}</p>}
            </div>
            {!hideClose && onClose && (
              <button type="button" onClick={onClose} aria-label="Tutup dialog" className="icon-btn -mr-2 -mt-1 shrink-0">
                <X size={18} strokeWidth={1.75} />
              </button>
            )}
          </div>
        )}
        <div className={`scroll-thin flex-1 overflow-y-auto px-5 py-4 sm:px-6 ${bodyClassName}`}>{children}</div>
        {footer && <div className="border-t border-line-soft bg-panel/50 px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>
  )
}

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  maxWidth?: string
  z?: string
}

/** Bottom sheet on mobile, centered dialog on desktop. */
export function Sheet({ open, onClose, title, subtitle, children, footer, maxWidth = 'sm:max-w-lg', z = 'z-[90]' }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className={`fixed inset-0 ${z} flex items-end justify-center bg-black/45 sm:items-center sm:p-6 print:hidden`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" className={`animate-slideUp flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-modal sm:h-auto sm:max-h-[92dvh] sm:rounded-2xl ${maxWidth}`}>
        <div className="flex items-start justify-between gap-3 border-b border-line-soft px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {title && <h2 className="text-base font-extrabold leading-tight text-ink sm:text-lg">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup panel" className="icon-btn -mr-2 -mt-1 shrink-0">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-line-soft bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</div>}
      </div>
    </div>
  )
}
