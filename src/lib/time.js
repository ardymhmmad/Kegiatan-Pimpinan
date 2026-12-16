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
