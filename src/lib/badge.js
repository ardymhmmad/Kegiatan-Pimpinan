// Warna badge kehadiran berdasarkan teks bebas (tidak membatasi isian staf).
// mode: 'solid' (kartu admin), 'soft' (tabel admin), 'kiosk' (layar TV)
const MAP = {
  solid: { kb: 'bg-emerald-600 text-white', sek: 'bg-blue-600 text-white', kabid: 'bg-amber-400 text-slate-900', staf: 'bg-violet-600 text-white', other: 'bg-slate-600 text-white' },
  soft: { kb: 'bg-emerald-100 text-emerald-800', sek: 'bg-blue-100 text-blue-800', kabid: 'bg-amber-100 text-amber-800', staf: 'bg-violet-100 text-violet-800', other: 'bg-slate-100 text-slate-700' },
  kiosk: { kb: 'bg-emerald-500 text-white', sek: 'bg-sky-600 text-white', kabid: 'bg-emerald-500 text-white', staf: 'bg-blue-600 text-white', other: 'bg-slate-600 text-white' },
}
export function badge(text = '', mode = 'solid') {
  const t = (text || '').toLowerCase().trim(), m = MAP[mode]
  if (t.startsWith('kepala badan')) return m.kb
  if (t.startsWith('sekretaris')) return m.sek
  if (t.startsWith('kabid')) return m.kabid
  if (t.startsWith('staf')) return m.staf
  return m.other
}
