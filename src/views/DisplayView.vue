<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { badge } from '@/lib/badge'
import { dayRange, todayInput, fmtTime, fmtClock, fmtDateLong } from '@/lib/time'

const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false)
let channel = null, tick = null, poll = null
const MAX_ROWS = 6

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
// Skala 16:9 — layout dirancang 1920×1080 (120rem × 67.5rem)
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
// Footer: dihitung dari data realtime (agenda berikutnya), tanpa tabel tambahan
const info = computed(() => {
  const n = upcoming.value[0]
  const a = n ? `${state(n) === 'now' ? 'Sedang berlangsung' : 'Agenda berikutnya'}: ${fmtTime(n.start_time)} ${n.event_name}${n.location ? ' (' + n.location + ')' : ''}` : 'Tidak ada agenda berikutnya hari ini'
  return `${a}  ·  Hubungi Subbagian Umum & Kepegawaian BPKAD Kalsel untuk koordinasi lintas bidang`
})
</script>
<template>
  <div class="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
    <div class="relative flex flex-col overflow-hidden bg-slate-100 text-slate-900" style="width: 120rem; height: 67.5rem">
      <div class="bg-navy py-2 text-center text-2xl font-bold uppercase tracking-wider text-white">Sistem Jadwal Kegiatan Pimpinan — BPKAD Provinsi Kalimantan Selatan</div>
      <header class="flex items-center justify-between bg-white px-12 py-4 shadow">
        <div class="flex items-center gap-5">
          <img src="/logo-placeholder.svg" class="h-24 w-24" alt="Logo" />
          <div class="leading-tight"><div class="text-2xl text-slate-600">PEMERINTAH PROVINSI KALIMANTAN SELATAN</div>
            <div class="text-3xl font-extrabold">BADAN PENGELOLA KEUANGAN<br />DAN ASET DAERAH (BPKAD)</div></div>
        </div>
        <div class="flex items-center gap-8">
          <div class="text-right leading-tight"><div class="text-4xl font-extrabold uppercase">Jadwal Kegiatan Pimpinan</div>
            <div class="text-3xl uppercase text-slate-500">{{ division?.name }}</div></div>
          <div class="border-l-2 border-slate-300 pl-8 text-right leading-tight"><div class="font-mono text-7xl font-extrabold tabular-nums">{{ fmtClock(now) }}</div>
            <div class="text-2xl text-slate-600">{{ fmtDateLong(now) }}</div></div>
        </div>
      </header>

      <div v-if="error" class="m-auto text-5xl font-semibold text-red-600">{{ error }}</div>
      <main v-else-if="division" class="flex min-h-0 flex-1 flex-col gap-6 px-12 py-6">
        <section class="flex items-center justify-between rounded-2xl border-l-[1rem] border-navy bg-white px-10 py-6 shadow">
          <div><div class="text-5xl font-extrabold uppercase leading-tight">{{ division.leader_position }}</div>
            <div class="mt-1 text-4xl">{{ division.leader_name }}</div></div>
          <div class="text-right">
            <div class="inline-flex items-center gap-4 rounded-2xl px-10 py-5 text-6xl font-extrabold shadow-lg" :class="badge(division.status_description, 'kiosk')">
              <svg class="h-14 w-14 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-7" /></svg>{{ division.status_description }}</div>
            <div v-if="division.status_note" class="mt-3 text-3xl text-slate-600">Catatan: {{ division.status_note }}</div>
          </div>
        </section>
        <section class="flex min-h-0 flex-1 flex-col rounded-2xl bg-white px-10 py-6 shadow">
          <div class="mb-3 text-3xl font-extrabold uppercase">Agenda Hari Ini - {{ fmtDateLong(now) }}</div>
          <div v-if="!shown.length" class="m-auto text-4xl text-slate-400">Tidak ada agenda hari ini</div>
          <table v-else class="w-full text-left">
            <thead class="bg-slate-50 text-2xl font-semibold text-slate-600"><tr><th class="w-72 px-4 py-2">Waktu</th><th class="px-4 py-2">Agenda</th><th class="w-96 px-4 py-2">Lokasi</th><th class="w-[30rem] px-4 py-2">Status</th></tr></thead>
            <tbody>
              <tr v-for="r in shown" :key="r.id" class="border-b border-slate-200" :class="{ 'bg-yellow-50': state(r) === 'now', 'opacity-40': state(r) === 'done' }">
                <td class="px-4 py-3 text-3xl font-semibold tabular-nums">{{ fmtTime(r.start_time) }} - {{ fmtTime(r.end_time) }}</td>
                <td class="px-4 py-3 text-3xl leading-tight">{{ r.event_name }}</td>
                <td class="px-4 py-3 text-3xl leading-tight">{{ r.location }}</td>
                <td class="px-4 py-3"><span class="inline-block rounded-lg px-4 py-1.5 text-2xl font-bold" :class="badge(r.attendance_status, 'kiosk')">{{ r.attendance_status }}</span></td>
              </tr>
            </tbody>
          </table>
          <div v-if="schedules.length > shown.length" class="mt-auto pt-2 text-2xl text-slate-500">+ {{ schedules.length - shown.length }} agenda lainnya</div>
        </section>
      </main>
      <footer class="flex items-center overflow-hidden bg-navy py-3 text-2xl text-white">
        <span class="shrink-0 bg-navy px-8 font-extrabold text-sky-300">INFORMASI:</span>
        <div class="min-w-0 flex-1 overflow-hidden"><div class="marquee"><span class="pr-24">{{ info }}</span><span class="pr-24">{{ info }}</span></div></div>
        <span class="mx-6 h-3 w-3 shrink-0 rounded-full" :class="live ? 'bg-emerald-400' : 'bg-red-500'" :title="live ? 'Realtime aktif' : 'Menyambung…'"></span>
      </footer>
    </div>
  </div>
</template>
