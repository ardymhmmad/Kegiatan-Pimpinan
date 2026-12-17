<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import { startOfTodayIso, fmtTimeCol, fmtDayRange, dayLines, isMultiDay, dayBadge, fmtClock, fmtDateLong } from '@/lib/time'
import Icon from '@/components/Icon.vue'
import { useSettings } from '@/stores/settings'

const MAX_AGENDA = 7
const settings = useSettings()
const slug = useRoute().params.slug
const division = ref(null), schedules = ref([]), error = ref(''), now = ref(new Date()), live = ref(false), narrow = ref(innerWidth < 900)
const isFs = ref(false), fsErr = ref(''), fsInfo = ref('')
const lastUpdated = ref(null)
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
  try { await fetchDivision(); await fetchSchedules(); error.value = ''; lastUpdated.value = new Date() }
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
const nameSize = computed(() => fit_(division.value?.leader_name, 3.75, 28, 2.1))
const statusSize = computed(() => fit_(division.value?.status_description, 2.25, 20, 1.6))
// Aksen tepi kiri kartu agenda: hijau berdenyut = berlangsung, biru tua = mendatang, abu redup = selesai
const accent = (r) => ({ now: 'bg-emerald-500 animate-pulse', next: 'bg-[#134074]', done: 'bg-slate-400' })[state(r)]
// Agenda yang mencakup hari ini (WITA) tampil penuh & kontras; agenda mendatang sedikit lebih ramping (tetap jelas, tidak redup)
const isTodayEvt = (r) => !!dayBadge(r.start_time, r.end_time)
const finished = (r) => !!r.end_time && isTodayEvt(r) && now.value > new Date(r.end_time) // penanda kecil "Selesai", tanpa meredupkan kartu
const sz = (r) => (isTodayEvt(r)
  ? { row: 'py-2', date: 'text-xl', time: 'text-2xl', agenda: 'text-2xl', loc: 'text-xl', pill: 'px-5 py-1 text-xl' }
  : { row: 'py-1.5', date: 'text-lg', time: 'text-xl', agenda: 'text-xl', loc: 'text-lg', pill: 'px-4 py-0.5 text-lg' })
const szm = (r) => (isTodayEvt(r)
  ? { li: 'py-3', time: 'text-sm', title: 'text-base', loc: 'text-sm' }
  : { li: 'py-2', time: 'text-xs', title: 'text-sm', loc: 'text-xs' })
</script>
<template>
  <!-- Layar sempit / HP -->
  <div v-if="narrow" class="min-h-screen bg-slate-100 pb-6">
    <button v-if="musicOn && needsClick" class="fixed bottom-4 right-4 z-20 flex items-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xl" @click.stop="onGesture"><Icon name="volume" :size="18" />Klik untuk Aktifkan Suara Latar</button>
    <div class="relative border-b-[3px] border-amber-400 bg-gradient-to-r from-[#0B2545] to-[#134074] px-4 py-2.5 text-center text-xs font-bold uppercase text-white">{{ settings.s.top_banner_text }}
      <button v-if="musicOn" class="absolute right-10 top-1/2 -translate-y-1/2 rounded border border-white/40 p-1" aria-label="Bisukan / aktifkan suara" @click="toggleMute"><Icon :name="muted ? 'volumex' : 'volume'" :size="14" /></button>
      <button class="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/40 p-1" :aria-label="isFs ? 'Keluar layar penuh' : 'Layar penuh'" @click="toggleFs"><Icon :name="isFs ? 'min' : 'max'" :size="14" /></button></div>
    <div class="space-y-
