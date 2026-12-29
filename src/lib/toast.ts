export type ToastTone = 'success' | 'error' | 'info'
export interface ToastItem { id: number; message: string; tone: ToastTone }

let toasts: ToastItem[] = []
let seq = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(message: string, tone: ToastTone = 'success', duration = 3600) {
  const id = seq++
  toasts = [...toasts, { id, message, tone }]
  emit()
  window.setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    emit()
  }, duration)
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

export function subscribeToast(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function getToasts() {
  return toasts
}
