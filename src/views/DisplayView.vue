<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { badge } from '@/lib/badge'
import { dayRange, todayInput, fmtTime, fmtClock, fmtDateLong } from '@/lib/time'

const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false), narrow = ref(innerWidth < 900)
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
const list = computed(() => (upcoming.value.length ? upcoming.value : schedules.value))
const shown = computed(() => (narrow.value ? list.value : list.value.slice(0, 5)))
const info = computed(() => {
  const n = upcoming.value[0]
  return n ? `${state(n) === 'now' ? 'Sedang berlangsung' : 'Berikutnya'}: ${fmtTime(n.start_time)} ${n.event_name}` : 'Tidak ada agenda berikutnya hari ini'
})
</script>
<template>
  <!-- Layar sempit / HP -->
  <div v-if="narrow" class="min-h-screen bg-white p-5 text-slate-900">
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-3"><img src="/logo-placeholder.svg" class="h-10 w-10" alt="Logo" />
        <div class="text-xs leading-tight text-slate-500">Pemprov Kalimantan Selatan<div class="font-semibold text-slate-800">BPKAD</div></div></div>
      <div class="text-right"><div class="font-mono text-2xl font-light tabular-nums">{{ fmtClock(now) }}</div><div class="text-xs text-slate-500">{{ fmtDateLong(now) }}</div></div>
    </div>
    <p v-if="error" class="mt-8 text-center text-red-600">{{ error }}</p>
    <template v-else-if="division">
      <div class="mt-8 text-xs uppercase tracking-widest text-slate-500">{{ division.leader_position }}</div>
      <div class="text-2xl font-semibold">{{ division.leader_name }}</div>
      <div class="mt-3 inline-block rounded-xl px-4 py-2.5 text-xl font-bold" :class="badge(division.status_description, 'kiosk')">{{ division.status_description }}</div>
      <div v-if="division.status_note" class="mt-2 text-sm text-slate-600">{{ division.status_note }}</div>
      <div class="mt-8 text-xs uppercase tracking-widest text-slate-500">Agenda hari ini</div>
      <ul class="mt-1 divide-y divide-slate-200">
        <li v-for="r in shown" :key="r.id" class="py-3" :class="state(r) === 'done' && 'opacity-40'">
          <div class="text-sm font-medium tabular-nums" :class="state(r) === 'now' && 'text-emerald-600'">{{ fmtTime(r.start_time) }}–{{ fmtTime(r.end_time) }}<span v-if="state(r) === 'now'"> · berlangsung</span></div>
          <div class="text-lg font-medium leading-snug">{{ r.event_name }}</div>
          <div v-if="r.location" class="text-sm text-slate-500">{{ r.location }}</div>
          <div class="mt-1 flex items-center gap-1.5 text-sm"><span class="h-2 w-2 rounded-full" :class="badge(r.attendance_status)"></span>{{ r.attendance_status }}</div>
        </li>
        <li v-if="!shown.length" class="py-6 text-center text-slate-400">Tidak ada agenda hari ini</li>
      </ul>
      <p class="mt-6 flex items-center gap-2 text-xs text-slate-400"><span class="h-2 w-2 rounded-full" :class="live ? 'bg-emerald-500' : 'bg-red-500'"></span>{{ live ? 'Realtime aktif' : 'Menyambung…' }}</p>
    </template>
  </div>

  <!-- Kiosk TV 16:9 -->
  <div v-else class="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
    <div class="flex flex-col overflow-hidden bg-white text-slate-900" style="width: 120rem; height: 67.5rem">
      <header class="flex items-center justify-between border-b border-slate-200 px-16 py-8">
        <div class="flex items-center gap-6"><img src="/logo-placeholder.svg" class="h-20 w-20" alt="Logo" />
          <div class="leading-tight"><div class="text-xl tracking-wide text-slate-500">PEMERINTAH PROVINSI KALIMANTAN SELATAN</div>
            <div class="text-3xl font-semibold">BPKAD{{ division ? ' — ' + division.name : '' }}</div></div></div>
        <div class="text-right leading-tight"><div class="font-mono text-7xl font-light tabular-nums">{{ fmtClock(now) }}</div><div class="text-2xl text-slate-500">{{ fmtDateLong(now) }}</div></div>
      </header>
      <div v-if="error" class="m-auto text-5xl text-red-600">{{ error }}</div>
      <main v-else-if="division" class="flex min-h-0 flex-1 flex-col gap-10 px-16 py-10">
        <section class="flex items-center justify-between gap-10">
          <div><div class="text-2xl uppercase tracking-widest text-slate-500">{{ division.leader_position }}</div><div class="mt-1 text-6xl font-semibold leading-tight">{{ division.leader_name }}</div></div>
          <div class="text-right"><div class="inline-block rounded-2xl px-10 py-6 text-6xl font-bold" :class="badge(division.status_description, 'kiosk')">{{ division.status_description }}</div>
            <div v-if="division.status_note" class="mt-3 text-3xl text-slate-600">{{ division.status_note }}</div></div>
        </section>
        <section class="flex min-h-0 flex-1 flex-col">
          <div class="mb-2 text-2xl uppercase tracking-widest text-slate-500">Agenda hari ini</div>
          <div v-if="!shown.length" class="m-auto text-4xl text-slate-400">Tidak ada agenda hari ini</div>
          <div v-for="r in shown" :key="r.id" class="grid grid-cols-[18rem_1fr_30rem] items-center gap-8 border-t border-slate-200 py-4" :class="{ 'bg-emerald-50': state(r) === 'now', 'opacity-40': state(r) === 'done' }">
            <div class="text-4xl font-medium tabular-nums">{{ fmtTime(r.start_time) }}–{{ fmtTime(r.end_time) }}</div>
            <div><div class="text-4xl leading-tight">{{ r.event_name }}</div><div v-if="r.location" class="text-2xl text-slate-500">{{ r.location }}</div></div>
            <div><span class="inline-block rounded-xl px-5 py-2 text-3xl font-semibold" :class="badge(r.attendance_status, 'kiosk')">{{ r.attendance_status }}</span></div>
          </div>
          <div v-if="list.length > shown.length" class="mt-auto pt-2 text-2xl text-slate-500">+ {{ list.length - shown.length }} agenda lainnya</div>
        </section>
      </main>
      <footer class="flex items-center justify-between gap-6 border-t border-slate-200 px-16 py-4 text-2xl text-slate-500">
        <span class="truncate">{{ info }}</span>
        <span class="flex shrink-0 items-center gap-3"><span class="h-3 w-3 rounded-full" :class="live ? 'bg-emerald-500' : 'bg-red-500'"></span>{{ live ? 'Realtime aktif' : 'Menyambung…' }}</span>
      </footer>
    </div>
  </div>
</template>
