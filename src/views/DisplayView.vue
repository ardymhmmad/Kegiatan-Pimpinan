<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { badge } from '@/lib/badge'
import { dayRange, todayInput, fmtTime, fmtClock, fmtDateLong } from '@/lib/time'
import Icon from '@/components/Icon.vue'
import { useSettings } from '@/stores/settings'

const settings = useSettings()
const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false), narrow = ref(innerWidth < 900)
const isFs = ref(false), fsErr = ref('')
let channel = null, tick = null, poll = null

async function fetchDivision() {
  const { data, error: e } = await supabase.from('divisions').select('*').eq('slug', slug).maybeSingle()
  if (e) throw e
  division.value = data
  if (!data) throw new Error(`Bidang "${slug}" tidak ditemukan`)
}
async function fetchSchedules() {
  const [a, b] = dayRange(todayInput())
  const { data, error: e } = await supabase.from('schedules').select('*').eq('division_id', division.value.id)
    .gte('start_time', a).lt('start_time', b).order('start_time')
  if (e) throw e
  schedules.value = data
}
async function refresh() {
  try { await fetchDivision(); await fetchSchedules(); error.value = '' }
  catch (e) { error.value = e.message; console.error(e) }
}
function subscribe() {
  const id = division.value.id
  channel = supabase.channel(`display-room-${slug}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'divisions', filter: `id=eq.${id}` }, (p) => {
      if (p.eventType === 'DELETE') refresh(); else division.value = { ...division.value, ...p.new }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules', filter: `division_id=eq.${id}` }, () => refresh())
    .subscribe((s) => { live.value = s === 'SUBSCRIBED' })
}
// Layar lebar: kiosk 16:9 (120rem × 67.5rem, diskalakan). Layar sempit (HP): tata letak mengalir.
function fit() {
  narrow.value = innerWidth < 900
  document.documentElement.style.fontSize = narrow.value ? '' : Math.min(innerWidth, (innerHeight * 16) / 9) / 120 + 'px'
}
async function toggleFs() {
  fsErr.value = ''
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (e) { fsErr.value = 'Layar penuh tidak tersedia: ' + e.message; console.error(e) }
}
const onFs = () => (isFs.value = !!document.fullscreenElement)
const onKey = (e) => { if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFs() }
onMounted(async () => {
  fit(); addEventListener('resize', fit); addEventListener('keydown', onKey); document.addEventListener('fullscreenchange', onFs)
  await refresh()
  if (division.value) subscribe()
  tick = setInterval(() => (now.value = new Date()), 1000)
  poll = setInterval(refresh, 60000) // cadangan bila WebSocket putus & pergantian hari
})
onUnmounted(() => {
  removeEventListener('resize', fit); removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs)
  document.documentElement.style.fontSize = ''
  clearInterval(tick); clearInterval(poll); if (channel) supabase.removeChannel(channel)
})

const state = (r) => { const t = now.value.getTime(); return t > new Date(r.end_time) ? 'done' : t >= new Date(r.start_time) ? 'now' : 'next' }
const upcoming = computed(() => schedules.value.filter((r) => state(r) !== 'done'))
const list = computed(() => (upcoming.value.length ? upcoming.value : schedules.value))
const shown = computed(() => (narrow.value ? list.value : list.value.slice(0, 5)))
const info = computed(() => {
  const n = upcoming.value[0]
  const a = n ? `${state(n) === 'now' ? 'Sedang berlangsung' : 'Agenda berikutnya'}: ${fmtTime(n.start_time)} ${n.event_name}` : 'Tidak ada agenda berikutnya hari ini'
  return `${a} • Hubungi Subbagian Umum & Kepegawaian BPKAD Kalsel untuk koordinasi lintas bidang`
})
const dur = computed(() => Math.max(25, settings.s.footer_running_text.length * 0.22))
</script>
<template>
  <!-- Layar sempit / HP -->
  <div v-if="narrow" class="min-h-screen bg-slate-100 pb-6">
    <div class="relative bg-navy px-4 py-2 text-center text-xs font-bold uppercase text-white">{{ settings.s.top_banner_text }}
      <button class="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/40 p-1" :aria-label="isFs ? 'Keluar layar penuh' : 'Layar penuh'" @click="toggleFs"><Icon :name="isFs ? 'min' : 'max'" :size="14" /></button></div>
    <div class="space-y-3 p-3">
      <div class="flex items-center justify-between gap-3 rounded-xl bg-white p-3 shadow-sm">
        <div class="flex items-center gap-2"><img :src="settings.logo" class="h-10 w-10 object-contain" alt="Logo" @error="settings.logoError()" /><div class="text-[11px] font-semibold leading-tight">{{ settings.s.institution_line_1 }}<br />{{ settings.s.institution_line_2 }}</div></div>
        <div class="text-right"><div class="font-mono text-2xl font-bold tabular-nums">{{ fmtClock(now) }}</div><div class="text-xs text-slate-500">{{ fmtDateLong(now) }}</div></div>
      </div>
      <p v-if="error" class="py-8 text-center text-red-600">{{ error }}</p>
      <template v-else-if="division">
        <div class="rounded-xl bg-white p-4 shadow-sm">
          <div class="text-xs uppercase text-slate-500">{{ division.leader_position }}</div>
          <div class="text-xl font-extrabold">{{ division.leader_name }}</div>
          <div class="mt-3 rounded-lg px-3 py-3 text-center text-2xl font-extrabold text-white" :class="badge(division.status_description)">✓ {{ division.status_description }}</div>
          <div v-if="division.status_note" class="mt-2 text-center text-sm text-slate-500">Catatan: {{ division.status_note }}</div>
        </div>
        <div class="rounded-xl bg-white p-4 shadow-sm">
          <div class="mb-1 text-sm font-extrabold uppercase">Agenda hari ini</div>
          <ul class="divide-y divide-slate-200">
            <li v-for="r in shown" :key="r.id" class="py-3" :class="state(r) === 'done' && 'opacity-40'">
              <div class="text-sm font-semibold tabular-nums" :class="state(r) === 'now' && 'text-emerald-600'">{{ fmtTime(r.start_time) }} - {{ fmtTime(r.end_time) }}<span v-if="state(r) === 'now'"> · berlangsung</span></div>
              <div class="text-base font-medium leading-snug">{{ r.event_name }}</div>
              <div v-if="r.location" class="text-sm text-slate-500">{{ r.location }}</div>
              <span class="mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-semibold text-white" :class="badge(r.attendance_status)">{{ r.attendance_status }}</span>
            </li>
            <li v-if="!shown.length" class="py-6 text-center text-slate-400">Tidak ada agenda hari ini</li>
          </ul>
        </div>
        <p class="px-1 text-xs text-slate-500">{{ settings.s.footer_running_text }}</p>
        <p v-if="fsErr" class="px-1 text-xs text-red-600">{{ fsErr }}</p>
      </template>
    </div>
  </div>

  <!-- Kiosk TV 16:9 -->
  <div v-else class="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
    <div class="flex flex-col overflow-hidden bg-slate-100 text-slate-900" style="width: 120rem; height: 67.5rem">
      <div class="relative bg-navy py-3 text-center text-2xl font-extrabold uppercase text-white" style="height: 3.5rem">
        {{ settings.s.top_banner_text }}
        <button class="absolute right-6 top-1/2 flex -translate-y-1/2 items-center gap-2 rounded border border-white/40 px-3 py-0.5 text-lg font-normal normal-case text-white/70 hover:bg-white/10 hover:text-white" title="Tombol F" @click="toggleFs">
          <Icon :name="isFs ? 'min' : 'max'" :size="20" />{{ isFs ? 'Keluar Layar Penuh' : 'Layar Penuh' }}</button>
      </div>
      <div class="flex min-h-0 flex-1 flex-col gap-6 px-6 py-6">
        <header class="grid shrink-0 grid-cols-3 items-center rounded-2xl bg-white px-10 shadow" style="height: 9.5rem">
          <div class="flex items-center gap-5"><img :src="settings.logo" class="h-28 w-24 object-contain" alt="Logo" @error="settings.logoError()" />
            <div class="text-2xl leading-snug"><div class="text-slate-700">{{ settings.s.institution_line_1 }}</div><div class="font-extrabold">{{ settings.s.institution_line_2 }}</div></div></div>
          <div class="text-center"><div class="text-5xl font-extrabold">{{ settings.s.display_title }}</div><div class="mt-1 text-3xl uppercase text-slate-500">{{ division?.name }}</div></div>
          <div class="text-right"><div class="text-6xl font-extrabold tabular-nums">{{ fmtClock(now) }}</div><div class="text-2xl text-slate-600">{{ fmtDateLong(now) }}</div></div>
        </header>
        <div v-if="error" class="m-auto text-5xl font-semibold text-red-600">{{ error }}</div>
        <template v-else-if="division">
          <section class="flex shrink-0 items-center justify-between gap-10 rounded-2xl bg-white px-10 shadow" style="height: 13rem">
            <div><div class="text-3xl uppercase text-slate-500">{{ division.leader_position }}</div><div class="mt-1 text-6xl font-extrabold leading-tight">{{ division.leader_name }}</div></div>
            <div class="w-[46%]">
              <div class="rounded-xl py-5 text-center text-7xl font-extrabold text-white shadow" :class="badge(division.status_description)">✓ {{ division.status_description }}</div>
              <div v-if="division.status_note" class="mt-2 text-center text-2xl text-slate-500">Catatan: {{ division.status_note }}</div>
            </div>
          </section>
          <section class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow">
            <div class="border-b border-slate-200 px-8 py-4 text-3xl font-extrabold uppercase">Agenda Hari Ini - {{ fmtDateLong(now) }}</div>
            <div v-if="!shown.length" class="m-auto text-4xl text-slate-400">Tidak ada agenda hari ini</div>
            <table v-else class="mx-6 mt-3 w-[calc(100%-3rem)] text-left">
              <thead class="bg-slate-50 text-2xl font-semibold"><tr><th class="w-80 px-4 py-2">Time</th><th class="px-4 py-2">Agenda</th><th class="w-[27rem] px-4 py-2">Lokasi</th><th class="w-[30rem] px-4 py-2">Status</th></tr></thead>
              <tbody>
                <tr v-for="r in shown" :key="r.id" class="border-b border-slate-200 text-3xl" :class="{ 'bg-yellow-50': state(r) === 'now', 'opacity-40': state(r) === 'done' }">
                  <td class="px-4 py-2.5 tabular-nums">{{ fmtTime(r.start_time) }} - {{ fmtTime(r.end_time) }}</td>
                  <td class="px-4 py-2.5 leading-tight">{{ r.event_name }}</td>
                  <td class="px-4 py-2.5 leading-tight">{{ r.location }}</td>
                  <td class="px-4 py-2.5"><span class="inline-block rounded-lg px-4 py-1 text-2xl font-semibold text-white" :class="badge(r.attendance_status)">{{ r.attendance_status }}</span></td>
                </tr>
              </tbody>
            </table>
            <div v-if="list.length > shown.length" class="mt-auto px-8 py-2 text-xl text-slate-500">+ {{ list.length - shown.length }} agenda lainnya</div>
          </section>
        </template>
      </div>
      <footer class="flex shrink-0 items-center justify-between gap-6 bg-navy px-8 text-xl text-white" style="height: 3.5rem">
        <div class="min-w-0 flex-1 overflow-hidden"><div class="marquee" :style="{ animationDuration: dur + 's' }"><span class="pr-32">{{ settings.s.footer_running_text }}</span><span class="pr-32">{{ settings.s.footer_running_text }}</span></div></div>
        <span class="flex shrink-0 items-center gap-2 text-base text-blue-100"><span v-if="fsErr" class="text-amber-300">{{ fsErr }}</span><span class="h-3 w-3 rounded-full" :class="live ? 'bg-emerald-400' : 'bg-red-500'"></span>{{ live ? 'Realtime' : 'Menyambung…' }}</span>
      </footer>
    </div>
  </div>
</template>
