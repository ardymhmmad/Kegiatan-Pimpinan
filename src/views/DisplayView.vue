<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import { startOfTodayIso, fmtTimeCol, fmtDayRange, dayBadge, fmtClock, fmtDateLong } from '@/lib/time'
import Icon from '@/components/Icon.vue'
import { useSettings } from '@/stores/settings'

const MAX_AGENDA = 7
const settings = useSettings()
const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false), narrow = ref(innerWidth < 900)
const isFs = ref(false), fsErr = ref(''), fsInfo = ref('')
let channel = null, tick = null, poll = null

async function fetchDivision() {
  const { data, error: e } = await supabase.from('divisions').select('*').eq('slug', slug).maybeSingle()
  if (e) throw e
  division.value = data
  if (!data) throw new Error(`Bidang "${slug}" tidak ditemukan`)
}
async function fetchSchedules() {
  const a = startOfTodayIso() // kegiatan lintas hari tetap tampil sampai end_time lewat
  const { data, error: e } = await supabase.from('schedules').select('*').eq('division_id', division.value.id)
    .or(`end_time.gte.${a},and(end_time.is.null,start_time.gte.${a})`).order('start_time', { ascending: true }).limit(MAX_AGENDA)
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
const fsActive = () => document.fullscreenElement || document.webkitFullscreenElement
async function toggleFs() {
  fsErr.value = ''; fsInfo.value = ''
  const el = document.documentElement
  const req = el.requestFullscreen || el.webkitRequestFullscreen
  const exit = document.exitFullscreen || document.webkitExitFullscreen
  if (!req) { // iPhone/iOS Safari tidak mendukung Fullscreen API untuk halaman web
    fsInfo.value = 'Browser ini (iPhone/Safari) tidak mendukung layar penuh. Untuk tampilan penuh: ketuk tombol Bagikan → "Tambah ke Layar Utama", lalu buka halaman dari ikon di layar utama.'
    setTimeout(() => (fsInfo.value = ''), 20000)
    return
  }
  try { if (fsActive()) await exit.call(document); else await req.call(el) }
  catch (e) { fsErr.value = 'Layar penuh gagal diaktifkan: ' + e.message; console.error(e) }
}
const onFs = () => (isFs.value = !!fsActive())
const onKey = (e) => { if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFs() }
onMounted(async () => {
  fit(); addEventListener('resize', fit); addEventListener('keydown', onKey); document.addEventListener('fullscreenchange', onFs); document.addEventListener('webkitfullscreenchange', onFs)
  await refresh()
  if (division.value) subscribe()
  syncMusic()
  tick = setInterval(() => (now.value = new Date()), 1000)
  poll = setInterval(refresh, 60000) // cadangan bila WebSocket putus & pergantian hari
})
onUnmounted(() => {
  removeEventListener('resize', fit); removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('webkitfullscreenchange', onFs)
  document.documentElement.style.fontSize = ''; disarm(); if (audioEl.value) audioEl.value.pause()
  clearInterval(tick); clearInterval(poll); if (channel) supabase.removeChannel(channel)
})

// Bila end_time kosong, agenda dianggap berlangsung 1 jam sejak waktu mulai
const endOf = (r) => (r.end_time ? new Date(r.end_time) : new Date(new Date(r.start_time).getTime() + 3600e3))
const state = (r) => { const t = now.value.getTime(); return t > endOf(r) ? 'done' : t >= new Date(r.start_time) ? 'now' : 'next' }

// ---- Musik latar (diatur Superadmin; berubah realtime lewat store pengaturan) ----
const audioEl = ref(null), needsClick = ref(false), muted = ref(false), musicErr = ref('')
const music = computed(() => settings.music)
const musicOn = computed(() => music.value.enabled && !!music.value.url)
let armed = false
function disarm() { document.removeEventListener('click', onGesture); document.removeEventListener('keydown', onGesture); armed = false }
function arm() { if (armed) return; armed = true; document.addEventListener('click', onGesture); document.addEventListener('keydown', onGesture) }
function onGesture() { disarm(); playMusic() } // interaksi pertama (klik/tombol/sentuh) membuka blokir autoplay
async function playMusic() {
  const a = audioEl.value
  if (!a || !musicOn.value) return
  a.volume = music.value.volume / 100; a.muted = muted.value
  try { await a.play(); needsClick.value = false; musicErr.value = ''; disarm() }
  catch (e) {
    if (e.name === 'NotAllowedError') { needsClick.value = true; arm() }
    else if (e.name === 'AbortError') console.warn('Pemutaran musik terhenti (sumber diganti):', e.message)
    else { musicErr.value = 'Musik tidak dapat diputar: ' + e.message; console.error(e) }
  }
}
function syncMusic() {
  const a = audioEl.value
  if (!a) return
  if (!musicOn.value) { a.pause(); needsClick.value = false; disarm(); return }
  a.volume = music.value.volume / 100; a.muted = muted.value
  if (a.paused) playMusic()
}
const toggleMute = () => { muted.value = !muted.value }
watch(() => music.value.url, async () => { await nextTick(); const a = audioEl.value; if (!a) return; if (musicOn.value) { a.load(); playMusic() } else syncMusic() })
watch([() => music.value.enabled, () => music.value.volume, muted], syncMusic)

// ---- Tampilan ----
const th = computed(() => theme(division.value?.status_description))
const dur = computed(() => Math.max(25, settings.s.footer_running_text.length * 0.22))
// Baris 1 kop selalu satu baris: font mengecil otomatis bila teksnya panjang
const line1Size = computed(() => Math.min(1.25, Math.max(0.7, (1.25 * 40) / settings.s.institution_line_1.length)) + 'rem')
// Nama & status panjang mengecil otomatis agar tidak terpotong / keluar kartu
const fit_ = (text, base, chars, min) => Math.max(min, Math.min(base, (base * chars) / Math.max(1, (text || '').length))) + 'rem'
const nameSize = computed(() => fit_(division.value?.leader_name, 3.75, 24, 2.1))
const statusSize = computed(() => fit_(division.value?.status_description, 4.25, 17, 2.1))
</script>
<template>
  <!-- Layar sempit / HP -->
  <div v-if="narrow" class="min-h-screen bg-slate-100 pb-6">
    <button v-if="musicOn && needsClick" class="fixed bottom-4 right-4 z-20 flex items-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xl" @click.stop="onGesture"><Icon name="volume" :size="18" />Klik untuk Aktifkan Suara Latar</button>
    <div class="relative border-b-[3px] border-amber-400 bg-gradient-to-r from-[#0B2545] to-[#134074] px-4 py-2.5 text-center text-xs font-bold uppercase text-white">{{ settings.s.top_banner_text }}
      <button v-if="musicOn" class="absolute right-10 top-1/2 -translate-y-1/2 rounded border border-white/40 p-1" aria-label="Bisukan / aktifkan suara" @click="toggleMute"><Icon :name="muted ? 'volumex' : 'volume'" :size="14" /></button>
      <button class="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/40 p-1" :aria-label="isFs ? 'Keluar layar penuh' : 'Layar penuh'" @click="toggleFs"><Icon :name="isFs ? 'min' : 'max'" :size="14" /></button></div>
    <div class="space-y-3 p-3">
      <p v-if="fsInfo" class="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">{{ fsInfo }}</p>
      <div class="flex items-center justify-between gap-3 rounded-xl bg-white p-3 shadow-sm">
        <div class="flex items-center gap-2"><img :src="settings.logo" class="h-10 w-10 object-contain" alt="Logo" @error="settings.logoError()" /><div class="text-[11px] font-semibold leading-tight">{{ settings.s.institution_line_1 }}<br />{{ settings.s.institution_line_2 }}</div></div>
        <div class="rounded-lg bg-gradient-to-br from-[#0B2545] to-[#134074] px-3 py-1.5 text-right text-white"><div class="font-mono text-xl font-bold tabular-nums">{{ fmtClock(now) }}</div><div class="text-[10px] text-blue-100">{{ fmtDateLong(now) }}</div></div>
      </div>
      <p v-if="error" class="py-8 text-center text-red-600">{{ error }}</p>
      <template v-else-if="division">
        <div class="overflow-hidden rounded-xl border-l-8 bg-white shadow-sm" :class="th.border">
          <div class="p-4">
            <span class="inline-block rounded-full bg-navy px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">{{ division.leader_position }}</span>
            <div class="mt-1 text-xl font-extrabold leading-tight">{{ division.leader_name }}</div></div>
          <div class="flex items-center gap-3 bg-gradient-to-br px-4 py-3 text-white" :class="th.grad">
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 ring-2 ring-white/30"><Icon :name="th.icon" :size="26" /></div>
            <div class="min-w-0"><div class="text-xl font-extrabold leading-tight">{{ division.status_description }}</div>
              <div v-if="division.status_note" class="mt-1 inline-block rounded bg-white/20 px-2 py-0.5 text-xs">Catatan: {{ division.status_note }}</div></div>
          </div>
        </div>
        <div class="rounded-xl bg-white p-4 shadow-sm">
          <div class="mb-1 flex items-center gap-2 text-sm font-extrabold uppercase text-navy"><span class="h-4 w-1 rounded-full bg-amber-400"></span>Daftar Agenda Kegiatan</div>
          <ul class="divide-y divide-slate-200">
            <li v-for="r in schedules" :key="r.id" class="py-3" :class="state(r) === 'done' && 'opacity-40'">
              <div v-if="state(r) === 'now'" class="mb-1 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white"><span class="h-1.5 w-1.5 animate-pulse rounded-full bg-white"></span>Sedang berlangsung</div>
              <div class="flex items-center gap-2 text-xs text-slate-500">{{ fmtDayRange(r.start_time, r.end_time) }}<span v-if="dayBadge(r.start_time, r.end_time)" class="rounded-full bg-emerald-100 px-2 text-[10px] font-bold text-emerald-700">{{ dayBadge(r.start_time, r.end_time) }}</span></div>
              <div class="text-sm font-semibold tabular-nums">{{ fmtTimeCol(r.start_time, r.end_time) }}</div>
              <div class="text-base font-medium leading-snug">{{ r.event_name }}</div>
              <div v-if="r.location" class="text-sm text-slate-500">{{ r.location }}</div>
              <span class="mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-semibold" :class="theme(r.attendance_status).pill">{{ r.attendance_status }}</span>
            </li>
            <li v-if="!schedules.length" class="py-6 text-center text-slate-400">Belum ada agenda</li>
          </ul>
        </div>
        <p class="px-1 text-xs text-slate-500">{{ settings.s.footer_running_text }}</p>
        <p v-if="fsErr" class="px-1 text-xs text-red-600">{{ fsErr }}</p>
      </template>
    </div>
  </div>

  <!-- Kiosk TV 16:9 -->
  <div v-else class="flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
    <div class="relative flex flex-col overflow-hidden bg-slate-100 text-slate-900" style="width: 120rem; height: 67.5rem">
      <div class="relative border-b-[3px] border-amber-400 bg-gradient-to-r from-[#0B2545] to-[#134074] py-2.5 text-center text-2xl font-extrabold uppercase tracking-wide text-white" style="height: 3.5rem">
        {{ settings.s.top_banner_text }}
        <div class="absolute right-6 top-1/2 flex -translate-y-1/2 items-center gap-3 normal-case">
          <button v-if="musicOn" class="flex items-center rounded border border-white/40 px-3 py-0.5 font-normal text-white/70 hover:bg-white/10 hover:text-white" :title="muted ? 'Aktifkan suara' : 'Bisukan suara'" :aria-label="muted ? 'Aktifkan suara' : 'Bisukan suara'" @click="toggleMute"><Icon :name="muted ? 'volumex' : 'volume'" :size="22" /></button>
          <button class="flex items-center gap-2 rounded border border-white/40 px-3 py-0.5 text-lg font-normal text-white/70 hover:bg-white/10 hover:text-white" title="Tombol F" @click="toggleFs"><Icon :name="isFs ? 'min' : 'max'" :size="20" />{{ isFs ? 'Keluar Layar Penuh' : 'Layar Penuh' }}</button></div>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-5 px-6 py-5">
        <header class="grid shrink-0 grid-cols-[40rem_1fr_24rem] items-stretch divide-x divide-slate-200 rounded-2xl bg-white shadow-lg" style="height: 8rem">
          <div class="flex items-center gap-5 px-8"><img :src="settings.logo" class="h-24 w-[5.5rem] shrink-0 object-contain" alt="Logo" @error="settings.logoError()" />
            <div class="min-w-0 leading-tight">
              <div class="whitespace-nowrap font-medium text-slate-700" :style="{ fontSize: line1Size }">{{ settings.s.institution_line_1 }}</div>
              <div class="mt-1 text-2xl font-extrabold leading-tight">{{ settings.s.institution_line_2 }}</div></div></div>
          <div class="flex flex-col items-center justify-center px-6 text-center">
            <div class="text-4xl font-extrabold leading-tight text-navy">{{ settings.s.display_title }}</div>
            <span class="mt-1.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#134074] px-7 py-0.5 text-2xl font-semibold uppercase tracking-wider text-white shadow">{{ division?.name }}</span></div>
          <div class="flex flex-col items-end justify-center px-6">
            <div class="rounded-xl bg-gradient-to-br from-[#0B2545] to-[#134074] px-5 py-1 font-mono text-5xl font-extrabold tabular-nums text-white shadow-inner ring-1 ring-amber-400/40">{{ fmtClock(now) }}</div>
            <div class="mt-1 whitespace-nowrap text-xl font-medium text-slate-600">{{ fmtDateLong(now) }}</div></div>
        </header>

        <div v-if="error" class="m-auto text-5xl font-semibold text-red-600">{{ error }}</div>
        <template v-else-if="division">
          <section class="flex shrink-0 items-stretch overflow-hidden rounded-2xl border-l-8 bg-white shadow-lg" :class="th.border" style="height: 10.5rem">
            <div class="flex min-w-0 flex-1 flex-col justify-center px-10">
              <span class="mb-2 inline-flex w-fit rounded-full bg-gradient-to-r from-[#0B2545] to-[#134074] px-5 py-0.5 text-xl font-semibold uppercase tracking-widest text-white">{{ division.leader_position }}</span>
              <div class="font-extrabold leading-tight text-slate-900" :style="{ fontSize: nameSize }">{{ division.leader_name }}</div>
            </div>
            <div class="flex w-[50%] shrink-0 items-center gap-5 bg-gradient-to-br px-8 text-white" :class="th.grad">
              <div class="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white/20 ring-4 ring-white/30"><Icon :name="th.icon" :size="52" /></div>
              <div class="min-w-0 flex-1">
                <div class="font-extrabold leading-tight" :style="{ fontSize: statusSize }">{{ division.status_description }}</div>
                <div v-if="division.status_note" class="mt-2 inline-block max-w-full rounded-lg bg-white/20 px-4 py-1 text-xl font-medium leading-snug">Catatan: {{ division.status_note }}</div>
              </div>
            </div>
          </section>

          <section class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-lg">
            <div class="flex items-center justify-between border-b border-slate-200 px-8 py-2.5">
              <div class="flex items-center gap-3 text-3xl font-extrabold uppercase text-navy"><span class="h-8 w-1.5 rounded-full bg-amber-400"></span>Daftar Agenda Kegiatan</div>
              <div class="text-xl text-slate-500">{{ schedules.length }} agenda</div>
            </div>
            <div v-if="!schedules.length" class="m-auto text-4xl text-slate-400">Belum ada agenda</div>
            <table v-else class="mx-6 mt-3 w-[calc(100%-3rem)] table-fixed text-left">
              <colgroup><col style="width: 18rem" /><col style="width: 19rem" /><col /><col style="width: 19rem" /><col style="width: 23rem" /></colgroup>
              <thead class="bg-slate-100 text-lg font-bold uppercase tracking-wider text-slate-600"><tr><th class="rounded-l-lg px-3 py-1.5">Hari / Tanggal</th><th class="px-3 py-1.5">Waktu</th><th class="px-3 py-1.5">Agenda</th><th class="px-3 py-1.5">Lokasi</th><th class="rounded-r-lg px-3 py-1.5">Status</th></tr></thead>
              <tbody>
                <tr v-for="r in schedules" :key="r.id" class="border-b border-slate-200 align-middle text-2xl" :class="{ 'bg-amber-50 shadow-[inset_8px_0_0_0_#f59e0b]': state(r) === 'now', 'opacity-40': state(r) === 'done' }">
                  <td class="px-3 py-2 leading-tight"><div class="break-words">{{ fmtDayRange(r.start_time, r.end_time) }}</div><span v-if="dayBadge(r.start_time, r.end_time)" class="inline-block rounded-full bg-emerald-100 px-3 text-sm font-bold leading-5 text-emerald-700">{{ dayBadge(r.start_time, r.end_time) }}</span></td>
                  <td class="px-3 py-2 font-semibold leading-tight">{{ fmtTimeCol(r.start_time, r.end_time) }}</td>
                  <td class="break-words px-3 py-2 leading-tight">
                    <div v-if="state(r) === 'now'" class="mb-1 inline-flex items-center gap-2 rounded-full bg-red-600 px-3 py-0.5 text-base font-bold uppercase tracking-wide text-white"><span class="relative flex h-2.5 w-2.5"><span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75"></span><span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-white"></span></span>Sedang Berlangsung</div>
                    <div class="font-medium">{{ r.event_name }}</div></td>
                  <td class="break-words px-3 py-2 leading-tight">{{ r.location }}</td>
                  <td class="px-3 py-2"><span class="inline-block break-words rounded-full px-5 py-1 text-xl font-bold leading-snug shadow-sm" :class="theme(r.attendance_status).pill">{{ r.attendance_status }}</span></td>
                </tr>
              </tbody>
            </table>
          </section>
        </template>
      </div>

      <button v-if="musicOn && needsClick" class="absolute bottom-[4rem] right-6 z-10 flex items-center gap-3 rounded-full bg-navy/95 px-6 py-3 text-xl font-semibold text-white shadow-xl ring-1 ring-white/30 hover:bg-navy" @click.stop="onGesture"><Icon name="volume" :size="26" />Klik untuk Aktifkan Suara Latar</button>
      <footer class="flex shrink-0 items-center justify-between gap-6 border-t-2 border-amber-400 bg-gradient-to-r from-[#0B2545] to-[#134074] px-8 text-xl text-white" style="height: 3rem">
        <div class="min-w-0 flex-1 overflow-hidden"><div class="marquee" :style="{ animationDuration: dur + 's' }"><span class="pr-32">{{ settings.s.footer_running_text }}</span><span class="pr-32">{{ settings.s.footer_running_text }}</span></div></div>
        <span class="flex shrink-0 items-center gap-2 text-base text-blue-100"><span v-if="fsErr" class="text-amber-300">{{ fsErr }}</span><span v-if="fsInfo" class="text-amber-300">{{ fsInfo }}</span><span v-if="musicErr" class="text-amber-300">{{ musicErr }}</span><span class="h-3 w-3 rounded-full" :class="live ? 'bg-emerald-400' : 'bg-red-500'"></span>{{ live ? 'Realtime' : 'Menyambung…' }}</span>
      </footer>
    </div>
  </div>

  <!-- Pemutar musik latar (tersembunyi) -->
  <audio ref="audioEl" :src="music.url || undefined" loop preload="auto"></audio>
</template>
