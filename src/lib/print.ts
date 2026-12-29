function printFrame(html: string) {
  const old = document.getElementById('kasirku-print-frame')
  if (old) old.remove()
  const iframe = document.createElement('iframe')
  iframe.id = 'kasirku-print-frame'
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(iframe)
  const doc = iframe.contentWindow?.document
  if (!doc) return
  doc.open()
  doc.write(html)
  doc.close()
  const run = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch (e) {
      console.error(e)
    }
  }
  if (iframe.contentWindow?.document.readyState === 'complete') window.setTimeout(run, 300)
  else iframe.onload = () => window.setTimeout(run, 300)
}

export function printHtml(html: string) {
  printFrame(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>KASIRKU — Kedai Kuah Kuwi</title>
  <style>
    *{box-sizing:border-box}
    body{font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;color:#1B1C1B;margin:0;padding:24px;font-size:12px;line-height:1.5}
    .jarak{font-family:'Space Grotesk',Consolas,monospace;font-variant-numeric:tabular-nums}
    table{width:100%;border-collapse:collapse}
    th,td{padding:6px 8px;border-bottom:1px solid #E4E2E1;text-align:left;vertical-align:top}
    th{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:#584140;background:#F6F3F2}
    .r{text-align:right}.c{text-align:center}
    h1,h2,h3{margin:0}
    @page{margin:12mm}
    @media print{body{padding:0}}
  </style></head><body>${html}</body></html>`)
}

export function printReceiptHtml(inner: string) {
  printFrame(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Struk — Kedai Kuah Kuwi</title>
  <style>
    @page{size:80mm auto;margin:4mm}
    *{box-sizing:border-box}
    body{margin:0;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;font-size:11px;line-height:1.45;color:#1B1C1B}
    .center{text-align:center}.right{text-align:right}
    .mono{font-family:'Space Grotesk',Consolas,monospace;font-variant-numeric:tabular-nums}
    .brand{font-family:Georgia,'Times New Roman',serif;font-weight:700;color:#85101F;font-size:26px;line-height:.92}
    .sep{border-top:1px dashed #584140;margin:8px 0}
    .row{display:flex;justify-content:space-between;gap:8px}
    .bold{font-weight:700}.big{font-size:14px}
    .muted{color:#6E5655;font-size:10px}
    .item{margin-bottom:5px}
    .mod{margin-left:8px;color:#584140;font-size:10px}
    @media print{body{padding:0}}
  </style></head><body>${inner}</body></html>`)
}
