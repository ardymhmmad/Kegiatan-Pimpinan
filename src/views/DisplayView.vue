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
    else { musicErr.value = 'Musik tidak dapat diputar: ' + e.message; console.error(e
