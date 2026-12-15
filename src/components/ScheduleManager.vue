<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { badge } from '@/lib/badge'
import { dayRange, fmtTime, fmtDateLong, toInput, fromInput, todayInput } from '@/lib/time'
import QuickFill from './QuickFill.vue'
import StatusCards from './StatusCards.vue'
import Modal from './Modal.vue'

const props = defineProps({ divisions: Array, scoped: Array, divisionId: String, date: String, refreshKey: Number })
const emit = defineEmits(['changed'])
const auth = useAuth()
const rows = ref([]), err = ref(''), busy = ref(false), editId = ref(null), showForm = ref(false)
const blank = () => ({ division_id: props.divisionId || '', event_name: '', location: '', start: '', end: '', attendance_status: 'Kabid berhadir', description: '' })
const f = reactive(blank())
const divName = (id) => props.divisions?.find((d) => d.id === id)?.name || '-'
const isToday = computed(() => props.date === todayInput())
const dateLabel = computed(() => fmtDateLong(new Date(props.date + 'T12:00:00+08:00')))

async function load() {
  const [a, b] = dayRange(props.date)
  let q = supabase.from('schedules').select('*').gte('start_time', a).lt('start_time', b).order('start_time')
  if (props.divisionId) q = q.eq('division_id', props.divisionId)
  const { data, error } = await q
  if (error) { err.value = error.message; return }
  rows.value = data
}
function openNew() { editId.value = null; Object.assign(f, blank()); err.value = ''; showForm.value = true }
function edit(r) {
  editId.value = r.id; err.value = ''
  Object.assign(f, { division_id: r.division_id, event_name: r.event_name, location: r.location, start: toInput(r.start_time), end: toInput(r.end_time), attendance_status: r.attendance_status, description: r.description || '' })
  showForm.value = true
}
async function save() {
  err.value = ''
  const division_id = auth.isSuper ? (props.divisionId || f.division_id) : auth.profile?.division_id
  if (!division_id) { err.value = 'Pilih bidang terlebih dahulu.'; return }
  if (!f.event_name.trim() || !f.start || !f.end) { err.value = 'Nama kegiatan, waktu mulai, dan waktu selesai wajib diisi.'; return }
  if (f.end < f.start) { err.value = 'Waktu selesai tidak boleh sebelum waktu mulai.'; return }
  const payload = {
    division_id, event_name: f.event_name.trim(), location: f.location.trim(), start_time: fromInput(f.start), end_time: fromInput(f.end),
    attendance_status: f.attendance_status.trim() || 'Kabid berhadir', description: f.description.trim() || null,
  }
  busy.value = true
  const q = editId.value
    ? supabase.from('schedules').update(payload).eq('id', editId.value).select('id')
    : supabase.from('schedules').insert({ ...payload, created_by: auth.session.user.id }).select('id')
  const { data, error } = await q
  busy.value = false
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Tidak ada data tersimpan (cek hak akses bidang).'; return }
  showForm.value = false; await load()
}
async function remove(r) {
  if (!confirm(`Hapus agenda "${r.event_name}"?`)) return
  const { data, error } = await supabase.from('schedules').delete().eq('id', r.id).select('id')
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Agenda tidak terhapus (cek hak akses).'; return }
  await load()
}
watch(() => f.start, (v) => { if (v && !f.end) f.end = v })
watch(() => [props.date, props.divisionId, props.refreshKey], load)
onMounted(load)
defineExpose({ openNew })
</script>
<template>
  <div class="grid gap-4 lg:grid-cols-3">
    <section class="card lg:col-span-1">
      <h2 class="mb-3 text-sm font-semibold text-slate-500">Status pimpinan</h2>
      <StatusCards :divisions="scoped" @changed="emit('changed')" />
    </section>
    <section class="card lg:col-span-2">
      <div class="mb-1 flex items-baseline justify-between gap-2"><h2 class="text-sm font-semibold text-slate-500">{{ isToday ? 'Agenda hari ini' : 'Agenda' }}</h2>
        <span class="text-xs text-slate-400">{{ dateLabel }}</span></div>
      <p v-if="err && !showForm" class="my-2 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <ul class="divide-y divide-slate-200">
        <li v-for="r in rows" :key="r.id" class="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[7rem_1fr_auto]">
          <div class="text-sm font-medium tabular-nums">{{ fmtTime(r.start_time) }}–{{ fmtTime(r.end_time) }}</div>
          <div class="min-w-0">
            <div class="font-medium">{{ r.event_name }}</div>
            <div class="text-sm text-slate-500">{{ r.location || '—' }}<template v-if="!divisionId"> · {{ divName(r.division_id) }}</template></div>
            <div class="mt-1 flex items-center gap-1.5 text-sm"><span class="h-2 w-2 shrink-0 rounded-full" :class="badge(r.attendance_status)"></span>{{ r.attendance_status }}</div>
          </div>
          <div class="flex gap-2"><button class="btn" @click="edit(r)">Ubah</button><button class="btn-d" @click="remove(r)">Hapus</button></div>
        </li>
        <li v-if="!rows.length" class="py-8 text-center text-sm text-slate-500">Belum ada agenda pada tanggal ini.</li>
      </ul>
    </section>
  </div>
  <Modal v-if="showForm" :title="editId ? 'Ubah kegiatan' : 'Tambah kegiatan'" @close="showForm = false">
    <p v-if="err" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
    <div class="grid gap-3 sm:grid-cols-2">
      <div v-if="auth.isSuper && !divisionId" class="sm:col-span-2"><label class="lbl">Bidang</label>
        <select v-model="f.division_id" class="inp"><option value="">— pilih bidang —</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>
      <div class="sm:col-span-2"><label class="lbl">Nama kegiatan</label><input v-model="f.event_name" class="inp" /></div>
      <div><label class="lbl">Mulai (WITA)</label><input v-model="f.start" type="datetime-local" class="inp" /></div>
      <div><label class="lbl">Selesai (WITA)</label><input v-model="f.end" type="datetime-local" class="inp" /></div>
      <div><label class="lbl">Lokasi</label><input v-model="f.location" class="inp" /></div>
      <div><label class="lbl">Keterangan (opsional)</label><input v-model="f.description" class="inp" /></div>
      <div class="space-y-2 sm:col-span-2"><label class="lbl">Status kehadiran agenda ini</label>
        <input v-model="f.attendance_status" class="inp" placeholder="mis. Staf a.n. Budi berhadir" />
        <QuickFill @pick="(v) => (f.attendance_status = v)" /></div>
    </div>
    <div class="mt-4 flex justify-end gap-2"><button class="btn" @click="showForm = false">Batal</button><button class="btn-p" :disabled="busy" @click="save">{{ editId ? 'Simpan' : 'Tambah' }}</button></div>
  </Modal>
</template>
