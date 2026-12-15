// Warna status kehadiran berdasarkan teks bebas (isian staf tidak dibatasi).
// mode: 'dot' (titik kecil, admin) atau 'kiosk' (badge penuh, layar TV/HP)
const MAP = {
  dot: { kb: 'bg-emerald-500', sek: 'bg-blue-500', kabid: 'bg-amber-500', staf: 'bg-violet-500', other: 'bg-slate-400' },
  kiosk: { kb: 'bg-emerald-600 text-white', sek: 'bg-sky-600 text-white', kabid: 'bg-emerald-600 text-white', staf: 'bg-blue-600 text-white', other: 'bg-slate-600 text-white' },
}
export function badge(text = '', mode = 'dot') {
  const t = (text || '').toLowerCase().trim(), m = MAP[mode]
  if (t.startsWith('kepala badan')) return m.kb
  if (t.startsWith('sekretaris')) return m.sek
  if (t.startsWith('kabid')) return m.kabid
  if (t.startsWith('staf')) return m.staf
  return m.other
}
