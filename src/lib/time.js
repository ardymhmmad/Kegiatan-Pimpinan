// Semua perhitungan waktu memakai WITA (UTC+8), terlepas dari zona waktu perangkat.
const TZ = 'Asia/Makassar'
export const todayInput = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ })
export const dayRange = (d) => { const s = new Date(d + 'T00:00:00+08:00'); return [s.toISOString(), new Date(s.getTime() + 864e5).toISOString()] }
export const fmtTime = (i) => new Date(i).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':')
export const fmtClock = (d) => d.toLocaleTimeString('id-ID', { timeZone: TZ, hour12: false }).replace(/\./g, ':')
export const fmtDateLong = (d) => d.toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const toInput = (i) => new Date(i).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T')
export const fromInput = (v) => new Date(v + ':00+08:00').toISOString()

// ---- Tambahan: end_time opsional, tanggal ringkas, awal hari WITA ----
export const startOfTodayIso = () => dayRange(todayInput())[0]
// "08:30 - 09:30 WITA" bila selesai diisi; "08:30 WITA" bila kosong (null)
export const fmtRange = (s, e, sfx = '') => `${fmtTime(s)}${e ? ' - ' + fmtTime(e) : ''}${sfx}`
// "Rabu, 16 Des 2026"
export const fmtDayShort = (i) => new Date(i).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
export const isTodayWita = (i) => new Date(i).toLocaleDateString('sv-SE', { timeZone: TZ }) === todayInput()

// ---- Multi-hari (zona WITA) ----
const dateKey = (i) => new Date(i).toLocaleDateString('sv-SE', { timeZone: TZ }) // YYYY-MM-DD
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const ymd = (i) => { const [y, m, d] = dateKey(i).split('-').map(Number); return { y, m, d } }
export const isMultiDay = (s, e) => !!e && dateKey(e) !== dateKey(s)
// "Rabu, 16 Des 2026" atau, bila lintas hari, "16 – 18 Des 2026"
export function fmtDayRange(s, e) {
  if (!isMultiDay(s, e)) return fmtDayShort(s)
  const a = ymd(s), b = ymd(e)
  if (a.y === b.y && a.m === b.m) return `${a.d} – ${b.d} ${MON[a.m - 1]} ${a.y}`
  if (a.y === b.y) return `${a.d} ${MON[a.m - 1]} – ${b.d} ${MON[b.m - 1]} ${a.y}`
  return `${a.d} ${MON[a.m - 1]} ${a.y} – ${b.d} ${MON[b.m - 1]} ${b.y}`
}
// Badge: "Berlangsung" (lintas hari & hari ini ada di rentang), "Hari Ini" (satu hari), atau ''
export function dayBadge(s, e) {
  const t = todayInput(), a = dateKey(s), b = e ? dateKey(e) : a
  if (t < a || t > b) return ''
  return isMultiDay(s, e) ? 'Berlangsung' : 'Hari Ini'
}
// "08:00 WITA s.d. 16:00 WITA" (lintas hari) | "08:30 - 09:30 WITA" | "08:30 WITA"
export const fmtTimeCol = (s, e) => (isMultiDay(s, e) ? `${fmtTime(s)} WITA s.d. ${fmtTime(e)} WITA` : fmtRange(s, e, ' WITA'))
