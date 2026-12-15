<script setup>
import { ref, reactive } from 'vue'
import { supabase } from '@/lib/supabase'
const props = defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const blank = () => ({ name: '', slug: '', leader_name: '', leader_position: '' })
const f = reactive(blank()), editId = ref(null), err = ref(''), slugTouched = ref(false)
const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
function onName() { if (!editId.value && !slugTouched.value) f.slug = slugify(f.name) }
function reset() { editId.value = null; slugTouched.value = false; Object.assign(f, blank()) }
function edit(d) { editId.value = d.id; slugTouched.value = true; Object.assign(f, { name: d.name, slug: d.slug, leader_name: d.leader_name, leader_position: d.leader_position }) }
async function save() {
  err.value = ''
  if (!f.name.trim() || !f.slug.trim()) { err.value = 'Nama dan slug wajib diisi.'; return }
  const payload = { name: f.name.trim(), slug: slugify(f.slug), leader_name: f.leader_name.trim(), leader_position: f.leader_position.trim() }
  const q = editId.value ? supabase.from('divisions').update(payload).eq('id', editId.value).select('id') : supabase.from('divisions').insert(payload).select('id')
  const { data, error } = await q
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Tidak ada data tersimpan (cek hak akses).'; return }
  reset(); emit('changed')
}
async function remove(d) {
  if (!confirm(`Hapus bidang "${d.name}" beserta SEMUA jadwalnya?`)) return
  const { error } = await supabase.from('divisions').delete().eq('id', d.id)
  if (error) { err.value = error.message; return }
  emit('changed')
}
</script>
<template>
  <div class="space-y-4">
    <section class="card">
      <h3 class="mb-3 font-semibold">{{ editId ? 'Ubah bidang' : 'Tambah bidang' }}</h3>
      <p v-if="err" class="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div class="grid gap-3 md:grid-cols-2">
        <div><label class="lbl">Nama bidang</label><input v-model="f.name" class="inp" @input="onName" /></div>
        <div><label class="lbl">Slug URL display</label><input v-model="f.slug" class="inp" @input="slugTouched = true" /></div>
        <div><label class="lbl">Nama pimpinan</label><input v-model="f.leader_name" class="inp" /></div>
        <div><label class="lbl">Jabatan pimpinan</label><input v-model="f.leader_position" class="inp" /></div>
      </div>
      <div class="mt-3 flex gap-2"><button class="btn-p" @click="save">{{ editId ? 'Simpan' : 'Tambah' }}</button><button v-if="editId" class="btn" @click="reset">Batal</button></div>
    </section>
    <section class="card overflow-x-auto"><table class="w-full text-left text-sm">
      <thead class="border-b text-xs uppercase text-slate-500"><tr><th class="p-2">Bidang</th><th class="p-2">Pimpinan</th><th class="p-2">Display</th><th class="p-2"></th></tr></thead>
      <tbody><tr v-for="d in divisions" :key="d.id" class="border-b">
        <td class="p-2">{{ d.name }}</td><td class="p-2">{{ d.leader_name }}<div class="text-xs text-slate-500">{{ d.leader_position }}</div></td>
        <td class="p-2"><a :href="'/display/' + d.slug" target="_blank" class="text-blue-700 underline">/display/{{ d.slug }}</a></td>
        <td class="p-2 whitespace-nowrap text-right"><button class="btn !py-0.5" @click="edit(d)">Ubah</button> <button class="btn-d !py-0.5" @click="remove(d)">Hapus</button></td></tr>
        <tr v-if="!divisions?.length"><td colspan="4" class="p-4 text-center text-slate-500">Belum ada bidang.</td></tr></tbody></table></section>
  </div>
</template>
