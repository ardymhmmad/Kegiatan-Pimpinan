<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { todayInput } from '@/lib/time'
import ScheduleManager from '@/components/ScheduleManager.vue'
import StatusCards from '@/components/StatusCards.vue'
import DivisionManager from '@/components/DivisionManager.vue'
import UserManager from '@/components/UserManager.vue'

const auth = useAuth(), router = useRouter()
const divisions = ref([]), selected = ref(''), tab = ref('jadwal'), err = ref(''), date = ref(todayInput()), refreshKey = ref(0), sm = ref(null)
let channel = null
const current = computed(() => divisions.value.find((d) => d.id === selected.value) || null)
const scoped = computed(() => (current.value ? [current.value] : divisions.value))
const menu = computed(() => [
  { k: 'jadwal', t: 'Manajemen Jadwal', i: '🗓' }, { k: 'status', t: 'Status Pimpinan', i: '✔' },
  ...(auth.isSuper ? [{ k: 'bidang', t: 'Master Bidang', i: '🏢' }, { k: 'akun', t: 'Manajemen User/Staf', i: '👥' }] : []),
])
const heads = {
  jadwal: ['Manajemen Agenda & Status Pimpinan', 'Kelola agenda dan status kehadiran pimpinan di setiap bidang BPKAD Provinsi Kalimantan Selatan'],
  status: ['Status Pimpinan', 'Ubah status kehadiran pimpinan yang tampil di layar ruangan'],
  bidang: ['Master Bidang', 'Kelola bidang, nama pimpinan, dan slug URL layar display'],
  akun: ['Manajemen User/Staf', 'Kelola akun Superadmin dan Staff Bidang'],
}
async function loadDivisions() {
  const { data, error } = await supabase.from('divisions').select('*').order('name')
  if (error) { err.value = error.message; return }
  divisions.value = data
  if (!auth.isSuper) selected.value = auth.profile?.division_id || ''
  else if (selected.value && !data.find((d) => d.id === selected.value)) selected.value = ''
}
function subscribe() {
  channel = supabase.channel('admin-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => refreshKey.value++)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'divisions' }, () => loadDivisions())
    .subscribe()
}
async function logout() { await auth.logout(); router.push('/login') }
watch(() => auth.profile, (p) => { if (p) loadDivisions() })
onMounted(() => { if (auth.profile) loadDivisions(); subscribe() })
onUnmounted(() => { if (channel) supabase.removeChannel(channel) })
</script>
<template>
  <div class="flex min-h-screen flex-col bg-slate-100 text-slate-800">
    <header class="flex h-16 items-center justify-between bg-navy px-5 text-white">
      <div class="flex items-center gap-4">
        <img src="/logo-placeholder.svg" class="h-10 w-10" alt="Logo" />
        <div class="leading-tight"><div class="font-bold">BPKAD PROV. KALSEL</div><div class="text-xs text-blue-200">Provinsi Kalimantan Selatan</div></div>
        <div class="ml-2 hidden border-l border-white/30 pl-4 text-lg font-bold uppercase md:block">Sistem Jadwal Kegiatan Pimpinan</div>
      </div>
      <div class="flex items-center gap-3">
        <div class="text-right leading-tight"><div class="text-sm font-semibold">{{ auth.profile?.full_name }} ({{ auth.isSuper ? 'Superadmin' : 'Staff Bidang' }})</div>
          <div class="text-xs text-blue-200">{{ current?.name || 'Semua Bidang' }}</div></div>
        <button class="rounded-lg border border-white/40 px-3 py-1.5 text-sm hover:bg-white/10" @click="logout">Keluar</button>
      </div>
    </header>
    <div class="flex flex-1">
      <aside class="w-60 shrink-0 bg-navy-side p-3 text-sm text-slate-300">
        <button v-for="m in menu" :key="m.k" class="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10" :class="tab === m.k && '!bg-white/15 font-semibold text-white'" @click="tab = m.k">
          <span class="w-5 text-center">{{ m.i }}</span>{{ m.t }}</button>
      </aside>
      <main class="min-w-0 flex-1 space-y-5 p-5">
        <div class="rounded-xl bg-gradient-to-r from-navy to-blue-700 px-6 py-5 text-white shadow">
          <h1 class="text-2xl font-bold">{{ heads[tab][0] }}</h1><p class="text-sm text-blue-100">{{ heads[tab][1] }}</p></div>
        <p v-if="auth.profileError" class="rounded bg-red-50 p-3 text-sm text-red-700">Profil gagal dimuat: {{ auth.profileError }}</p>
        <p v-if="err" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ err }}</p>

        <div v-if="tab === 'jadwal' || tab === 'status'" class="card flex flex-wrap items-center gap-3 !py-3">
          <select v-if="auth.isSuper" v-model="selected" class="inp !w-72">
            <option value="">Semua Bidang (Superadmin Mode)</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
          <div v-else class="inp !w-72 bg-slate-100">🔒 {{ current?.name || 'Akun belum dikaitkan dengan bidang' }}</div>
          <input v-if="tab === 'jadwal'" v-model="date" type="date" class="inp !w-48" />
          <a v-if="current" :href="'/display/' + current.slug" target="_blank" class="btn">Buka layar display ↗</a>
          <button v-if="tab === 'jadwal'" class="btn-g ml-auto" @click="sm.openNew()">+ Tambah Kegiatan Baru</button>
        </div>

        <ScheduleManager v-if="tab === 'jadwal'" ref="sm" :divisions="divisions" :scoped="scoped" :division-id="selected" :date="date" :refresh-key="refreshKey" @changed="loadDivisions" />
        <section v-else-if="tab === 'status'" class="card"><StatusCards :divisions="scoped" @changed="loadDivisions" /></section>
        <DivisionManager v-else-if="tab === 'bidang'" :divisions="divisions" @changed="loadDivisions" />
        <UserManager v-else-if="tab === 'akun'" :divisions="divisions" />
      </main>
    </div>
  </div>
</template>
