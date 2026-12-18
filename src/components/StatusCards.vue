<script setup>
import { ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import { badgeStyle, validColor } from '@/lib/color'
import ColorPick from './ColorPick.vue'
import { parseSubs } from '@/lib/subleaders'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const MAX_SUB = 3
const target = ref(null), status = ref(''), note = ref(''), err = ref(''), busy = ref(false)
const subTarget = ref(null), subOn = ref(false), subs = ref([]), subErr = ref(''), subBusy = ref(false)
// "H. Muhammad Noor, S.E., M.AP." -> "MN"
const initials = (n = '') => { const w = n.split(',')[0].split(/\s+/).filter((x) => x && !/\.$/.test(x)); return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '?' }
const subCount = (d) => parseSubs(d.subleaders).length

function open(d) { target.value = d; status.value = d.status_description || ''; note.value = d.status_note || ''; err.value = '' }
async function save() {
  err.value = ''
  if (!status.value.trim()) { err.value = 'Isi status kehadiran.'; return }
  busy.value = true
  const { data, error } = await supabase.from('divisions').update({ status_description: status.value.trim(), status_note: note.value.trim() || null }).eq('id', target.value.id).select('id')
  busy.value = false
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Status tidak tersimpan (cek hak akses bidang).'; return }
  target.value = null; emit('changed')
}

// ---- Pimpinan Sub-Bidang (Kasubbid), opsional ----
const blankSub = () => ({ position: '', position_color: '', name: '', status: '', status_color: '' })
function openSub(d) {
  subTarget.value = d; subErr.value = ''; subOn.value = !!d.show_subleaders
  subs.value = parseSubs(d.subleaders).slice(0, MAX_SUB).map((x) => ({ position: x.position || '', position_color: x.position_color || '', name: x.name || '', status: x.status || '', status_color: x.status_color || '' }))
  if (!subs.value.length) subs.value = [blankSub()]
}
const addSub = () => { if (subs.value.length < MAX_SUB) subs.value.push(blankSub()) }
const delSub = (i) => subs.value.splice(i, 1)
async function saveSub() {
  subErr.value = ''
  const clean = subs.value.map((x) => {
    const o = { position: x.position.trim(), name: x.name.trim(), status: x.status.trim() }
    if (validColor(x.position_color)) o.position_color = x.position_color // opsional
    if (validColor(x.status_color)) o.status_color = x.status_color
    return o
  }).filter((x) => x.position || x.name).slice(0, MAX_SUB)
  subBusy.value = true
  const { data, error } = await supabase.from('divisions').update({ show_subleaders: subOn.value, subleaders: clean }).eq('id', subTarget.value.id).select('id')
  subBusy.value = false
  if (error) { subErr.value = error.message; return }
  if (!data?.length) { subErr.value = 'Tidak tersimpan (cek hak akses bidang).'; return }
  subTarget.value = null; emit('changed')
}
</script>
<template>
  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
    <article v-for="d in divisions" :key="d.id" class="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pl-5 shadow-sm">
      <span class="absolute inset-y-0 left-0 w-1.5" :class="theme(d.status_description).dot"></span>
      <div class="flex items-start gap-3">
        <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-base font-bold" :style="badgeStyle(d.badge_color)">{{ initials(d.leader_name) }}</div>
        <div class="min-w-0 flex-1"><div class="truncate font-semibold">{{ d.leader_position || d.name }}</div><div class="truncate text-sm text-slate-500">{{ d.leader_name }}</div></div>
        <a :href="'/display/' + d.slug" target="_blank" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-navy" title="Buka layar display bidang ini" aria-label="Buka layar display bidang ini"><Icon name="tv" :size="18" /></a>
      </div>
      <div class="mt-3 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold" :class="theme(d.status_description).soft">
        <span class="relative flex h-2.5 w-2.5 shrink-0"><span class="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" :class="theme(d.status_description).dot"></span><span class="relative inline-flex h-2.5 w-2.5 rounded-full" :class="theme(d.status_description).dot"></span></span>
        <span class="min-w-0">{{ d.status_description }}</span>
      </div>
      <p class="mt-2 min-h-[1.25rem] text-xs text-slate-500">{{ d.status_note ? 'Catatan: ' + d.status_note : 'Belum ada catatan' }}</p>
      <p class="mt-1 text-xs" :class="d.show_subleaders ? 'text-emerald-700' : 'text-slate-400'">Kasubbid di layar: {{ d.show_subleaders ? 'Aktif (' + subCount(d) + ')' : 'Nonaktif' }}</p>
      <div class="mt-2 grid grid-cols-2 gap-2">
        <button class="btn" @click="open(d)"><Icon name="edit" :size="16" />Ubah Status</button>
        <button class="btn" @click="openSub(d)"><Icon name="users" :size="16" />Kasubbid</button>
      </div>
    </article>
    <p v-if="!divisions?.length" class="col-span-full py-6 text-center text-sm text-slate-500">Belum ada bidang.</p>
  </div>

  <Modal v-if="target" :title="'Ubah Status — ' + (target.leader_position || target.name)" @close="target = null">
    <div class="space-y-4">
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div><label class="lbl">Status kehadiran pimpinan</label>
        <input v-model="status" type="text" class="inp" placeholder="Contoh: Kabid berhadir / Diwakili staf / Dinas luar" @keyup.enter="save" /></div>
      <div><label class="lbl">Catatan (opsional)</label><input v-model="note" type="text" class="inp" placeholder="mis. Rapat internal sampai 11.00" @keyup.enter="save" /></div>
      <div class="flex justify-end gap-2"><button class="btn" @click="target = null">Batal</button><button class="btn-p" :disabled="busy" @click="save">Simpan</button></div>
    </div>
  </Modal>

  <Modal v-if="subTarget" :title="'Pimpinan Sub-Bidang — ' + subTarget.name" @close="subTarget = null">
    <div class="space-y-4">
      <p v-if="subErr" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ subErr }}</p>
      <div class="flex items-center gap-3">
        <button type="button" role="switch" :aria-checked="subOn" class="relative h-6 w-11 shrink-0 rounded-full transition" :class="subOn ? 'bg-emerald-500' : 'bg-slate-300'" @click="subOn = !subOn">
          <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="subOn ? 'left-[1.375rem]' : 'left-0.5'"></span></button>
        <span class="text-sm"><b>Tampilkan Pimpinan Sub-Bidang (Kasubbid) di Layar</b><br /><span class="text-xs text-slate-500">Nonaktif = layar hanya menampilkan 1 Kepala Bidang.</span></span>
      </div>
      <template v-if="subOn">
        <div v-for="(s, i) in subs" :key="i" class="space-y-2 rounded-xl border border-slate-200 p-3">
          <div class="flex items-center justify-between"><span class="text-xs font-semibold uppercase tracking-wide text-slate-500">Kasubbid {{ i + 1 }}</span>
            <button type="button" class="text-xs text-red-600 hover:underline" @click="delSub(i)">Hapus</button></div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div><label class="lbl">Jabatan</label><input v-model="s.position" type="text" class="inp" placeholder="Kasubbid Perencanaan" />
              <p class="mt-1.5 text-[11px] text-slate-500">Warna teks jabatan</p><ColorPick v-model="s.position_color" fallback="#0b2545" /></div>
            <div><label class="lbl">Nama</label><input v-model="s.name" type="text" class="inp" placeholder="Nama pejabat" /></div>
          </div>
          <div><label class="lbl">Status kehadiran</label>
            <div class="flex items-center gap-2"><input v-model="s.status" type="text" class="inp" placeholder="Contoh: Hadir / Dinas luar" />
              <span v-if="s.status" class="shrink-0 rounded-full px-3 py-1 text-xs font-semibold" :class="validColor(s.status_color) ? '' : theme(s.status).pill" :style="validColor(s.status_color) ? { backgroundColor: s.status_color, color: '#ffffff' } : null">{{ s.status }}</span></div>
            <p class="mt-1.5 text-[11px] text-slate-500">Warna badge status (kosong = warna otomatis dari teks status)</p><ColorPick v-model="s.status_color" fallback="#059669" /></div>
        </div>
        <button v-if="subs.length < MAX_SUB" type="button" class="btn" @click="addSub"><Icon name="plus" :size="16" />Tambah Kasubbid ({{ subs.length }}/{{ MAX_SUB }})</button>
      </template>
      <div class="flex justify-end gap-2"><button class="btn" @click="subTarget = null">Batal</button><button class="btn-p" :disabled="subBusy" @click="saveSub">{{ subBusy ? 'Menyimpan…' : 'Simpan' }}</button></div>
    </div>
  </Modal>
</template>
