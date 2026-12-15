// Warna pill status kehadiran dari teks bebas (isian staf tidak dibatasi).
// Kabid / Kepala Badan / Sekretaris = hijau, "Staf a.n. ..." = biru, lainnya = abu-abu.
export function badge(text = '') {
  const t = (text || '').toLowerCase().trim()
  if (t.startsWith('staf')) return 'bg-blue-500'
  if (/^(kabid|kepala badan|sekretaris)/.test(t)) return 'bg-emerald-500'
  return 'bg-slate-500'
}
