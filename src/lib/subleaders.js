// Kolom jsonb `subleaders` -> array objek {position, name, status}. Data rusak dicatat di console, tidak disembunyikan diam-diam.
export function parseSubs(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') {
    try { const a = JSON.parse(v); return Array.isArray(a) ? a : [] }
    catch (e) { console.error('Data subleaders tidak valid:', e); return [] }
  }
  return []
}
