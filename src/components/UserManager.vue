<script setup>
import { ref, reactive, onMounted } from 'vue'
import { callApi } from '@/lib/api'
defineProps({ divisions: Array })
const users = ref([]), err = ref(''), ok = ref(''), busy = ref(false)
const f = reactive({ email: '', password: '', full_name: '', role: 'staff_bidang', division_id: '' })
async function run(fn, msg) {
  err.value = ''; ok.value = ''; busy.value = true
  try { await fn(); ok.value = msg; await load() } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function load() { users.value = (await callApi('list')).users }
const create = () => run(async () => { await callApi('create', { ...f }); Object.assign(f, { email: '', password: '', full_name: '', role: 'staff_bidang', division_id: '' }) }, 'Akun dibuat.')
const update = (u) => run(() => callApi('update', { id: u.id, full_name: u.full_name, role: u.role, division_id: u.division_id }), 'Akun diperbarui.')
function reset(u) { const p = prompt(`Password baru untuk ${u.email} (min. 6 karakter):`); if (p) run(() => callApi('reset', { id: u.id, password: p }), 'Password direset.') }
function remove(u) { if (confirm(`Hapus akun ${u.email}?`)) run(() => callApi('delete', { id: u.id }), 'Akun dihapus.') }
onMounted(() => run(load, ''))
</script>
<template>
  <div class="space-y-4">
    <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
    <p v-if="ok" class="rounded bg-green-50 p-2 text-sm text-green-700">{{ ok }}</p>
    <section class="card">
      <h3 class="mb-3 font-semibold">Tambah akun</h3>
      <div class="grid gap-3 md:grid-cols-3">
        <div><label class="lbl">Nama lengkap</label><input v-model="f.full_name" class="inp" /></div>
        <div><label class="lbl">Email</label><input v-model="f.email" type="email" class="inp" /></div>
        <div><label class="lbl">Password awal</label><input v-model="f.password" type="text" class="inp" /></div>
        <div><label class="lbl">Peran</label><select v-model="f.role" class="inp"><option value="staff_bidang">Staff Bidang</option><option value="superadmin">Superadmin</option></select></div>
        <div><label class="lbl">Bidang</label><select v-model="f.division_id" class="inp"><option value="">— tanpa bidang —</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select></div>
      </div>
      <button class="btn-p mt-3" :disabled="busy" @click="create">Buat akun</button>
    </section>
    <section class="card overflow-x-auto"><table class="w-full text-left text-sm">
      <thead class="border-b text-xs uppercase text-slate-500"><tr><th class="p-2">Nama / Email</th><th class="p-2">Peran</th><th class="p-2">Bidang</th><th class="p-2"></th></tr></thead>
      <tbody><tr v-for="u in users" :key="u.id" class="border-b">
        <td class="p-2"><b>{{ u.full_name }}</b><div class="text-xs text-slate-500">{{ u.email }}</div></td>
        <td class="p-2"><select v-model="u.role" class="inp !w-36" @change="update(u)"><option value="staff_bidang">Staff Bidang</option><option value="superadmin">Superadmin</option></select></td>
        <td class="p-2"><select v-model="u.division_id" class="inp !w-56" @change="update(u)"><option :value="null">— tanpa bidang —</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select></td>
        <td class="p-2 whitespace-nowrap text-right"><button class="btn !py-0.5" @click="reset(u)">Reset password</button> <button class="btn-d !py-0.5" @click="remove(u)">Hapus</button></td></tr></tbody></table></section>
  </div>
</template>
