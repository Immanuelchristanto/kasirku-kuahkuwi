import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle, ArrowRight, BarChart3, ChefHat, Clock3, Eye, EyeOff, LockKeyhole, Loader2, ShieldCheck, Store, UserRound, WifiOff,
} from 'lucide-react'
import { Logo } from '../components/Logo'
import { Modal } from '../components/Modal'
import { consumeExpiredFlag, loginAs, useSession } from '../lib/auth'
import { useStore } from '../lib/store'
import { roleHome } from '../lib/format'
import { toast } from '../lib/toast'

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

interface FieldErrors { username?: string; password?: string }

export default function LoginPage() {
  const store = useStore()
  const session = useSession()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [authError, setAuthError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [verifying, setVerifying] = useState<string | null>(null)
  const [connError, setConnError] = useState(false)
  const [expiredOpen, setExpiredOpen] = useState(() => params.get('expired') === '1')
  const passRef = useRef<HTMLInputElement>(null)
  const userRef = useRef<HTMLInputElement>(null)
  const lastTryRef = useRef<{ u: string; p: string; q?: string }>({ u: '', p: '' })

  // The guard may land on plain /staf before the ?expired=1 navigation wins the race; the flag survives that.
  useEffect(() => {
    if (consumeExpiredFlag()) setExpiredOpen(true)
  }, [])

  useEffect(() => {
    if (session && !verifying) {
      const emp = store.employees.find((e) => e.id === session.empId)
      if (emp && emp.status === 'aktif') navigate(roleHome(emp.role), { replace: true })
    }
  }, [session, store.employees, verifying, navigate])

  const verify = async (rawUser: string, rawPass: string, quick?: string) => {
    if (verifying) return
    setConnError(false)
    setAuthError(null)
    if (!quick) {
      const errs: FieldErrors = {}
      if (!rawUser.trim()) errs.username = 'Username tidak boleh kosong'
      if (!rawPass) errs.password = 'Kata sandi wajib diisi'
      setFieldErrors(errs)
      if (errs.username || errs.password) {
        if (!errs.username) userRef.current?.focus()
        if (!errs.password) passRef.current?.focus()
        return
      }
    }
    lastTryRef.current = { u: rawUser, p: rawPass, q: quick }
    const target = quick || rawUser
    setVerifying(target)
    await sleep(120)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await sleep(500)
      setVerifying(null)
      setConnError(true)
      return
    }
    await sleep(650)
    const emp = store.employees.find((e) => e.username.toLowerCase() === rawUser.trim().toLowerCase() && e.password === rawPass)
    if (!emp) {
      setVerifying(null)
      setAttempts((a) => Math.min(5, a + 1))
      setAuthError('Username atau kata sandi salah')
      setPassword('')
      setFieldErrors({})
      window.setTimeout(() => passRef.current?.focus(), 50)
      return
    }
    if (emp.status !== 'aktif') {
      setVerifying(null)
      setFieldErrors({ password: 'Akun ini sedang dibekukan. Hubungi pemilik kedai.' })
      return
    }
    loginAs(emp.id)
    toast(`Selamat datang, ${emp.name.split(' ')[0]}!`, 'success')
    navigate(roleHome(emp.role), { replace: true })
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (verifying) return
    void verify(username, password)
  }

  const quickLogin = (roleKey: 'kasir' | 'dapur' | 'owner') => {
    if (verifying) return
    const creds = roleKey === 'kasir' ? ['kasir', 'kasir123'] : roleKey === 'dapur' ? ['dapur', 'dapur123'] : ['owner', 'kuahkuwi123']
    setFieldErrors({})
    setAuthError(null)
    setUsername(creds[0])
    setPassword(creds[1])
    setAttempts(0)
    void verify(creds[0], creds[1], `quick-${roleKey}`)
  }

  const closeExpired = () => {
    setExpiredOpen(false)
    if (params.get('expired')) {
      const next = new URLSearchParams(params)
      next.delete('expired')
      setParams(next, { replace: true })
    }
    window.setTimeout(() => userRef.current?.focus(), 60)
  }

  const busy = !!verifying
  const verifyingQuick = verifying?.startsWith('quick-')

  return (
    <div className="relative min-h-[100dvh] bg-panel text-ink">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-process-soft/50 blur-2xl" />
        <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-line-soft/70 blur-2xl" />
        <div className="absolute inset-0 opacity-[0.35]" style={{ backgroundImage: 'radial-gradient(#DFBFBE 0.7px, transparent 0.7px)', backgroundSize: '22px 22px' }} />
      </div>

      <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-[448px] rounded-2xl border border-line-soft bg-white px-6 py-7 shadow-lift sm:px-8 sm:py-8">
          {connError ? (
            <div role="alert">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
                <WifiOff size={28} strokeWidth={1.75} />
              </div>
              <h1 className="mt-4 text-center text-2xl font-extrabold tracking-tight text-ink">Gagal Terhubung ke Server</h1>
              <p className="mt-1.5 text-center text-sm text-ink-2">KASIRKU belum bisa menghubungi server autentikasi Kedai Kuah Kuwi. Periksa 3 hal berikut:</p>
              <ol className="mt-5 space-y-3">
                {[
                  'Pastikan perangkat terhubung ke WiFi kedai atau data seluler yang aktif.',
                  'Muat ulang halaman lalu periksa kembali alamat server KASIRKU.',
                  'Hubungi pemilik kedai bila masalah berlanjut.',
                ].map((t, i) => (
                  <li key={i} className="flex gap-3 rounded-xl border border-line-soft bg-panel/60 px-3.5 py-3 text-sm text-ink-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-display text-xs font-bold text-white">{i + 1}</span>
                    <span className="leading-relaxed">{t}</span>
                  </li>
                ))}
              </ol>
              <button type="button" disabled={busy} onClick={() => { const last = lastTryRef.current; setConnError(false); void verify(last.u, last.p, last.q) }} className="btn btn-primary mt-5 w-full">
                {busy ? <><Loader2 size={16} className="animate-spin" /> Menghubungkan...</> : 'Hubungkan Ulang'}
              </button>
              <button type="button" onClick={() => setConnError(false)} className="btn btn-ghost mt-2 w-full text-xs">Kembali ke Formulir Masuk</button>
            </div>
          ) : (
            <>
              <div className="text-center">
                <Logo className="mx-auto h-[52px] w-auto" />
                <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight text-ink sm:text-[28px]">Masuk ke KASIRKU</h1>
                <p className="mt-1 text-sm text-ink-2">Sistem Operasional Kasir, Dapur &amp; Owner</p>
              </div>

              {authError && (
                <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-3 text-danger-dark">
                  <AlertCircle size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 text-xs leading-relaxed">
                    <p className="font-bold">{authError}</p>
                    <p className="mt-0.5">Percobaan ke-{attempts} dari 5. Periksa huruf besar-kecil dan spasi, lalu coba lagi.</p>
                  </div>
                </div>
              )}

              <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
                <div>
                  <label htmlFor="login-username" className="label">Username Pegawai</label>
                  <div className="relative mt-1.5">
                    <UserRound size={17} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                    <input
                      id="login-username" ref={userRef} type="text" autoComplete="username" placeholder="Masukkan username"
                      value={username} readOnly={busy} onChange={(e) => { setUsername(e.target.value); if (fieldErrors.username) setFieldErrors((f) => ({ ...f, username: undefined })); if (authError) setAuthError(null) }}
                      aria-invalid={!!fieldErrors.username} aria-describedby={fieldErrors.username ? 'login-username-err' : undefined}
                      className={`input pl-10 ${fieldErrors.username ? 'border-danger focus:border-danger focus:ring-danger/20' : ''}`}
                    />
                  </div>
                  {fieldErrors.username && (
                    <p id="login-username-err" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-danger">
                      <AlertCircle size={13} strokeWidth={1.75} /> {fieldErrors.username}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="login-password" className="label">Kata Sandi</label>
                  <div className="relative mt-1.5">
                    <LockKeyhole size={17} strokeWidth={1.75} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                    <input
                      id="login-password" ref={passRef} type={showPass ? 'text' : 'password'} autoComplete="current-password" placeholder="Ketik kata sandi..."
                      value={password} readOnly={busy} onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined })); if (authError) setAuthError(null) }}
                      aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? 'login-password-err' : undefined}
                      className={`input pl-10 pr-12 ${fieldErrors.password ? 'border-danger focus:border-danger focus:ring-danger/20' : ''}`}
                    />
                    <button type="button" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} disabled={busy} className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-2 hover:bg-panel disabled:opacity-40">
                      {showPass ? <EyeOff size={17} strokeWidth={1.75} /> : <Eye size={17} strokeWidth={1.75} />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p id="login-password-err" className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-danger">
                      <AlertCircle size={13} strokeWidth={1.75} /> {fieldErrors.password}
                    </p>
                  )}
                </div>

                {(fieldErrors.username || fieldErrors.password) && (
                  <p className="-mt-1 text-xs leading-relaxed text-ink-3">
                    Lupa akses? Hubungi <span className="font-semibold text-ink-2">pemilik kedai</span> untuk bantuan reset akun.
                  </p>
                )}

                <button type="submit" disabled={busy} className="btn btn-primary w-full !min-h-[52px] text-[15px] tracking-wide">
                  {busy && !verifyingQuick ? (
                    <><Loader2 size={18} strokeWidth={1.75} className="animate-spin" /> MEMVERIFIKASI SESI...</>
                  ) : (
                    <>MASUK KE SISTEM <ArrowRight size={17} strokeWidth={1.75} /></>
                  )}
                </button>
                {busy && (
                  <p role="status" className="flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-3">
                    <Loader2 size={12} strokeWidth={1.75} className="animate-spin" /> Menghubungkan ke server autentikasi Kedai Kuah Kuwi...
                  </p>
                )}
              </form>

              <div className="mt-5 border-t border-line-soft pt-4">
                <div className="flex items-center justify-center">
                  <span className="chip !bg-panel !text-ink-2">
                    <ShieldCheck size={13} strokeWidth={1.75} className="text-primary" /> Role yang didukung: Kasir, Dapur, Owner
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {!connError && (
          <section aria-label="Akses Cepat Demo" className="mt-4 w-full max-w-[448px] rounded-2xl border border-line-soft bg-white/80 p-3.5 shadow-card">
            <div className="flex items-center justify-between">
              <p className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink-2">Akses Cepat Demo</p>
              <span className="badge bg-process-soft text-process">Tanpa Desain</span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button type="button" disabled={busy} onClick={() => quickLogin('kasir')} className="btn btn-secondary btn-sm !min-h-[44px] flex-col gap-0.5 !py-1.5 text-[11px]">
                {verifying === 'quick-kasir' ? <Loader2 size={15} className="animate-spin" /> : <Store size={15} strokeWidth={1.75} />}
                <span>{verifying === 'quick-kasir' ? 'Memuat...' : 'Masuk Kasir'}</span>
              </button>
              <button type="button" disabled={busy} onClick={() => quickLogin('dapur')} className="btn btn-secondary btn-sm !min-h-[44px] flex-col gap-0.5 !py-1.5 text-[11px]">
                {verifying === 'quick-dapur' ? <Loader2 size={15} className="animate-spin" /> : <ChefHat size={15} strokeWidth={1.75} />}
                <span>{verifying === 'quick-dapur' ? 'Memuat...' : 'Masuk Dapur'}</span>
              </button>
              <button type="button" disabled={busy} onClick={() => quickLogin('owner')} className="btn btn-secondary btn-sm !min-h-[44px] flex-col gap-0.5 !py-1.5 text-[11px]">
                {verifying === 'quick-owner' ? <Loader2 size={15} className="animate-spin" /> : <BarChart3 size={15} strokeWidth={1.75} />}
                <span>{verifying === 'quick-owner' ? 'Memuat...' : 'Masuk Owner'}</span>
              </button>
            </div>
          </section>
        )}

        <p className="mt-5 text-center text-[11px] leading-relaxed text-ink-3">
          Kedai Kuah Kuwi Surabaya · Senin–Sabtu 11.00–20.00 WIB<br />Perumahan IKIP, Jl. Gunung Anyar Indah Gg. II B A No. 30, Surabaya
        </p>
      </main>

      <Modal
        open={expiredOpen}
        onClose={closeExpired}
        hideClose
        size="sm"
        title={undefined}
        panelClassName="!max-w-[420px]"
        bodyClassName="!px-6 !py-6"
      >
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-process-soft text-process">
            <Clock3 size={28} strokeWidth={1.75} />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Sesi Anda Telah Berakhir</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">Anda tidak aktif lebih dari 60 menit. Demi keamanan data kedai, sesi ditutup otomatis. Silakan masuk kembali untuk melanjutkan.</p>
          <button type="button" onClick={closeExpired} className="btn btn-primary mt-5 w-full">Masuk Kembali</button>
        </div>
      </Modal>
    </div>
  )
}
