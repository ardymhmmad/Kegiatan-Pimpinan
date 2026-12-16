// Tema warna status kehadiran dari teks bebas (isian staf tidak dibatasi).
// hijau = pimpinan berhadir · biru = staf a.n. · kuning = dinas luar/rapat · merah = tidak hadir/cuti/sakit
const T = {
  emerald: { icon: 'checkc', pill: 'bg-emerald-500 text-white', dot: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', border: 'border-emerald-500', grad: 'from-emerald-500 to-emerald-700' },
  blue: { icon: 'users', pill: 'bg-blue-500 text-white', dot: 'bg-blue-500', soft: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200', border: 'border-blue-500', grad: 'from-blue-500 to-indigo-700' },
  amber: { icon: 'alert', pill: 'bg-amber-500 text-white', dot: 'bg-amber-500', soft: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', border: 'border-amber-500', grad: 'from-amber-500 to-orange-600' },
  rose: { icon: 'alert', pill: 'bg-rose-500 text-white', dot: 'bg-rose-500', soft: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200', border: 'border-rose-500', grad: 'from-rose-500 to-red-700' },
  slate: { icon: 'user', pill: 'bg-slate-500 text-white', dot: 'bg-slate-400', soft: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200', border: 'border-slate-400', grad: 'from-slate-500 to-slate-700' },
}
const LEADER = /^(kabid|kepala|sekretaris|kasubbag|kasubbid)/
function key(text = '') {
  const t = (text || '').toLowerCase().trim()
  if (!t) return 'slate'
  if (/tidak|cuti|sakit/.test(t)) return 'rose'
  if (/dinas luar|luar kantor|rapat/.test(t)) return 'amber'
  if (t.startsWith('staf')) return 'blue'
  if (LEADER.test(t) || /hadir/.test(t)) return 'emerald'
  return 'slate'
}
export const theme = (text) => T[key(text)]
export const badge = (text) => theme(text).pill
// Pimpinan utama berhadir (bukan diwakili staf)
export const leaderPresent = (text = '') => { const t = text.toLowerCase().trim(); return LEADER.test(t) && /hadir/.test(t) && !/tidak/.test(t) }
