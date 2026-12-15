<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { todayInput, fmtDateLong } from '@/lib/time'
import ScheduleManager from '@/components/ScheduleManager.vue'
import StatusCards from '@/components/StatusCards.vue'
import DivisionManager from '@/components/DivisionManager.vue'
import UserManager from '@/components/UserManager.vue'
import Icon from '@/components/Icon.vue'
import SettingsManager from '@/components/SettingsManager.vue'
import { useSettings } from '@/stores/settings'

const auth = useAuth(), router = useRouter(), settings = useSettings()
const divisions = ref([]), selected = ref(''), tab = ref('jadwal'), err = ref(''), date = ref(todayInput()), refreshKey = ref(0), sm = ref(null)
let channel = null
const current = computed(() => divisions.value.find((d) => d.id === selected.value) || null)
const scoped = computed(() => (current.value ? [current.value] : divisions.value))
const dateLabel = computed(() => fmtDateLong(new Date(date.value + 'T12:00:00+08:00')))
const initials = computed(() => (auth.profile?.full_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())
const menu = computed(() => [
  { k: 'jadwal', t: 'Manajemen Jadwal', i: 'calendar' }, { k: 'status', t: 'Status Pimpinan', i: 'user' },
  ...(auth.isSuper ? [{ k: 'bidang', t: 'Master Bidang/Divisi', i: 'grid' }, { k: 'akun', t: 'Manajemen User/Staf', i: 'users' }, { k: 'pengaturan', t: 'Pengaturan Sistem', i: 'cog' }] : []),
])
const heads = {
  jadwal: ['Manajemen Agenda & Status Pimpinan', 'Kelola aktivitas harian pimpinan lintas bidang BPKAD Provinsi Kalimantan Selatan'],
  status: ['Status Pimpinan', 'Ubah status kehadiran pimpinan yang tampil di layar ruangan'],
  bidang: ['Master Bidang/Divisi', 'Kelola bidang, nama pimpinan, dan slug URL layar display'],
  akun: ['Manajemen User/Staf', 'Kelola akun Superadmin dan Staff Bidang'],
  pengaturan: ['Pengaturan Sistem', 'Kelola logo serta teks header dan footer layar display, halaman login, dan admin'],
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
  <div class="flex min-h-screen flex-col">
    <header class="flex items-center justify-between gap-3 bg-navy px-4 py-3 text-white sm:px-6">
      <div class="flex min-w-0 items-center gap-3">
        <img :src="settings.logo" class="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11" alt="Logo" @error="settings.logoError()" />
        <div class="min-w-0 leading-tight"><div class="truncate text-base font-bold sm:text-lg">{{ settings.s.institution_line_2 }}</div><div class="truncate text-xs uppercase text-blue-100 sm:text-sm">{{ settings.s.display_title }}</div></div>
      </div>
      <div class="flex shrink-0 items-center gap-3">
        <div class="hidden text-right leading-tight sm:block"><div class="font-semibold">{{ auth.profile?.full_name }} ({{ auth.isSuper ? 'Superadmin' : 'Staff Bidang' }})</div>
          <div class="text-sm text-blue-100">{{ auth.isSuper ? 'Subbagian Umum & Kepegawaian' : current?.name }}</div></div>
        <div class="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-sm font-bold" :title="auth.profile?.full_name">{{ initials }}</div>
        <button class="rounded-lg border border-white/40 px-3 py-1.5 text-sm hover:bg-white/10" @click="logout">Keluar</button>
      </div>
    </header>
    <div class="flex flex-1 flex-col lg:flex-row">
      <aside class="shrink-0 bg-navy-side text-slate-200 lg:w-64">
        <nav class="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:p-4">
          <button v-for="m in menu" :key="m.k" class="flex items-center gap-3 whitespace-nowrap rounded-lg px-4 py-3 text-left hover:bg-white/10" :class="tab === m.k && '!bg-blue-600 font-medium text-white'" @click="tab = m.k"><Icon :name="m.i" :size="20" />{{ m.t }}</button>
        </nav>
      </aside>
      <main class="min-w-0 flex-1 space-y-5 bg-slate-50 p-4 sm:p-6 lg:p-8">
        <div class="border-b border-slate-200 pb-4"><h1 class="text-2xl font-bold sm:text-3xl">{{ heads[tab][0] }}</h1><p class="mt-1 text-slate-600">{{ heads[tab][1] }}</p></div>
        <p v-if="auth.profileError" class="rounded bg-red-50 p-3 text-sm text-red-700">Profil gagal dimuat: {{ auth.profileError }}</p>
        <p v-if="err" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ err }}</p>

        <div v-if="tab === 'jadwal' || tab === 'status'" class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div class="relative sm:w-80">
            <select v-if="auth.isSuper" v-model="selected" class="inp !h-12 appearance-none !pr-9">
              <option value="">Semua Bidang (Superadmin Mode)</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
            <div v-else class="inp flex !h-12 items-center bg-slate-100">{{ current?.name || 'Akun belum dikaitkan dengan bidang' }}</div>
            <span v-if="auth.isSuper" class="pointer-events-none absolute right-3 top-3.5 text-slate-500"><Icon name="down" /></span>
          </div>
          <label v-if="tab === 'jadwal'" class="relative flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-auto">
            <Icon name="calendar" class="text-slate-500" />{{ dateLabel }}
            <input v-model="date" type="date" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" @click="$event.target.showPicker?.()" />
          </label>
          <a v-if="current" :href="'/display/' + current.slug" target="_blank" class="btn !h-12">Layar display ↗</a>
          <button v-if="tab === 'jadwal'" class="btn-g !h-12 sm:ml-auto" @click="sm.openNew()"><Icon name="plus" />Tambah Kegiatan Baru</button>
        </div>

        <ScheduleManager v-if="tab === 'jadwal'" ref="sm" :divisions="divisions" :scoped="scoped" :division-id="selected" :date="date" :refresh-key="refreshKey" @changed="loadDivisions" />
        <section v-else-if="tab === 'status'" class="card"><h2 class="mb-4 text-lg font-semibold">Status Kehadiran Pimpinan Saat Ini</h2><StatusCards :divisions="scoped" @changed="loadDivisions" /></section>
        <DivisionManager v-else-if="tab === 'bidang'" :divisions="divisions" @changed="loadDivisions" />
        <UserManager v-else-if="tab === 'akun'" :divisions="divisions" />
        <SettingsManager v-else-if="tab === 'pengaturan' && auth.isSuper" />
      </main>
    </div>
  </div>
</template>
