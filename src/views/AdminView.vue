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
  { k: 'jadwal', t: 'Jadwal' }, { k: 'status', t: 'Status' },
  ...(auth.isSuper ? [{ k: 'bidang', t: 'Bidang' }, { k: 'akun', t: 'Akun' }] : []),
])
const heads = { jadwal: 'Jadwal kegiatan', status: 'Status kehadiran pimpinan', bidang: 'Master bidang', akun: 'Akun staf' }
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
  <div class="min-h-screen">
    <header class="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div class="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
        <div class="flex min-w-0 items-center gap-3"><img src="/logo-placeholder.svg" class="h-8 w-8" alt="Logo" />
          <div class="min-w-0 leading-tight"><div class="truncate text-sm font-semibold">Jadwal Pimpinan</div><div class="truncate text-xs text-slate-500">BPKAD Prov. Kalsel</div></div></div>
        <div class="flex min-w-0 items-center gap-3">
          <div class="min-w-0 text-right leading-tight"><div class="max-w-[8rem] truncate text-sm font-medium sm:max-w-xs">{{ auth.profile?.full_name }}</div>
            <div class="text-xs text-slate-500">{{ auth.isSuper ? 'Superadmin' : 'Staff Bidang' }}</div></div>
          <button class="btn !py-1.5" @click="logout">Keluar</button>
        </div>
      </div>
      <nav class="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3">
        <button v-for="m in menu" :key="m.k" class="whitespace-nowrap border-b-2 px-3 py-2.5 text-sm" :class="tab === m.k ? 'border-navy font-medium text-navy' : 'border-transparent text-slate-500 hover:text-slate-800'" @click="tab = m.k">{{ m.t }}</button>
      </nav>
    </header>

    <main class="mx-auto max-w-5xl space-y-4 p-4">
      <h1 class="text-lg font-semibold">{{ heads[tab] }}</h1>
      <p v-if="auth.profileError" class="rounded bg-red-50 p-3 text-sm text-red-700">Profil gagal dimuat: {{ auth.profileError }}</p>
      <p v-if="err" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ err }}</p>

      <div v-if="tab === 'jadwal' || tab === 'status'" class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select v-if="auth.isSuper" v-model="selected" class="inp sm:!w-64">
          <option value="">Semua Bidang (Superadmin Mode)</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
        <div v-else class="inp flex items-center bg-slate-100 sm:!w-64">{{ current?.name || 'Akun belum dikaitkan dengan bidang' }}</div>
        <input v-if="tab === 'jadwal'" v-model="date" type="date" class="inp sm:!w-44" />
        <a v-if="current" :href="'/display/' + current.slug" target="_blank" class="btn">Layar display ↗</a>
        <button v-if="tab === 'jadwal'" class="btn-p sm:ml-auto" @click="sm.openNew()">+ Tambah kegiatan</button>
      </div>

      <ScheduleManager v-if="tab === 'jadwal'" ref="sm" :divisions="divisions" :scoped="scoped" :division-id="selected" :date="date" :refresh-key="refreshKey" @changed="loadDivisions" />
      <section v-else-if="tab === 'status'" class="card"><StatusCards :divisions="scoped" @changed="loadDivisions" /></section>
      <DivisionManager v-else-if="tab === 'bidang'" :divisions="divisions" @changed="loadDivisions" />
      <UserManager v-else-if="tab === 'akun'" :divisions="divisions" />
    </main>
  </div>
</template>
