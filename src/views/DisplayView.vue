<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { dayRange, todayInput, fmtTime, fmtClock, fmtDateLong } from '@/lib/time'

const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false)
let channel = null, tick = null, poll = null
const MAX_ROWS = 7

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
// Skala 16:9 — seluruh layout dirancang 1920×1080 (120rem × 67.5rem)
function fit() { document.documentElement.style.fontSize = Math.min(innerWidth, (innerHeight * 16) / 9) / 120 + 'px' }
onMounted(async () => {
  fit(); addEventListener('resize', fit)
  await refresh()
  if (division.value) subscribe()
  tick = setInterval(() => (now.value = new Date()), 1000)
  poll = setInterval(refresh, 60000) // cadangan bila WebSocket putus & pergantian hari
})
onUnmounted(() => {
  removeEventListener('resize', fit); document.documentElement.style.fontSize = ''
  clearInterval(tick); clearInterval(poll); if (channel) supabase.removeChannel(channel)
})

const state = (r) => { const t = now.value.getTime(); return t > new Date(r.end_time) ? 'done' : t >= new Date(r.start_time) ? 'now' : 'next' }
const upcoming = computed(() => schedules.value.filter((r) => state(r) !== 'done'))
const shown = computed(() => (upcoming.value.length ? upcoming.value : schedules.value).slice(0, MAX_ROWS))
const badgeClass = computed(() => /tidak|luar|cuti|sakit|dinas|rapat/i.test(division.value?.status_description || '') ? 'bg-amber-500 text-slate-900' : 'bg-emerald-500 text-white')
</script>
<template>
  <div class="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
    <div class="relative flex flex-col bg-blue-950 text-white" style="width: 120rem; height: 67.5rem">
      <header class="flex items-center justify-between bg-blue-900 px-12 py-5">
        <div class="flex items-center gap-6">
          <img src="/logo-placeholder.svg" class="h-20 w-20" alt="Logo" />
          <div class="leading-tight"><div class="text-2xl tracking-wide">PEMERINTAH PROVINSI KALIMANTAN SELATAN</div>
            <div class="text-3xl font-bold">BADAN PENGELOLA KEUANGAN DAN ASET DAERAH</div></div>
        </div>
        <div class="text-right leading-tight"><div class="font-mono text-6xl font-bold tabular-nums">{{ fmtClock(now) }} <span class="text-2xl font-normal">WITA</span></div>
          <div class="text-2xl text-blue-200">{{ fmtDateLong(now) }}</div></div>
      </header>

      <div v-if="error" class="m-auto text-4xl text-amber-300">{{ error }}</div>
      <template v-else-if="division">
        <div class="bg-yellow-400 px-12 py-3 text-4xl font-extrabold uppercase text-blue-950">{{ division.name }}</div>
        <main class="grid flex-1 grid-cols-12 gap-8 p-10">
          <section class="col-span-5 flex flex-col justify-center rounded-3xl bg-blue-900/60 p-10 text-center">
            <div class="text-4xl font-bold leading-tight">{{ division.leader_name }}</div>
            <div class="mt-2 text-2xl text-blue-200">{{ division.leader_position }}</div>
            <div class="mt-10 text-xl uppercase tracking-widest text-blue-300">Status Kehadiran</div>
            <div class="mt-3 rounded-3xl px-8 py-10 text-5xl font-extrabold leading-tight shadow-xl" :class="badgeClass">{{ division.status_description }}</div>
            <div v-if="division.status_note" class="mt-5 text-2xl text-blue-100">{{ division.status_note }}</div>
          </section>
          <section class="col-span-7 flex flex-col rounded-3xl bg-white p-8 text-slate-900">
            <div class="mb-4 text-3xl font-bold text-blue-900">Agenda Hari Ini</div>
            <div v-if="!shown.length" class="m-auto text-3xl text-slate-400">Tidak ada agenda hari ini</div>
            <table v-else class="w-full text-left">
              <thead class="border-b-2 border-slate-300 text-xl uppercase text-slate-500"><tr><th class="w-52 pb-2">Waktu</th><th class="pb-2">Kegiatan</th><th class="w-72 pb-2">Kehadiran</th></tr></thead>
              <tbody>
                <tr v-for="r in shown" :key="r.id" class="border-b border-slate-200 align-top" :class="{ 'bg-yellow-100': state(r) === 'now', 'opacity-40': state(r) === 'done' }">
                  <td class="py-3 pr-2 font-mono text-2xl font-bold">{{ fmtTime(r.start_time) }}–{{ fmtTime(r.end_time) }}</td>
                  <td class="py-3 pr-4"><div class="text-2xl font-semibold leading-tight">{{ r.event_name }}</div><div v-if="r.location" class="text-xl text-slate-500">📍 {{ r.location }}</div></td>
                  <td class="py-3 text-xl font-semibold text-blue-900">{{ r.attendance_status }}</td>
                </tr>
              </tbody>
            </table>
            <div v-if="schedules.length > shown.length" class="mt-auto pt-2 text-xl text-slate-500">+ {{ schedules.length - shown.length }} agenda lainnya</div>
          </section>
        </main>
      </template>
      <div class="absolute bottom-3 right-4 flex items-center gap-2 text-sm text-blue-300"><span class="h-3 w-3 rounded-full" :class="live ? 'bg-emerald-400' : 'bg-red-500'"></span>{{ live ? 'Realtime aktif' : 'Menyambung…' }}</div>
    </div>
  </div>
</template>
