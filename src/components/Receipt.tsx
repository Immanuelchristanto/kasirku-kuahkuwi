import { Modal } from './Modal'
import { Printer, X } from 'lucide-react'
import type { Transaction } from '../lib/types'
import { channelLabel, dateKeyOf, itemModLines, itemUnit, rupiah, tableLabel, timeHM, dateLong, methodLabel } from '../lib/format'
import { printReceiptHtml } from '../lib/print'

export const OUTLET = {
  name: 'Kedai Kuah Kuwi Surabaya',
  address: 'Perumahan IKIP, Jl. Gunung Anyar Indah Gg. II B A No. 30, Gunung Anyar, Surabaya',
  hours: 'Senin–Sabtu 11.00–20.00 WIB',
  wifi: 'KuahKuwi_Guest',
  owner: 'Pemilik Kedai',
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c))
}

export function receiptItemsHtml(tx: Transaction) {
  return tx.items.map((it) => {
    const mods = itemModLines(it)
    return `<div class="item">
      <div class="row"><span class="bold">${esc(it.name)}</span><span class="mono">${it.qty}x</span></div>
      ${mods.map((m) => `<div class="mod">• ${esc(m)}</div>`).join('')}
      <div class="row muted"><span>${it.qty} × ${rupiah(itemUnit(it))}</span><span class="mono">${rupiah(itemUnit(it) * it.qty)}</span></div>
    </div>`
  }).join('')
}

export function receiptInnerHtml(tx: Transaction, opts: { reprint?: boolean } = {}) {
  const paid = tx.status === 'lunas'
  return `
  <div class="center">
    <div class="brand">Kuah<br/>Kuwi</div>
    <div style="font-family:Georgia,serif;color:#85101F;font-size:9px;letter-spacing:2.2px;margin-top:3px">KEDAI KUAH KUWI SURABAYA</div>
    <div class="muted" style="margin-top:6px">${esc(OUTLET.address)}</div>
    <div class="muted">${esc(OUTLET.hours)}</div>
  </div>
  ${opts.reprint ? '<div class="center bold" style="margin-top:6px;letter-spacing:1px">*** CETAK ULANG STRUK ***</div>' : ''}
  <div class="sep"></div>
  <div class="row"><span>No. Order</span><span class="mono bold">${esc(tx.orderNo)}</span></div>
  <div class="row"><span>Waktu</span><span class="mono">${dateLong(dateKeyOf(tx.createdAt))} ${timeHM(tx.createdAt)} WIB</span></div>
  <div class="row"><span>Tipe</span><span>${tx.orderType === 'bungkus' ? 'Bungkus' : 'Dine-In'}${tx.tableId ? ` · Meja ${String(tx.tableId).padStart(2, '0')}` : tx.orderType === 'bungkus' ? ' · Bungkus' : ' · Kasir #1'}</span></div>
  <div class="row"><span>Kanal</span><span>${channelLabel(tx.channel)}</span></div>
  <div class="row"><span>Kasir</span><span>${esc(tx.cashierName || tx.verifiedBy || '—')}</span></div>
  ${tx.note ? `<div class="row"><span>Catatan</span><span style="max-width:62%;text-align:right">${esc(tx.note)}</span></div>` : ''}
  <div class="sep"></div>
  ${receiptItemsHtml(tx)}
  <div class="sep"></div>
  <div class="row"><span>Subtotal</span><span class="mono">${rupiah(tx.subtotal)}</span></div>
  <div class="row"><span>PB1 10%</span><span class="mono">${rupiah(tx.pb1)}</span></div>
  <div class="row bold big" style="margin-top:4px"><span>TOTAL</span><span class="mono">${rupiah(tx.total)}</span></div>
  <div class="sep"></div>
  <div class="row"><span>Metode</span><span class="bold">${tx.method === 'qris' ? 'QRIS' : 'Tunai'}</span></div>
  <div class="row"><span>Status</span><span class="bold">${paid ? 'LUNAS' : tx.status === 'ditolak' ? 'DITOLAK' : 'BELUM LUNAS'}</span></div>
  ${tx.method === 'tunai' && paid && tx.received != null ? `<div class="row"><span>Uang Diterima</span><span class="mono">${rupiah(tx.received)}</span></div><div class="row"><span>Kembalian</span><span class="mono">${rupiah(tx.change || 0)}</span></div>` : ''}
  ${tx.method === 'qris' && tx.bankId ? `<div class="row"><span>ID Transaksi</span><span class="mono" style="font-size:9px">${esc(tx.bankId)}</span></div>` : ''}
  <div class="sep"></div>
  <div class="center">
    <div class="muted">Harga belum termasuk PB1 · PB1 dihitung 10% dari subtotal</div>
    <div style="margin-top:6px">WiFi: <span class="bold mono">${OUTLET.wifi}</span></div>
    <div style="margin-top:10px;font-family:Georgia,serif;font-weight:700;font-size:14px;color:#85101F">Matur Nuwun Sanget!</div>
    <div class="muted" style="margin-top:2px">Terima kasih sudah makan di Kedai Kuah Kuwi</div>
  </div>`
}

export function printReceipt(tx: Transaction, reprint = false) {
  printReceiptHtml(receiptInnerHtml(tx, { reprint }))
}

export function receiptPlainText(tx: Transaction) {
  const lines: string[] = []
  lines.push('*KEDAI KUAH KUWI SURABAYA*')
  lines.push(OUTLET.address)
  lines.push(`${OUTLET.hours}`)
  lines.push('--------------------------------')
  lines.push(`No. Order : ${tx.orderNo}`)
  lines.push(`Waktu     : ${dateLong(dateKeyOf(tx.createdAt))} ${timeHM(tx.createdAt)} WIB`)
  lines.push(`Tipe      : ${tx.orderType === 'bungkus' ? 'Bungkus' : `Dine-In Meja ${String(tx.tableId || 0).padStart(2, '0')}`}`)
  lines.push(`Kanal     : ${channelLabel(tx.channel)}`)
  lines.push(`Kasir     : ${tx.cashierName || tx.verifiedBy || '—'}`)
  lines.push('--------------------------------')
  tx.items.forEach((it) => {
    lines.push(`${it.qty}x ${it.name} — ${rupiah(itemUnit(it) * it.qty)}`)
    it.mods.forEach((m) => lines.push(`   • ${m.groupLabel}: ${m.label}${m.price ? ` (+${rupiah(m.price)})` : ''}`))
    if (it.preference?.length) lines.push(`   • Preferensi: ${it.preference.join(', ')}`)
    if (it.note) lines.push(`   • Catatan: ${it.note}`)
  })
  lines.push('--------------------------------')
  lines.push(`Subtotal  : ${rupiah(tx.subtotal)}`)
  lines.push(`PB1 10%   : ${rupiah(tx.pb1)}`)
  lines.push(`TOTAL     : ${rupiah(tx.total)}`)
  lines.push(`Metode    : ${methodLabel(tx.method)} (${tx.status === 'lunas' ? 'LUNAS' : tx.status === 'ditolak' ? 'DITOLAK' : 'BELUM LUNAS'})`)
  if (tx.method === 'qris' && tx.bankId) lines.push(`ID Bank   : ${tx.bankId}`)
  lines.push('--------------------------------')
  lines.push(`WiFi: ${OUTLET.wifi}`)
  lines.push('Matur Nuwun Sanget!')
  return lines.join('\n')
}

export function ReceiptPreview({ tx }: { tx: Transaction }) {
  return (
    <div className="mx-auto max-w-[300px] rounded-lg border border-line-soft bg-white px-4 py-4 font-sans text-[11px] leading-relaxed text-ink shadow-card">
      <div className="text-center">
        <div className="font-serif text-[28px] font-bold leading-[0.88] text-primary">Kuah<br />Kuwi</div>
        <p className="mt-1.5 font-serif text-[8px] font-bold tracking-[0.2em] text-primary">KEDAI KUAH KUWI SURABAYA</p>
        <p className="mt-1.5 text-[9px] leading-snug text-ink-3">{OUTLET.address}</p>
        <p className="text-[9px] text-ink-3">{OUTLET.hours}</p>
      </div>
      <div className="my-2.5 border-t border-dashed border-ink-2" />
      <div className="space-y-0.5">
        <div className="flex justify-between"><span>No. Order</span><span className="font-display font-bold">{tx.orderNo}</span></div>
        <div className="flex justify-between"><span>Waktu</span><span className="font-display">{dateLong(dateKeyOf(tx.createdAt))} {timeHM(tx.createdAt)} WIB</span></div>
        <div className="flex justify-between"><span>Tipe</span><span>{tx.orderType === 'bungkus' ? 'Bungkus' : `Dine-In · ${tableLabel(tx)}`}</span></div>
        <div className="flex justify-between"><span>Kanal</span><span>{channelLabel(tx.channel)}</span></div>
        <div className="flex justify-between"><span>Kasir</span><span>{tx.cashierName || tx.verifiedBy || '—'}</span></div>
        {tx.note && <div className="flex justify-between gap-2"><span>Catatan</span><span className="max-w-[60%] text-right">{tx.note}</span></div>}
      </div>
      <div className="my-2.5 border-t border-dashed border-ink-2" />
      <div className="space-y-1.5">
        {tx.items.map((it) => (
          <div key={it.uid}>
            <div className="flex justify-between gap-2 font-bold"><span>{it.name}</span><span className="font-display">{it.qty}x</span></div>
            {itemModLines(it).map((m, i) => <p key={i} className="ml-2 text-[10px] text-ink-2">• {m}</p>)}
            <div className="flex justify-between text-[10px] text-ink-3"><span>{it.qty} × {rupiah(itemUnit(it))}</span><span className="font-display">{rupiah(itemUnit(it) * it.qty)}</span></div>
          </div>
        ))}
      </div>
      <div className="my-2.5 border-t border-dashed border-ink-2" />
      <div className="space-y-0.5">
        <div className="flex justify-between"><span>Subtotal</span><span className="font-display">{rupiah(tx.subtotal)}</span></div>
        <div className="flex justify-between"><span>PB1 10%</span><span className="font-display">{rupiah(tx.pb1)}</span></div>
        <div className="mt-1 flex justify-between text-[14px] font-extrabold"><span>TOTAL</span><span className="font-display">{rupiah(tx.total)}</span></div>
      </div>
      <div className="my-2.5 border-t border-dashed border-ink-2" />
      <div className="space-y-0.5">
        <div className="flex justify-between"><span>Metode</span><span className="font-bold">{methodLabel(tx.method)}</span></div>
        <div className="flex justify-between"><span>Status</span><span className="font-bold">{tx.status === 'lunas' ? 'LUNAS' : tx.status === 'ditolak' ? 'DITOLAK' : 'BELUM LUNAS'}</span></div>
        {tx.method === 'tunai' && tx.status === 'lunas' && tx.received != null && (
          <><div className="flex justify-between"><span>Uang Diterima</span><span className="font-display">{rupiah(tx.received)}</span></div><div className="flex justify-between"><span>Kembalian</span><span className="font-display">{rupiah(tx.change || 0)}</span></div></>
        )}
        {tx.method === 'qris' && tx.bankId && <div className="flex justify-between gap-2"><span>ID Transaksi</span><span className="truncate font-display text-[9px]">{tx.bankId}</span></div>}
      </div>
      <div className="my-2.5 border-t border-dashed border-ink-2" />
      <div className="text-center">
        <p className="text-[9px] text-ink-3">Harga belum termasuk PB1 · PB1 10% dari subtotal</p>
        <p className="mt-1">WiFi: <span className="font-display font-bold">{OUTLET.wifi}</span></p>
        <p className="mt-2 font-serif text-[15px] font-bold text-primary">Matur Nuwun Sanget!</p>
        <p className="text-[9px] text-ink-3">Terima kasih sudah makan di Kedai Kuah Kuwi</p>
      </div>
    </div>
  )
}

export function ReceiptModal({ open, tx, onClose, reprint = false }: { open: boolean; tx: Transaction | null; onClose: () => void; reprint?: boolean }) {
  if (!tx) return null
  return (
    <Modal open={open} onClose={onClose} title={reprint ? 'Cetak Ulang Struk' : 'Struk Pesanan'} subtitle={`${tx.orderNo} · ${tx.orderType === 'bungkus' ? 'Bungkus' : tableLabel(tx)}`} size="md"
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} className="btn btn-secondary"><X size={16} strokeWidth={1.75} /> Tutup</button>
          <button type="button" onClick={() => printReceipt(tx, reprint)} className="btn btn-primary"><Printer size={16} strokeWidth={1.75} /> {reprint ? 'Cetak Ulang' : 'Cetak Struk'}</button>
        </div>
      }
    >
      <ReceiptPreview tx={tx} />
    </Modal>
  )
}
