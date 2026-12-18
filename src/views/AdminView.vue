<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import { useSettings } from '@/stores/settings'
import { dayRange, todayInput } from '@/lib/time'
import { leaderPresent } from '@/lib/badge'
import ScheduleManager from '@/components/ScheduleManager.vue'
import StatusCards from '@/components/StatusCards.vue'
import DivisionManager from '@/components/DivisionManager.vue'
import UserManager from '@/components/UserManager.vue'
import SettingsManager from '@/components/SettingsManager.vue'
import ReportExport from '@/components/ReportExport.vue'
import MusicSettings from '@/components/MusicSettings.vue'
import Icon from '@/components/Icon.vue'

const auth = useAuth(), router = useRouter(), settings = useSettings()
const divisions = ref([]), selected = ref(''), tab = ref('jadwal'), err = ref(''), refreshKey = ref(0), sm = ref(null)
const todayRows = ref([]), now = ref(new Date())
let channel = null, tick = null
const current = computed(() => divisions.value.find((d) => d.id === selected.value) || null)
const scoped = computed(() => (current.value ? [current.value] : divisions.value))
const initials = computed(() => (auth.profile?.full_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())
const menu = computed(() => [
  { k: 'jadwal', t: 'Manajemen Jadwal', i: 'calendar' }, { k: 'status', t: 'Status Pimpinan', i: 'user' }, { k: 'laporan', t: 'Laporan & Ekspor Excel', i: 'download' }, ...(!auth.isSuper ? [{ k: 'musik', t: 'Musik Bidang', i: 'volume' }] : []),
  ...(auth.isSuper ? [{ k: 'bidang', t: 'Master Bidang/Divisi', i: 'grid' }, { k: 'akun', t: 'Manajemen User/Staf', i: 'users' }, { k: 'pengaturan', t: 'Pengaturan Sistem', i: 'cog' }] : []),
])
const heads = {
  jadwal: ['Manajemen Agenda & Status Pimpinan', 'Kelola aktivitas harian pimpinan lintas bidang BPKAD Provinsi Kalimantan Selatan'],
  status: ['Status Pimpinan', 'Ubah status kehadiran pimpinan yang tampil di layar ruangan'],
  musik: ['Musik Bidang', 'Atur musik latar layar display bidang Anda'],
  laporan: ['Laporan & Ekspor Excel', 'Rekap kegiatan pimpinan per periode dan bidang, siap dicetak atau dilaporkan'],
  bidang: ['Master Bidang/Divisi', 'Kelola bidang, pimpinan, slug display, warna badge, dan musik latar per bidang'],
  akun: ['Manajemen User/Staf', 'Kelola akun Superadmin dan Staff Bidang'],
  pengaturan: ['Pengaturan Sistem', 'Kelola logo, teks header/footer, dan musik latar layar display'],
}
const endOf = (r) => (r.end_time ? new Date(r.end_time) : new Date(new Date(r.start_time).getTime() + 3600e3))
const kpis = computed(() => {
  const live = todayRows.value.filter((r) => now.value >= new Date(r.start_time) && now.value <= endOf(r)).length
  const present = scoped.value.filter((d) => leaderPresent(d.status_description)).length
  return [
    { label: 'Agenda hari ini', value: todayRows.value.length, icon: 'list', cls: 'bg-blue-50 text-blue-600' },
    { label: 'Sedang berlangsung', value: live, icon: 'activity', cls: 'bg-amber-50 text-amber-600', pulse: live > 0 },
    { label: 'Pimpinan berhadir', value: `${present} / ${scoped.value.length}`, sub: 'bidang', icon: 'checkc', cls: 'bg-emerald-50 text-emerald-600' },
  ]
})

async function loadDivisions() {
  const { data, error } = await supabase.from('divisions').select('*').order('name')
  if (error) { err.value = error.message; return }
  divisions.value = data
  if (!auth.isSuper) selected.value = auth.profile?.division_id || ''
  else if (selected.value && !data.find((d) => d.id === selected.value)) selected.value = ''
}
async function loadStats() {
  const [a, b] = dayRange(todayInput())
  let q = supabase.from('schedules').select('id,division_id,start_time,end_time,group_id,is_global').lt('start_time', b).or(`end_time.gte.${a},and(end_time.is.null,start_time.gte.${a})`)
  if (selected.value) q = q.eq('division_id', selected.value)
  const { data, error } = await q
  if (error) { err.value = error.message; return }
  const seen = new Set() // kegiatan broadcast = 1 kegiatan, bukan satu per bidang
  todayRows.value = data.filter((r) => { const k = r.is_global && r.group_id ? r.group_id : r.id; if (seen.has(k)) return false; seen.add(k); return true })
}
function subscribe() {
  channel = supabase.channel('admin-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => refreshKey.value++)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'divisions' }, () => loadDivisions())
    .subscribe()
}
async function logout() { await auth.logout(); router.push('/login') }
watch(() => auth.profile, (p) => { if (p) loadDivisions() })
watch([selected, refreshKey], loadStats)
onMounted(() => { if (auth.profile) loadDivisions(); loadStats(); subscribe(); tick = setInterval(() => (now.value = new Date()), 30000) })
onUnmounted(() => { if (channel) supabase.removeChannel(channel); clearInterval(tick) })
</script>
<template>
  <div class="flex min-h-screen flex-col lg:flex-row">
    <aside class="shrink-0 bg-gradient-to-b from-navy-side to-[#0a1830] text-slate-200 lg:w-72">
      <div class="flex items-center gap-3 border-b border-white/10 px-4 py-4 lg:px-5 lg:py-5">
        <img :src="settings.logo" class="h-12 w-12 shrink-0 rounded-lg bg-white/95 object-contain p-1" alt="Logo" @error="settings.logoError()" />
        <div class="min-w-0 leading-tight"><div class="truncate text-lg font-extrabold tracking-wide text-white">BPKAD KALSEL</div><div class="line-clamp-2 text-[11px] uppercase text-slate-400">{{ settings.s.institution_line_1 }}</div></div>
      </div>
      <nav class="flex gap-1.5 overflow-x-auto p-3 lg:flex-col lg:p-4">
        <button v-for="m in menu" :key="m.k" class="relative flex items-center gap-3 whitespace-nowrap rounded-full px-4 py-2.5 text-left text-sm transition" :class="tab === m.k ? 'bg-white/15 font-semibold text-white ring-1 ring-white/20' : 'hover:bg-white/10'" @click="tab = m.k">
          <span v-if="tab === m.k" class="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-amber-400"></span>
          <Icon :name="m.i" :size="19" />{{ m.t }}</button>
      </nav>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
        <div class="min-w-0 text-xs font-semibold uppercase tracking-widest text-slate-400"><span class="block truncate">{{ settings.s.display_title }}</span></div>
        <div class="flex shrink-0 items-center gap-3">
          <a v-if="current" :href="'/display/' + current.slug" target="_blank" class="btn-g"><Icon name="tv" :size="18" /><span class="hidden sm:inline">Buka Layar Display</span><span class="sm:hidden">Display</span></a>
          <button v-else class="btn cursor-not-allowed opacity-60" disabled title="Pilih satu bidang terlebih dahulu"><Icon name="tv" :size="18" />Pilih bidang</button>
          <div class="hidden text-right leading-tight md:block"><div class="text-sm font-semibold">{{ auth.profile?.full_name }}</div><div class="text-xs text-slate-500">{{ auth.isSuper ? 'Superadmin' : 'Staff Bidang' }}</div></div>
          <div class="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-navy to-blue-600 text-sm font-bold text-white" :title="auth.profile?.full_name">{{ initials }}</div>
          <button class="btn" @click="logout">Keluar</button>
        </div>
      </header>

      <main class="min-w-0 flex-1 space-y-5 bg-slate-50 p-4 sm:p-6 lg:p-8">
        <div><h1 class="text-2xl font-extrabold sm:text-3xl">{{ heads[tab][0] }}</h1><p class="mt-1 text-slate-600">{{ heads[tab][1] }}</p></div>
        <p v-if="auth.profileError" class="rounded bg-red-50 p-3 text-sm text-red-700">Profil gagal dimuat: {{ auth.profileError }}</p>
        <p v-if="err" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ err }}</p>

        <template v-if="tab === 'jadwal' || tab === 'status'">
          <div class="grid gap-3 sm:grid-cols-3">
            <div v-for="k in kpis" :key="k.label" class="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div class="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" :class="k.cls"><Icon :name="k.icon" :size="22" /><span v-if="k.pulse" class="absolute -right-1 -top-1 h-3 w-3 animate-ping rounded-full bg-red-500"></span></div>
              <div><div class="text-2xl font-extrabold leading-none">{{ k.value }}<span v-if="k.sub" class="ml-1 text-sm font-medium text-slate-400">{{ k.sub }}</span></div><div class="mt-1 text-sm text-slate-500">{{ k.label }}</div></div>
            </div>
          </div>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div class="relative sm:w-80">
              <select v-if="auth.isSuper" v-model="selected" class="inp !h-12 appearance-none !pr-9">
                <option value="">Semua Bidang (Superadmin Mode)</option><option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option></select>
              <div v-else class="inp flex !h-12 items-center bg-slate-100">{{ current?.name || 'Akun belum dikaitkan dengan bidang' }}</div>
              <span v-if="auth.isSuper" class="pointer-events-none absolute right-3 top-3.5 text-slate-500"><Icon name="down" /></span>
            </div>
            <button v-if="tab === 'jadwal'" class="btn-g !h-12 sm:ml-auto" @click="sm.openNew()"><Icon name="plus" />Tambah Kegiatan Baru</button>
          </div>
        </template>

        <ScheduleManager v-if="tab === 'jadwal'" ref="sm" :divisions="divisions" :scoped="scoped" :division-id="selected" :refresh-key="refreshKey" @changed="loadDivisions" />
        <section v-else-if="tab === 'status'" class="card"><h2 class="mb-4 text-lg font-bold">Status Kehadiran Pimpinan Saat Ini</h2><StatusCards :divisions="scoped" @changed="loadDivisions" /></section>
        <MusicSettings v-else-if="tab === 'musik'" :division="current" @changed="loadDivisions" />
        <ReportExport v-else-if="tab === 'laporan'" :divisions="divisions" />
        <DivisionManager v-else-if="tab === 'bidang'" :divisions="divisions" @changed="loadDivisions" />
        <UserManager v-else-if="tab === 'akun'" :divisions="divisions" />
        <SettingsManager v-else-if="tab === 'pengaturan' && auth.isSuper" />
      </main>
    </div>
  </div>
</template>
