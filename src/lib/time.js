// Semua perhitungan waktu memakai WITA (UTC+8), terlepas dari zona waktu perangkat.
const TZ = 'Asia/Makassar'
const WD = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const todayInput = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ })
export const dayRange = (d) => { const s = new Date(d + 'T00:00:00+08:00'); return [s.toISOString(), new Date(s.getTime() + 864e5).toISOString()] }
export const startOfTodayIso = () => dayRange(todayInput())[0]
export const fmtTime = (i) => new Date(i).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':')
export const fmtClock = (d) => d.toLocaleTimeString('id-ID', { timeZone: TZ, hour12: false }).replace(/\./g, ':')
export const fmtDateLong = (d) => d.toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const toInput = (i) => new Date(i).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T')
export const fromInput = (v) => new Date(v + ':00+08:00').toISOString()

// ---- Tanggal (WITA) ----
const dateKey = (i) => new Date(i).toLocaleDateString('sv-SE', { timeZone: TZ }) // YYYY-MM-DD
export const toDateInput = dateKey
const ymd = (i) => { const [y, m, d] = dateKey(i).split('-').map(Number); return { y, m, d } }
// "Rabu, 16 Des 2026"
export const fmtDayShort = (i) => { const { y, m, d } = ymd(i); return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MON[m - 1]} ${y}` }
export const isTodayWita = (i) => dateKey(i) === todayInput()
export const isMultiDay = (s, e) => !!e && dateKey(e) !== dateKey(s)
// Lintas hari: "Rabu, 16 Des 2026 s.d. Jum'at, 18 Des 2026"
export const fmtDayRange = (s, e) => (isMultiDay(s, e) ? `${fmtDayShort(s)} s.d. ${fmtDayShort(e)}` : fmtDayShort(s))
// Versi dua baris untuk kolom sempit di display
export const dayLines = (s, e) => (isMultiDay(s, e) ? [fmtDayShort(s), `s.d. ${fmtDayShort(e)}`] : [fmtDayShort(s)])
// Badge: "Berlangsung" (lintas hari & hari ini ada di rentang), "Hari Ini" (satu hari), atau ''
export function dayBadge(s, e) {
  const t = todayInput(), a = dateKey(s), b = e ? dateKey(e) : a
  if (t < a || t > b) return ''
  return isMultiDay(s, e) ? 'Berlangsung' : 'Hari Ini'
}

// ---- Kegiatan tanpa jam (seharian) ----
// Disimpan sebagai mulai 00:00 WITA s.d. selesai 23:59:59 WITA pada tanggal akhir; tidak perlu kolom tambahan.
const hm = (i) => new Date(i).toLocaleTimeString('sv-SE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
export const isAllDay = (s, e) => !!e && hm(s) === '00:00' && hm(e) === '23:59'
export const allDayStart = (d) => new Date(`${d}T00:00:00+08:00`).toISOString()
export const allDayEnd = (d) => new Date(`${d}T23:59:59+08:00`).toISOString()

// "08:30 - 09:30 WITA" | "08:30 WITA" (selesai kosong)
export const fmtRange = (s, e, sfx = '') => `${fmtTime(s)}${e ? ' - ' + fmtTime(e) : ''}${sfx}`
// Kolom Waktu: "Seharian" | "08:00 WITA s.d. 16:00 WITA" (lintas hari) | "08:30 - 09:30 WITA" | "08:30 WITA"
export const fmtTimeCol = (s, e) => {
  if (isAllDay(s, e)) return 'Seharian'
  return isMultiDay(s, e) ? `${fmtTime(s)} WITA s.d. ${fmtTime(e)} WITA` : fmtRange(s, e, ' WITA')
}
