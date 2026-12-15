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
  <div class="grid gap-5 xl:grid-cols-5">
    <section class="card xl:col-span-2">
      <h3 class="mb-3 font-bold text-navy">Status Pimpinan Hari Ini</h3>
      <StatusCards :divisions="scoped" @changed="emit('changed')" />
    </section>
    <section class="card xl:col-span-3">
      <h3 class="font-bold text-navy">{{ isToday ? 'Tabel Agenda Hari Ini - Real-Time' : 'Tabel Agenda' }}</h3>
      <p class="mb-3 text-sm text-slate-500">Daftar Agenda {{ dateLabel }}</p>
      <p v-if="err && !showForm" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div class="overflow-x-auto"><table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs font-semibold text-slate-600"><tr><th class="p-2">Waktu</th><th class="p-2">Pimpinan / Bidang</th><th class="p-2">Nama Kegiatan</th><th class="p-2">Lokasi</th><th class="p-2">Status</th><th class="p-2">Aksi</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="border-b align-top">
            <td class="p-2 whitespace-nowrap">{{ fmtTime(r.start_time) }} -<br />{{ fmtTime(r.end_time) }}</td>
            <td class="p-2">{{ divName(r.division_id) }}</td><td class="p-2">{{ r.event_name }}</td><td class="p-2">{{ r.location }}</td>
            <td class="p-2"><span class="inline-block rounded-md px-2 py-0.5 text-xs font-semibold" :class="badge(r.attendance_status, 'soft')">{{ r.attendance_status }}</span></td>
            <td class="p-2 whitespace-nowrap"><button class="mr-1 rounded bg-blue-600 px-2 py-1 text-white" title="Ubah" @click="edit(r)">✎</button><button class="rounded bg-red-600 px-2 py-1 text-white" title="Hapus" @click="remove(r)">🗑</button></td>
          </tr>
          <tr v-if="!rows.length"><td colspan="6" class="p-6 text-center text-slate-500">Belum ada agenda pada tanggal ini.</td></tr>
        </tbody></table></div>
    </section>
  </div>
  <Modal v-if="showForm" :title="editId ? 'Ubah Kegiatan' : 'Tambah Kegiatan Baru'" @close="showForm = false">
    <p v-if="err" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
    <div class="grid gap-3 md:grid-cols-2">
      <div v-if="auth.isSuper && !divisionId" class="md:col-span-2"><label class="lbl">Bidang</label>
        <select v-model="f.division_id" class="inp"><option value="">— pilih bidang —</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>
      <div class="md:col-span-2"><label class="lbl">Nama kegiatan</label><input v-model="f.event_name" class="inp" /></div>
      <div><label class="lbl">Mulai (WITA)</label><input v-model="f.start" type="datetime-local" class="inp" /></div>
      <div><label class="lbl">Selesai (WITA)</label><input v-model="f.end" type="datetime-local" class="inp" /></div>
      <div><label class="lbl">Lokasi</label><input v-model="f.location" class="inp" /></div>
      <div><label class="lbl">Keterangan (opsional)</label><input v-model="f.description" class="inp" /></div>
      <div class="space-y-2 md:col-span-2"><label class="lbl">Status kehadiran agenda ini</label>
        <input v-model="f.attendance_status" class="inp" placeholder="mis. Staf a.n. Budi berhadir" />
        <QuickFill @pick="(v) => (f.attendance_status = v)" /></div>
    </div>
    <div class="mt-4 flex justify-end gap-2"><button class="btn" @click="showForm = false">Batal</button><button class="btn-p" :disabled="busy" @click="save">{{ editId ? 'Simpan perubahan' : 'Tambah agenda' }}</button></div>
  </Modal>
</template>
