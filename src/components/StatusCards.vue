<script setup>
import { ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const PRESETS = ['Kepala Badan berhadir', 'Sekretaris berhadir', 'Kabid berhadir', 'Kasubbag berhadir', 'Dinas Luar']
const target = ref(null), note = ref(''), staf = ref(''), custom = ref(''), err = ref(''), busy = ref(false)
// "H. Muhammad Noor, S.E., M.AP." -> "MN"
const initials = (n = '') => { const w = n.split(',')[0].split(/\s+/).filter((x) => x && !/\.$/.test(x)); return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '?' }
function open(d) { target.value = d; note.value = d.status_note || ''; staf.value = ''; custom.value = d.status_description || ''; err.value = '' }
async function save(text) {
  err.value = ''
  if (!text.trim()) { err.value = 'Isi status kehadiran.'; return }
  busy.value = true
  const { data, error } = await supabase.from('divisions').update({ status_description: text.trim(), status_note: note.value.trim() || null }).eq('id', target.value.id).select('id')
  busy.value = false
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Status tidak tersimpan (cek hak akses bidang).'; return }
  target.value = null; emit('changed')
}
</script>
<template>
  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
    <article v-for="d in divisions" :key="d.id" class="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pl-5 shadow-sm">
      <span class="absolute inset-y-0 left-0 w-1.5" :class="theme(d.status_description).dot"></span>
      <div class="flex items-start gap-3">
        <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy to-blue-600 text-base font-bold text-white">{{ initials(d.leader_name) }}</div>
        <div class="min-w-0 flex-1"><div class="truncate font-semibold">{{ d.leader_position || d.name }}</div><div class="truncate text-sm text-slate-500">{{ d.leader_name }}</div></div>
        <a :href="'/display/' + d.slug" target="_blank" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-navy" title="Buka layar display bidang ini" aria-label="Buka layar display bidang ini"><Icon name="tv" :size="18" /></a>
      </div>
      <div class="mt-3 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold" :class="theme(d.status_description).soft">
        <span class="relative flex h-2.5 w-2.5 shrink-0"><span class="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" :class="theme(d.status_description).dot"></span><span class="relative inline-flex h-2.5 w-2.5 rounded-full" :class="theme(d.status_description).dot"></span></span>
        <span class="min-w-0">{{ d.status_description }}</span>
      </div>
      <p class="mt-2 min-h-[1.25rem] text-xs text-slate-500">{{ d.status_note ? 'Catatan: ' + d.status_note : 'Belum ada catatan' }}</p>
      <button class="btn mt-2 w-full" @click="open(d)"><Icon name="edit" :size="16" />Ubah Status</button>
    </article>
    <p v-if="!divisions?.length" class="col-span-full py-6 text-center text-sm text-slate-500">Belum ada bidang.</p>
  </div>

  <Modal v-if="target" :title="'Ubah Status — ' + (target.leader_position || target.name)" @close="target = null">
    <div class="space-y-4">
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div><div class="lbl">Pilih status (sekali klik langsung tersimpan)</div>
        <div class="grid gap-2 sm:grid-cols-2">
          <button v-for="p in PRESETS" :key="p" :disabled="busy" class="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium hover:shadow disabled:opacity-50" :class="theme(p).soft" @click="save(p)"><span class="h-2.5 w-2.5 rounded-full" :class="theme(p).dot"></span>{{ p }}</button>
        </div></div>
      <div><label class="lbl">Diwakili staf</label>
        <div class="flex gap-2"><input v-model="staf" class="inp" placeholder="Nama staf…" @keyup.enter="staf.trim() && save(`Staf a.n. ${staf.trim()} berhadir`)" />
          <button class="btn-p shrink-0" :disabled="busy || !staf.trim()" @click="save(`Staf a.n. ${staf.trim()} berhadir`)">Simpan</button></div>
        <p class="mt-1 text-xs text-slate-500">Hasil: Staf a.n. {{ staf.trim() || '[Nama Staf]' }} berhadir</p></div>
      <div><label class="lbl">Atau ketik status bebas</label>
        <div class="flex gap-2"><input v-model="custom" class="inp" @keyup.enter="save(custom)" /><button class="btn-p shrink-0" :disabled="busy" @click="save(custom)">Simpan</button></div></div>
      <div><label class="lbl">Catatan (ikut tersimpan bersama status)</label><input v-model="note" class="inp" placeholder="mis. Rapat internal sampai 11.00" /></div>
    </div>
  </Modal>
</template>
