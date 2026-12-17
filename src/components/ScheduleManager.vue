<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { theme } from '@/lib/badge'
import { dayRange, fmtTimeCol, fmtDayRange, toInput, fromInput, todayInput, isAllDay, isMultiDay, toDateInput, allDayStart, allDayEnd } from '@/lib/time'
import QuickFill from './QuickFill.vue'
import StatusCards from './StatusCards.vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'

const ALL = '__all__' // pilihan "Semua Bidang (Broadcast)"
const props = defineProps({ divisions: Array, scoped: Array, divisionId: String, refreshKey: Number })
const emit = defineEmits(['changed'])
const auth = useAuth()
const MODES = [{ k: 'today', t: 'Hari Ini' }, { k: 'upcoming', t: 'Mendatang' }, { k: 'all', t: 'Semua' }]
const mode = ref('today'), date = ref(todayInput()), now = ref(new Date())
const rowsRaw = ref([]), err = ref(''), busy = ref(false), editId = ref(null), editRow = ref(null), showForm = ref(false), delTarget = ref(null)
let tick = null
const blank = () => ({ division_id: props.divisionId || '', isGlobal: false, event_name: '', location: '', allDay: false, startDate: '', endDate: '', start: '', end: '', attendance_status: 'Kabid berhadir', description: '' })
const f = reactive(blank())

// Tanpa bidang terpilih: kegiatan broadcast cukup tampil satu baris (bukan satu per bidang)
const rows = computed(() => {
  if (props.divisionId) return rowsRaw.value
  const seen = new Set()
  return rowsRaw.value.filter((r) => { if (!r.is_global || !r.group_id) return true; if (seen.has(r.group_id)) return false; seen.add(r.group_id); return true })
})
const divName = (r) => (r.is_global && !props.divisionId ? 'Semua Bidang' : props.divisions?.find((d) => d.id === r.division_id)?.name || '-')
const canManage = (r) => auth.isSuper || !r.is_global // staff tidak boleh mengubah/menghapus kegiatan broadcast
const shortDate = computed(() => new Date(date.value + 'T12:00:00+08:00').toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'short', year: 'numeric' }))
const allDayPreview = computed(() => (f.allDay && f.startDate ? fmtDayRange(allDayStart(f.startDate), allDayEnd(f.endDate && f.endDate >= f.startDate ? f.endDate : f.startDate)) : ''))
const title = computed(() => ({ today: 'Tabel Agenda Hari Ini - Real-Time', upcoming: 'Agenda Mendatang', all: 'Semua Agenda', date: `Agenda ${shortDate.value}` })[mode.value])
const endOf = (r) => (r.end_time ? new Date(r.end_time) : new Date(new Date(r.start_time).getTime() + 3600e3))
const isLive = (r) => now.value >= new Date(r.start_time) && now.value <= endOf(r)
const isPast = (r) => now.value > endOf(r)

async function load() {
  err.value = ''
  let q = supabase.from('schedules').select('*').order('start_time', { ascending: mode.value !== 'all' })
  if (props.divisionId) q = q.eq('division_id', props.divisionId)
  if (mode.value === 'today' || mode.value === 'date') {
    const [a, b] = dayRange(mode.value === 'today' ? todayInput() : date.value)
    q = q.lt('start_time', b).or(`end_time.gte.${a},and(end_time.is.null,start_time.gte.${a})`) // kegiatan lintas hari ikut tampil
  } else if (mode.value === 'upcoming') {
    const a = new Date().toISOString()
    q = q.or(`end_time.gte.${a},and(end_time.is.null,start_time.gte.${a})`).limit(300)
  } else q = q.limit(600)
  const { data, error } = await q
  if (error) { err.value = error.message; return }
  rowsRaw.value = data
}
function setMode(m) { mode.value = m; if (m === 'today') date.value = todayInput(); load() }
function onDate() { if (date.value) { mode.value = 'date'; load() } }
function openNew() { editId.value = null; editRow.value = null; Object.assign(f, blank()); err.value = ''; showForm.value = true }
function edit(r) {
  if (!canManage(r)) { err.value = 'Kegiatan lintas bidang hanya dapat diubah oleh Superadmin.'; return }
  editId.value = r.id; editRow.value = r; err.value = ''
  const ad = isAllDay(r.start_time, r.end_time)
  Object.assign(f, {
    division_id: r.is_global ? ALL : r.division_id, isGlobal: !!r.is_global, event_name: r.event_name, location: r.location,
    allDay: ad, startDate: toDateInput(r.start_time), endDate: ad && isMultiDay(r.start_time, r.end_time) ? toDateInput(r.end_time) : '',
    start: ad ? '' : toInput(r.start_time), end: !ad && r.end_time ? toInput(r.end_time) : '',
    attendance_status: r.attendance_status, description: r.description || '',
  })
  showForm.value = true
}
// Broadcast: satu kegiatan -> satu baris per bidang dengan group_id yang sama
async function saveGlobal(base) {
  const by = auth.session.user.id, gid = editRow.value?.group_id
  const mk = (d, group_id) => ({ ...base, division_id: d.id, group_id, is_global: true, created_by: by })
  if (editId.value && gid) {
    const { data, error } = await supabase.from('schedules').update(base).eq('group_id', gid).select('id,division_id')
    if (error) throw error
    if (!data?.length) throw new Error('Tidak ada data tersimpan (cek hak akses).')
    const have = new Set(data.map((x) => x.division_id)), missing = (props.divisions || []).filter((d) => !have.has(d.id)) // bidang baru
    if (missing.length) { const { error: e2 } = await supabase.from('schedules').insert(missing.map((d) => mk(d, gid))); if (e2) throw e2 }
    return
  }
  if (!props.divisions?.length) throw new Error('Belum ada bidang untuk menerima kegiatan broadcast.')
  const group_id = crypto.randomUUID()
  const { data, error } = await supabase.from('schedules').insert(props.divisions.map((d) => mk(d, group_id))).select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Tidak ada data tersimpan (cek hak akses).')
}
async function save() {
  err.value = ''
  const division_id = auth.isSuper ? f.division_id : auth.profile?.division_id
  if (!division_id) { err.value = 'Pilih bidang terlebih dahulu.'; return }
  if (!f.event_name.trim()) { err.value = 'Nama kegiatan wajib diisi.'; return }
  let start_time, end_time
  if (f.allDay) { // kegiatan tanpa jam: cukup tanggal mulai (dan tanggal selesai bila lebih dari satu hari)
    if (!f.startDate) { err.value = 'Tanggal mulai wajib diisi.'; return }
    if (f.endDate && f.endDate < f.startDate) { err.value = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'; return }
    start_time = allDayStart(f.startDate); end_time = allDayEnd(f.endDate || f.startDate)
  } else {
    if (!f.start) { err.value = 'Waktu mulai wajib diisi.'; return }
    if (f.end && f.end < f.start) { err.value = 'Waktu selesai tidak boleh sebelum waktu mulai.'; return }
    start_time = fromInput(f.start); end_time = f.end ? fromInput(f.end) : null
  }
  const base = {
    event_name: f.event_name.trim(), location: f.location.trim(), start_time, end_time,
    attendance_status: f.attendance_status.trim() || 'Kabid berhadir', description: f.description.trim() || null,
  }
  busy.value = true
  try {
    if (division_id === ALL) await saveGlobal(base)
    else {
      const res = editId.value
        ? await supabase.from('schedules').update({ ...base, division_id }).eq('id', editId.value).select('id')
        : await supabase.from('schedules').insert({ ...base, division_id, created_by: auth.session.user.id }).select('id')
      if (res.error) throw res.error
      if (!res.data?.length) throw new Error('Tidak ada data tersimpan (cek hak akses bidang).')
    }
    showForm.value = false; await load()
  } catch (e) { err.value = e.message; console.error(e) }
  finally { busy.value = false }
}
async function doDelete() {
  const r = delTarget.value
  busy.value = true
  const q = r.is_global && r.group_id ? supabase.from('schedules').delete().eq('group_id', r.group_id) : supabase.from('schedules').delete().eq('id', r.id)
  const { data, error } = await q.select('id')
  busy.value = false
  if (error) { err.value = error.message; delTarget.value = null; return }
  if (!data?.length) { err.value = 'Agenda tidak terhapus (cek hak akses).'; delTarget.value = null; return }
  delTarget.value = null; await load()
}
watch(() => [props.divisionId, props.refreshKey], load)
onMounted(() => { load(); tick = setInterval(() => (now.value = new Date()), 30000) })
onUnmounted(() => clearInterval(tick))
defineExpose({ openNew })
</script>
<template>
  <div class="space-y-5">
    <section class="card">
      <h2 class="mb-4 text-lg font-bold">Status Kehadiran Pimpinan Saat Ini</h2>
      <StatusCards :divisions="scoped" @changed="emit('changed')" />
    </section>

    <section class="card !p-0 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div><h2 class="text-lg font-bold">{{ title }}</h2><p class="text-sm text-slate-500">{{ rows.length }} agenda</p></div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-full bg-slate-100 p-1">
            <button v-for="m in MODES" :key="m.k" class="rounded-full px-4 py-1.5 text-sm font-medium" :class="mode === m.k ? 'bg-white text-navy shadow' : 'text-slate-500 hover:text-slate-800'" @click="setMode(m.k)">{{ m.t }}</button>
          </div>
          <label class="relative flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm" :class="mode === 'date' ? 'border-navy bg-white text-navy' : 'border-slate-300 text-slate-600'">
            <Icon name="calendar" :size="16" />{{ mode === 'date' ? shortDate : 'Pilih tanggal' }}
            <input v-model="date" type="date" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" @change="onDate" @click="$event.target.showPicker?.()" />
          </label>
        </div>
      </div>
      <p v-if="err && !showForm" class="m-4 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div class="overflow-x-auto"><table class="w-full min-w-[52rem] text-left text-sm">
        <thead class="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500"><tr><th class="px-5 py-3">Waktu</th><th class="px-3 py-3">Pimpinan / Bidang</th><th class="px-3 py-3">Nama Kegiatan</th><th class="px-3 py-3">Lokasi</th><th class="px-3 py-3">Status</th><th class="px-5 py-3">Aksi</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="border-b border-slate-100 align-top transition hover:bg-slate-50" :class="{ 'bg-amber-50/70 shadow-[inset_4px_0_0_0_#f59e0b]': isLive(r), 'opacity-60': isPast(r) }">
            <td class="px-5 py-4"><div class="whitespace-nowrap font-semibold">{{ fmtTimeCol(r.start_time, r.end_time) }}</div><div class="mt-0.5 text-xs text-slate-500">{{ fmtDayRange(r.start_time, r.end_time) }}</div></td>
            <td class="px-3 py-4">{{ divName(r) }}</td>
            <td class="px-3 py-4">
              <div v-if="isLive(r) || r.is_global" class="mb-1 flex flex-wrap gap-1">
                <span v-if="isLive(r)" class="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"><span class="h-1.5 w-1.5 animate-pulse rounded-full bg-white"></span>Sedang berlangsung</span>
                <span v-if="r.is_global" class="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-200">Umum / Lintas Bidang</span>
              </div>
              <div class="font-medium">{{ r.event_name }}</div></td>
            <td class="px-3 py-4">{{ r.location || '—' }}</td>
            <td class="px-3 py-4"><span class="inline-block rounded-full px-3 py-1 text-xs font-semibold" :class="theme(r.attendance_status).pill">{{ r.attendance_status }}</span></td>
            <td class="px-5 py-4"><div class="flex gap-2">
              <button class="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40" :disabled="!canManage(r)" :title="canManage(r) ? 'Ubah agenda' : 'Kegiatan lintas bidang hanya dapat diubah Superadmin'" aria-label="Ubah agenda" @click="edit(r)"><Icon name="edit" :size="16" /></button>
              <button class="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40" :disabled="!canManage(r)" :title="canManage(r) ? 'Hapus agenda' : 'Kegiatan lintas bidang hanya dapat dihapus Superadmin'" aria-label="Hapus agenda" @click="delTarget = r"><Icon name="trash" :size="16" /></button></div></td>
          </tr>
          <tr v-if="!rows.length"><td colspan="6" class="px-5 py-12 text-center text-slate-500">Belum ada agenda pada filter ini.</td></tr>
        </tbody></table></div>
    </section>
  </div>

  <Modal v-if="showForm" :title="editId ? 'Ubah kegiatan' : 'Tambah Kegiatan Baru'" @close="showForm = false">
    <p v-if="err" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
    <div class="grid gap-3 sm:grid-cols-2">
      <div v-if="auth.isSuper" class="sm:col-span-2"><label class="lbl">Bidang</label>
        <select v-model="f.division_id" class="inp" :disabled="!!editId && f.isGlobal">
          <option value="">— pilih bidang —</option>
          <option v-if="!editId || f.isGlobal" :value="ALL">★ Semua Bidang (Broadcast / Lintas Bidang)</option>
          <option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
        <p v-if="f.division_id === ALL" class="mt-1 rounded-lg bg-indigo-50 p-2 text-xs text-indigo-700">Kegiatan ini otomatis tampil di <b>{{ divisions?.length || 0 }} bidang</b> dan berlabel "Umum / Lintas Bidang". Mengubah atau menghapusnya berlaku untuk semua bidang.</p></div>
      <div class="sm:col-span-2"><label class="lbl">Nama kegiatan</label><input v-model="f.event_name" class="inp" /></div>
      <div class="flex items-center gap-3 sm:col-span-2">
        <button type="button" role="switch" :aria-checked="f.allDay" class="relative h-6 w-11 shrink-0 rounded-full transition" :class="f.allDay ? 'bg-emerald-500' : 'bg-slate-300'" @click="f.allDay = !f.allDay">
          <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="f.allDay ? 'left-[1.375rem]' : 'left-0.5'"></span></button>
        <span class="text-sm"><b>Tanpa jam</b> — kegiatan seharian / beberapa hari (cukup isi tanggal)</span>
      </div>
      <template v-if="f.allDay">
        <div><label class="lbl">Tanggal Mulai</label><input v-model="f.startDate" type="date" class="inp" /></div>
        <div><label class="lbl">Tanggal Selesai (kosongkan bila 1 hari)</label><input v-model="f.endDate" type="date" class="inp" /></div>
        <p v-if="allDayPreview" class="rounded-lg bg-blue-50 p-2 text-sm text-blue-800 sm:col-span-2">Akan tampil: <b>{{ allDayPreview }}</b> · Waktu: Seharian</p>
      </template>
      <template v-else>
        <div><label class="lbl">Waktu Mulai (WITA)</label><input v-model="f.start" type="datetime-local" class="inp" /></div>
        <div><label class="lbl">Waktu Selesai (Opsional)</label><input v-model="f.end" type="datetime-local" class="inp" /></div>
      </template>
      <div><label class="lbl">Lokasi</label><input v-model="f.location" class="inp" /></div>
      <div><label class="lbl">Keterangan (opsional)</label><input v-model="f.description" class="inp" /></div>
      <div class="space-y-2 sm:col-span-2"><label class="lbl">Status kehadiran agenda ini</label>
        <input v-model="f.attendance_status" class="inp" placeholder="mis. Staf a.n. Budi berhadir" />
        <QuickFill @pick="(v) => (f.attendance_status = v)" /></div>
    </div>
    <div class="mt-4 flex justify-end gap-2"><button class="btn" @click="showForm = false">Batal</button><button class="btn-p" :disabled="busy" @click="save">{{ editId ? 'Simpan' : 'Tambah' }}</button></div>
  </Modal>

  <Modal v-if="delTarget" title="Hapus agenda?" @close="delTarget = null">
    <div class="flex gap-3"><div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><Icon name="alert" :size="20" /></div>
      <div><p class="font-medium">{{ delTarget.event_name }}</p>
        <p class="mt-1 text-sm text-slate-500">{{ delTarget.is_global ? 'Kegiatan lintas bidang ini akan dihapus dari SEMUA bidang dan hilang dari seluruh layar display.' : 'Agenda ini akan dihapus dan hilang dari layar display.' }} Tindakan ini tidak dapat dibatalkan.</p></div></div>
    <div class="mt-5 flex justify-end gap-2"><button class="btn" @click="delTarget = null">Batal</button><button class="btn-d !bg-red-600 !text-white hover:!bg-red-700" :disabled="busy" @click="doDelete">Ya, hapus</button></div>
  </Modal>
</template>
