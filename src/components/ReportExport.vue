<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { useSettings } from '@/stores/settings'
import { todayInput, dayRange, fmtDayRange, fmtTimeCol } from '@/lib/time'
import Icon from './Icon.vue'

const props = defineProps({ divisions: Array })
const auth = useAuth(), settings = useSettings()
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const pad = (n) => String(n).padStart(2, '0')
const [Y, M] = todayInput().split('-').map(Number)
const lastDayOf = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const start = ref(`${Y}-${pad(M)}-01`), end = ref(`${Y}-${pad(M)}-${pad(lastDayOf(Y, M))}`)
const divisionId = ref(auth.isSuper ? '' : auth.profile?.division_id || '')
const rows = ref([]), err = ref(''), loading = ref(false), exporting = ref(false)

const divName = (id) => props.divisions?.find((d) => d.id === id)?.name || '-'
const longDate = (d) => new Date(d + 'T12:00:00+08:00').toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'long', year: 'numeric' })
const divLabel = computed(() => (divisionId.value ? divName(divisionId.value) : 'Semua Bidang'))
const data = computed(() => rows.value.map((r, i) => ({
  no: i + 1, tanggal: fmtDayRange(r.start_time, r.end_time), waktu: fmtTimeCol(r.start_time, r.end_time),
  bidang: r.is_global && !divisionId.value ? 'Semua Bidang (Lintas Bidang)' : divName(r.division_id),
  kegiatan: r.event_name, lokasi: r.location || '-', status: r.attendance_status || '-',
  ket: [r.is_global ? 'Kegiatan lintas bidang' : '', r.description || ''].filter(Boolean).join(' — '),
})))
const preview = computed(() => data.value.slice(0, 10))

// Nama file dinamis: Rekap_Jadwal_BPKAD_Kalsel[_Bidang]_Desember_2026.xlsx
const fileName = computed(() => {
  const [ys, ms, ds] = start.value.split('-').map(Number), [ye, me, de] = end.value.split('-').map(Number)
  const fullMonth = ys === ye && ms === me && ds === 1 && de === lastDayOf(ye, me)
  const short = (y, m, d) => `${d}-${MON[m - 1]}-${y}`
  const period = fullMonth ? `${MONTHS[ms - 1]}_${ys}` : `${short(ys, ms, ds)}_sd_${short(ye, me, de)}`
  const div = divisionId.value ? '_' + divName(divisionId.value).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') : ''
  return `Rekap_Jadwal_BPKAD_Kalsel${div}_${period}.xlsx`
})

async function load() {
  err.value = ''
  if (!start.value || !end.value) { rows.value = []; err.value = 'Isi tanggal mulai dan tanggal selesai.'; return }
  if (end.value < start.value) { rows.value = []; err.value = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'; return }
  loading.value = true
  const a = dayRange(start.value)[0], b = dayRange(end.value)[1]
  let all = []
  for (let from = 0; ; from += 1000) { // halaman 1000 baris agar tidak terpotong batas server
    let q = supabase.from('schedules').select('*').lt('start_time', b).or(`end_time.gte.${a},and(end_time.is.null,start_time.gte.${a})`)
      .order('start_time', { ascending: true }).order('id').range(from, from + 999)
    if (divisionId.value) q = q.eq('division_id', divisionId.value)
    const { data: d, error } = await q
    if (error) { err.value = error.message; loading.value = false; return }
    all = all.concat(d)
    if (d.length < 1000) break
  }
  if (!divisionId.value) { // semua bidang: kegiatan broadcast cukup satu baris
    const seen = new Set()
    all = all.filter((r) => { if (!r.is_global || !r.group_id) return true; if (seen.has(r.group_id)) return false; seen.add(r.group_id); return true })
  }
  rows.value = all; loading.value = false
}

async function download() {
  err.value = ''; exporting.value = true
  try {
    const mod = await import('exceljs') // dimuat hanya saat diperlukan
    const ExcelJS = mod.default || mod
    const wb = new ExcelJS.Workbook()
    wb.creator = 'Sistem Jadwal Kegiatan Pimpinan — BPKAD Prov. Kalsel'
    const ws = wb.addWorksheet('Rekap Jadwal', {
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } },
      views: [{ state: 'frozen', ySplit: 7 }],
    })
    const COLS = [['no', 'No'], ['tanggal', 'Hari / Tanggal'], ['waktu', 'Waktu'], ['bidang', 'Bidang / Divisi'], ['kegiatan', 'Nama Kegiatan'], ['lokasi', 'Lokasi'], ['status', 'Status Kehadiran'], ['ket', 'Keterangan']]
    const n = COLS.length
    const heading = (r, text, size, bold = true) => {
      ws.mergeCells(r, 1, r, n)
      const c = ws.getCell(r, 1); c.value = text; c.font = { name: 'Calibri', size, bold }; c.alignment = { horizontal: 'center', vertical: 'middle' }
    }
    heading(1, settings.s.institution_line_1, 12); heading(2, settings.s.institution_line_2, 14)
    heading(3, 'REKAP JADWAL KEGIATAN PIMPINAN', 13)
    heading(4, `Periode: ${longDate(start.value)} s.d. ${longDate(end.value)}`, 11, false)
    heading(5, `Bidang: ${divLabel.value}`, 11, false)
    const thin = { style: 'thin', color: { argb: 'FF94A3B8' } }, border = { top: thin, left: thin, bottom: thin, right: thin }
    const hr = ws.getRow(7); hr.height = 24
    COLS.forEach(([, t], i) => {
      const c = hr.getCell(i + 1); c.value = t
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3A6D' } }
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = border
    })
    data.value.forEach((d, r) => {
      const row = ws.getRow(8 + r)
      COLS.forEach(([k], i) => {
        const c = row.getCell(i + 1); c.value = d[k]; c.border = border
        c.alignment = { vertical: 'top', wrapText: true, horizontal: k === 'no' ? 'center' : 'left' }
        if (r % 2 === 1) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
      })
    })
    // lebar kolom otomatis mengikuti isi (maks 55 karakter, lalu teks membungkus)
    COLS.forEach(([k, t], i) => {
      const longest = Math.max(t.length, ...data.value.map((d) => Math.max(...String(d[k]).split('\n').map((x) => x.length))))
      ws.getColumn(i + 1).width = k === 'no' ? 6 : Math.min(55, Math.max(12, longest + 3))
    })
    const f1 = ws.getRow(8 + data.value.length + 1); f1.getCell(1).value = `Total kegiatan: ${data.value.length}`; f1.getCell(1).font = { bold: true }
    const f2 = ws.getRow(8 + data.value.length + 2); f2.getCell(1).value = `Dicetak: ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })} WITA`; f2.getCell(1).font = { italic: true, color: { argb: 'FF64748B' } }

    const buf = await wb.xlsx.writeBuffer()
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = url; a.download = fileName.value; document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  } catch (e) { err.value = 'Gagal membuat file Excel: ' + e.message; console.error(e) }
  finally { exporting.value = false }
}
watch([start, end, divisionId], load)
onMounted(load)
</script>
<template>
  <div class="space-y-5">
    <section class="card">
      <h2 class="mb-4 text-lg font-bold">Filter Rekap Kegiatan</h2>
      <div class="grid gap-3 sm:grid-cols-3">
        <div><label class="lbl">Tanggal Mulai</label><input v-model="start" type="date" class="inp" /></div>
        <div><label class="lbl">Tanggal Selesai</label><input v-model="end" type="date" class="inp" /></div>
        <div><label class="lbl">Bidang</label>
          <select v-if="auth.isSuper" v-model="divisionId" class="inp"><option value="">Semua Bidang</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
          <div v-else class="inp flex items-center bg-slate-100">{{ divLabel }}</div></div>
      </div>
      <p v-if="err" class="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
    </section>

    <section class="card !p-0 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div><h2 class="text-lg font-bold">Pratinjau Data</h2>
          <p class="text-sm text-slate-500"><template v-if="loading">Memuat…</template><template v-else>Total <b class="text-navy">{{ data.length }}</b> kegiatan · {{ divLabel }} · {{ longDate(start) }} s.d. {{ longDate(end) }}</template></p></div>
        <button class="btn-g" :disabled="exporting || loading || !data.length" :class="(exporting || loading || !data.length) && 'opacity-50'" @click="download"><Icon name="download" :size="18" />{{ exporting ? 'Membuat file…' : 'Unduh Rekap Excel (.xlsx)' }}</button>
      </div>
      <div class="overflow-x-auto"><table class="w-full min-w-[56rem] text-left text-sm">
        <thead class="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500"><tr><th class="px-5 py-3">No</th><th class="px-3 py-3">Hari / Tanggal</th><th class="px-3 py-3">Waktu</th><th class="px-3 py-3">Bidang / Divisi</th><th class="px-3 py-3">Nama Kegiatan</th><th class="px-3 py-3">Lokasi</th><th class="px-3 py-3">Status</th><th class="px-5 py-3">Keterangan</th></tr></thead>
        <tbody>
          <tr v-for="d in preview" :key="d.no" class="border-b border-slate-100 align-top">
            <td class="px-5 py-3">{{ d.no }}</td><td class="px-3 py-3">{{ d.tanggal }}</td><td class="px-3 py-3">{{ d.waktu }}</td><td class="px-3 py-3">{{ d.bidang }}</td>
            <td class="px-3 py-3 font-medium">{{ d.kegiatan }}</td><td class="px-3 py-3">{{ d.lokasi }}</td><td class="px-3 py-3">{{ d.status }}</td><td class="px-5 py-3 text-slate-500">{{ d.ket }}</td></tr>
          <tr v-if="!loading && !data.length"><td colspan="8" class="px-5 py-12 text-center text-slate-500">Tidak ada kegiatan pada filter ini.</td></tr>
        </tbody></table></div>
      <p v-if="data.length > preview.length" class="border-t border-slate-100 px-5 py-3 text-sm text-slate-500">Menampilkan {{ preview.length }} dari {{ data.length }} kegiatan — seluruhnya ikut diekspor ke Excel.</p>
    </section>
  </div>
</template>
