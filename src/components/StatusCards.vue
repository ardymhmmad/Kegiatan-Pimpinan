<script setup>
import { ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import { badgeStyle } from '@/lib/color'
defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const target = ref(null), status = ref(''), note = ref(''), err = ref(''), busy = ref(false)
// "H. Muhammad Noor, S.E., M.AP." -> "MN"
const initials = (n = '') => { const w = n.split(',')[0].split(/\s+/).filter((x) => x && !/\.$/.test(x)); return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '?' }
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
      <button class="btn mt-2 w-full" @click="open(d)"><Icon name="edit" :size="16" />Ubah Status</button>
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
</template>
