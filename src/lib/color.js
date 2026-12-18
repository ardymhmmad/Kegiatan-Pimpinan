// Warna badge kapsul per bidang (hex #RRGGBB). Tanpa warna => gradien biru dongker bawaan.
const HEX = /^#[0-9a-f]{6}$/i
export const DEFAULT_BADGE = '#134074'
export const validColor = (c) => HEX.test(c || '')
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const darken = (h, p) => toHex(rgb(h).map((v) => v * (1 - p)))
// putih atau gelap, mana yang lebih terbaca di atas warna tsb
const textOn = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#0F172A' : '#FFFFFF' }
export function badgeStyle(c) {
  if (!validColor(c)) return { background: 'linear-gradient(to right, #0B2545, #134074)', color: '#FFFFFF' }
  return { background: `linear-gradient(to right, ${darken(c, 0.15)}, ${c})`, color: textOn(c) }
}
