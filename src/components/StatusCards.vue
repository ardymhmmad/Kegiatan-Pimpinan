<script setup>
import { ref } from 'vue'
import { supabase } from '@/lib/supabase'
import { badge } from '@/lib/badge'
import Modal from './Modal.vue'
import QuickFill from './QuickFill.vue'
import Icon from './Icon.vue'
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
  <div class="grid gap-4 sm:grid-cols-2">
    <div v-for="d in divisions" :key="d.id" class="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div class="text-lg font-semibold leading-tight">{{ d.leader_position || d.name }}</div>
      <div class="text-sm text-slate-500">{{ d.leader_name }}</div>
      <div class="mt-2"><span class="inline-block rounded-full px-3 py-1 text-sm font-semibold text-white" :class="badge(d.status_description)">{{ d.status_description }}</span></div>
      <div v-if="d.status_note" class="mt-1 text-xs text-slate-500">{{ d.status_note }}</div>
      <button class="btn mt-auto w-full !mt-3" @click="open(d)"><Icon name="edit" :size="16" />Ubah Status</button>
    </div>
    <p v-if="!divisions?.length" class="col-span-full py-6 text-center text-sm text-slate-500">Belum ada bidang.</p>
  </div>
  <Modal v-if="target" :title="'Ubah Status — ' + (target.leader_position || target.name)" @close="target = null">
    <div class="space-y-3">
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div><label class="lbl">Status kehadiran</label><input v-model="f.status_description" class="inp" placeholder="mis. Kabid berhadir" /></div>
      <QuickFill @pick="(v) => (f.status_description = v)" />
      <div><label class="lbl">Catatan (opsional)</label><input v-model="f.status_note" class="inp" /></div>
      <div class="flex justify-end gap-2 pt-1"><button class="btn" @click="target = null">Batal</button><button class="btn-p" :disabled="busy" @click="save">Simpan</button></div>
    </div>
  </Modal>
</template>
