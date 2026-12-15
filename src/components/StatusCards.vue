<script setup>
import { ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { badge } from '@/lib/badge'
import Modal from './Modal.vue'
import QuickFill from './QuickFill.vue'
defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const target = ref(null), f = ref({ status_description: '', status_note: '' }), err = ref(''), busy = ref(false)
function open(d) { target.value = d; err.value = ''; f.value = { status_description: d.status_description || '', status_note: d.status_note || '' } }
async function save() {
  err.value = ''
  if (!f.value.status_description.trim()) { err.value = 'Isi status kehadiran.'; return }
  busy.value = true
  const { data, error } = await supabase.from('divisions').update({
    status_description: f.value.status_description.trim(), status_note: f.value.status_note.trim() || null,
  }).eq('id', target.value.id).select('id')
  busy.value = false
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Status tidak tersimpan (cek hak akses bidang).'; return }
  target.value = null; emit('changed')
}
</script>
<template>
  <div class="grid gap-3 sm:grid-cols-2">
    <div v-for="d in divisions" :key="d.id" class="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
      <div class="font-semibold text-slate-800">{{ d.leader_position || d.name }}</div>
      <div class="text-xs text-slate-500">{{ d.leader_name }} · {{ d.name }}</div>
      <span class="mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold" :class="badge(d.status_description)">{{ d.status_description }}</span>
      <div class="mt-1 flex items-end justify-between gap-2">
        <span class="text-xs text-slate-500">{{ d.status_note }}</span>
        <button class="btn !px-2 !py-1 !text-xs" @click="open(d)">⇄ Ubah Status</button>
      </div>
    </div>
    <p v-if="!divisions?.length" class="col-span-full p-4 text-center text-sm text-slate-500">Belum ada bidang.</p>
  </div>
  <Modal v-if="target" :title="'Ubah Status — ' + (target.leader_position || target.name)" @close="target = null">
    <div class="space-y-3">
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div><label class="lbl">Status kehadiran (badge besar di layar)</label><input v-model="f.status_description" class="inp" placeholder="mis. Kabid berhadir" /></div>
      <QuickFill @pick="(v) => (f.status_description = v)" />
      <div><label class="lbl">Catatan (opsional)</label><input v-model="f.status_note" class="inp" /></div>
      <div class="flex justify-end gap-2"><button class="btn" @click="target = null">Batal</button><button class="btn-p" :disabled="busy" @click="save">Simpan status</button></div>
    </div>
  </Modal>
</template>
