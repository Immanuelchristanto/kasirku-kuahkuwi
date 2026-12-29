import { useSyncExternalStore } from 'react'
import type { Session } from './types'
import { setStore } from './store'

export const SESSION_KEY = 'kasirku_session_v1'
export const EXPIRED_KEY = 'kasirku_expired_v1'
export const IDLE_MS = 60 * 60 * 1000

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    if (typeof s?.empId === 'string' && typeof s?.lastActive === 'number') return s
  } catch { /* ignore */ }
  return null
}

// "Buka di Tab Baru" (Demo Dock): sessionStorage is per tab, so the opener hands its empId over in the URL hash.
// ponytail: demo-only handoff — the whole auth layer is client-side anyway. Replace with a real token when a backend exists.
function adoptSessionFromHash() {
  try {
    const m = window.location.hash.match(/kasirku-session=([A-Za-z0-9_-]+)/)
    if (!m) return
    if (!sessionStorage.getItem(SESSION_KEY)) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ empId: decodeURIComponent(m[1]), lastActive: Date.now() }))
    }
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  } catch { /* ignore */ }
}
adoptSessionFromHash()

let session: Session | null = loadSession()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
const getSnapshot = () => session

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function getSession() {
  return session
}

function save(next: Session | null) {
  session = next
  try {
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
  emit()
}

export function loginAs(empId: string) {
  save({ empId, lastActive: Date.now() })
  setStore((d) => {
    const emp = d.employees.find((e) => e.id === empId)
    if (emp) emp.lastActive = new Date().toISOString()
  })
}

export function logout() {
  save(null)
}

export function touchSession() {
  if (!session) return
  const now = Date.now()
  if (now - session.lastActive > 20000) {
    save({ ...session, lastActive: now })
  }
}

export function isSessionExpired(s: Session | null = session, now = Date.now()) {
  return !!s && now - s.lastActive > IDLE_MS
}

export function markExpired() {
  try { sessionStorage.setItem(EXPIRED_KEY, '1') } catch { /* ignore */ }
  save(null)
}

export function consumeExpiredFlag() {
  try {
    const v = sessionStorage.getItem(EXPIRED_KEY) === '1'
    sessionStorage.removeItem(EXPIRED_KEY)
    return v
  } catch { return false }
}
