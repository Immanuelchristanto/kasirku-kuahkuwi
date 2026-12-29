import { useEffect, useState } from 'react'

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

export function useSearchParamState(key: string) {
  const [val, setVal] = useState(() => new URLSearchParams(window.location.search).get(key) || '')
  useEffect(() => { setVal(new URLSearchParams(window.location.search).get(key) || '') }, [key])
  return val
}

/** Periodic re-render helper for timers, e.g. every 1s. */
export function useTick(ms = 1000) {
  return useNow(ms)
}
