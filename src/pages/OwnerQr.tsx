import { useMemo, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { Download, ExternalLink, Info, Printer, QrCode } from 'lucide-react'
import { OwnerShell } from '../components/Shell'
import { printHtml } from '../lib/print'
import { toast } from '../lib/toast'

const TABLES = Array.from({ length: 12 }, (_, i) => i + 1)

function customerUrl(base: string, table: number) {
  return `${base.replace(/\/+$/, '')}/pelanggan/${String(table).padStart(2, '0')}`
}

export default function OwnerQr() {
  const [base, setBase] = useState(() => window.location.origin)
  const clean = base.trim()
  const valid = /^https?:\/\/[^\s/]+/i.test(clean)
  const urls = useMemo(() => TABLES.map((n) => customerUrl(valid ? clean : window.location.origin, n)), [clean, valid])

  const canvasOf = (n: number) => document.querySelector<HTMLCanvasElement>(`#qr-meja-${n} canvas`)

  const downloadPng = (n: number) => {
    const canvas = canvasOf(n)
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `qr-meja-${String(n).padStart(2, '0')}.png`
    a.click()
  }

  const printAll = () => {
    const cards = TABLES.map((n) => {
      const png = canvasOf(n)?.toDataURL('image/png') || ''
      return `<div class="qr-card"><div class="brand">KASIRKU</div><div class="brand-sub">KEDAI KUAH KUWI · SURABAYA</div><img src="${png}" alt="QR Meja ${String(n).padStart(2, '0')}" /><div class="table">MEJA ${String(n).padStart(2, '0')}</div><div class="hint">Scan untuk lihat menu &amp; pesan dari meja</div></div>`
    }).join('')
    printHtml(`<style>
      @page{size:A4;margin:10mm}
      body{padding:0}
      .qr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}
      .qr-card{border:1.5px solid #85101F;border-radius:14px;padding:14px 10px;text-align:center;page-break-inside:avoid}
      .brand{font-family:Georgia,serif;font-weight:700;color:#85101F;font-size:22px;line-height:1}
      .brand-sub{font-size:9px;letter-spacing:.12em;color:#584140;margin-top:3px}
      img{width:150px;height:150px;margin:10px auto 6px;display:block}
      .table{font-family:'Space Grotesk',Consolas,monospace;font-weight:700;font-size:20px;color:#1B1C1B}
      .hint{font-size:10px;color:#584140;margin-top:2px}
    </style><div class="qr-grid">${cards}</div>`)
  }

  return (
    <OwnerShell active="qr">
      <div className="mx-auto w-full max-w-[1680px] p-4 sm:p-5 xl:p-6 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">QR Meja Pelanggan</h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-3 sm:text-[13px]">Cetak QR untuk Meja 01–12. Pelanggan scan QR → langsung masuk halaman pelanggan khusus meja tersebut (terpisah dari halaman staf).</p>
          </div>
          <button type="button" onClick={printAll} disabled={!valid} className="btn btn-primary btn-sm"><Printer size={16} strokeWidth={1.75} /> Cetak Semua QR</button>
        </div>

        <div className="card mt-5 p-4">
          <label htmlFor="qr-base" className="label">Alamat Aplikasi (base URL) yang bisa diakses HP pelanggan</label>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <input id="qr-base" value={base} onChange={(e) => setBase(e.target.value)} placeholder="http://192.168.1.88:5173" className="input !min-h-[42px] min-w-[240px] flex-1 text-sm" aria-invalid={!valid} />
            <button type="button" onClick={() => setBase(window.location.origin)} className="btn btn-secondary btn-sm !min-h-[42px]">Pakai alamat saat ini</button>
          </div>
          {valid
            ? <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-3"><Info size={13} strokeWidth={1.75} className="mt-px shrink-0" /> Di HP yang satu WiFi, ganti <span className="font-semibold text-ink-2">localhost</span> dengan IP komputer ini (contoh http://192.168.x.x:5173) agar QR bisa dibuka dari kamera HP.</p>
            : <p className="mt-2 text-[11px] font-semibold text-danger-dark">Base URL harus diawali http:// atau https://.</p>}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {TABLES.map((n, i) => (
            <div key={n} className="card flex flex-col items-center p-4 text-center">
              <div id={`qr-meja-${n}`} className="rounded-xl border border-line-soft bg-white p-2.5">
                <QRCodeCanvas value={urls[i]} size={176} level="M" marginSize={2} fgColor="#1B1C1B" bgColor="#FFFFFF" />
              </div>
              <p className="mt-3 font-display text-lg font-bold tracking-wide text-ink">MEJA {String(n).padStart(2, '0')}</p>
              <p className="mt-0.5 max-w-full break-all text-[10px] leading-snug text-ink-3">{urls[i]}</p>
              <div className="mt-3 flex w-full items-center justify-center gap-2">
                <button type="button" onClick={() => downloadPng(n)} className="btn btn-secondary btn-sm flex-1"><Download size={14} strokeWidth={1.75} /> PNG</button>
                <a href={urls[i]} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm flex-1" aria-label={`Buka halaman pelanggan Meja ${String(n).padStart(2, '0')} di tab baru`}><ExternalLink size={14} strokeWidth={1.75} /> Buka</a>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3"><QrCode size={13} strokeWidth={1.75} className="shrink-0" /> QR mengarah ke <span className="font-semibold text-ink-2">/pelanggan/01</span> … <span className="font-semibold text-ink-2">/pelanggan/12</span>. QR lama <span className="font-semibold text-ink-2">/order/07</span> otomatis dialihkan.</p>
      </div>
    </OwnerShell>
  )
}
