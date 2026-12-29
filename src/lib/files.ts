function csvCell(v: unknown) {
  const s = v == null ? '' : String(v)
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCSV(rows: Array<Array<unknown>>) {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
}

export function downloadFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/** CSV with UTF-8 BOM so Excel opens Indonesian characters correctly. */
export function downloadCSV(filename: string, rows: Array<Array<unknown>>) {
  downloadFile(filename, '\uFEFF' + toCSV(rows), 'text/csv;charset=utf-8')
}

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
}
