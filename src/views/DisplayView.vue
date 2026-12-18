<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { theme } from '@/lib/badge'
import { startOfTodayIso, fmtTimeCol, fmtDayRange, dayLines, isMultiDay, dayBadge, fmtClock, fmtDateLong } from '@/lib/time'
import Icon from '@/components/Icon.vue'
import { badgeStyle, validColor } from '@/lib/color'
import { parseSubs } from '@/lib/subleaders'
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
// Musik bidang menimpa musik default; NULL = ikut default dari Pengaturan Sistem
const music = computed(() => {
  const g = settings.music, d = division.value
  return { url: d?.bg_music_url || g.url, enabled: d?.bg_music_enabled ?? g.enabled, volume: Math.min(100, Math.max(0, Number(d?.bg_music_volume ?? g.volume))) }
})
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
// ---- Pimpinan Sub-Bidang (Kasubbid), opsional: tampil bila show_subleaders aktif dan ada datanya ----
const subs = computed(() => parseSubs(division.value?.subleaders).filter((x) => x && (x.name || x.position)).slice(0, 3))
const subOn = computed(() => !!division.value?.show_subleaders && subs.value.length > 0)
// Warna Kasubbid: jabatan (position_color) & badge status (status_color); kosong => biru navy / warna otomatis theme()
const subPosColor = (sub) => (validColor(sub.position_color) ? sub.position_color : '#0b2545')
const subStatusStyle = (sub) => (validColor(sub.status_color) ? { backgroundColor: sub.status_color, color: '#ffffff' } : null)
const subStatusClass = (sub) => (validColor(sub.status_color) ? '' : theme(sub.status).pill)
const listShown = computed(() => schedules.value.slice(0, subOn.value ? 6 : MAX_AGENDA)) // baris Kasubbid memakai ruang; agenda dibatasi agar tetap lega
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
            <span class="inline-block rounded-full px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider" :style="badgeStyle(division.badge_color)">{{ division.leader_position }}</span>
            <div class="mt-1 text-xl font-extrabold leading-tight">{{ division.leader_name }}</div></div>
          <div class="flex items-center gap-3 bg-gradient-to-br px-4 py-3 text-white" :class="th.grad">
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 ring-2 ring-white/30"><Icon :name="th.icon" :size="26" /></div>
            <div class="min-w-0"><div class="text-xl font-extrabold leading-tight">{{ division.status_description }}</div>
              <div v-if="division.status_note" class="mt-1 inline-block rounded bg-white/20 px-2 py-0.5 text-xs">Catatan: {{ division.status_note }}</div></div>
          </div>
          <div v-if="subOn" class="divide-y divide-slate-200 border-t border-slate-200">
            <div v-for="(sub, i) in subs" :key="i" class="flex items-center justify-between gap-3 px-4 py-2.5">
              <div class="min-w-0 leading-tight"><div class="text-[10px] font-semibold uppercase tracking-wide" :style="{ color: subPosColor(sub) }">{{ sub.position }}</div><div class="text-sm font-bold">{{ sub.name }}</div></div>
              <span v-if="sub.status" class="shrink-0 rounded-full px-3 py-0.5 text-xs font-semibold" :class="subStatusClass(sub)" :style="subStatusStyle(sub)">{{ sub.status }}</span>
            </div>
          </div>
        </div>
        <div class="rounded-xl bg-white p-4 shadow-sm">
          <div class="mb-1 flex items-center gap-2 text-sm font-extrabold uppercase text-navy"><span class="h-4 w-1 rounded-full bg-amber-400"></span>Daftar Agenda Kegiatan</div>
          <ul class="divide-y divide-slate-200">
            <li v-for="r in schedules" :key="r.id" :class="szm(r).li">
              <div v-if="state(r) === 'now'" class="mb-1 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white"><span class="h-1.5 w-1.5 animate-pulse rounded-full bg-white"></span>Sedang berlangsung</div>
              <div class="flex items-center gap-2 text-xs text-slate-500">{{ fmtDayRange(r.start_time, r.end_time) }}<span v-if="dayBadge(r.start_time, r.end_time)" class="rounded-full bg-emerald-100 px-2 text-[10px] font-bold text-emerald-700">{{ dayBadge(r.start_time, r.end_time) }}</span><span v-if="finished(r)" class="rounded-full bg-slate-200 px-2 text-[10px] font-semibold text-slate-600">Selesai</span></div>
              <div class="font-semibold tabular-nums" :class="szm(r).time">{{ fmtTimeCol(r.start_time, r.end_time) }}</div>
              <span v-if="r.is_global" class="mb-1 mr-1 inline-block rounded-full bg-indigo-100 px-2 text-[10px] font-bold uppercase text-indigo-700">Umum / Lintas Bidang</span>
              <div class="font-medium leading-snug" :class="szm(r).title">{{ r.event_name }}</div>
              <div v-if="r.location" class="text-slate-500" :class="szm(r).loc">{{ r.location }}</div>
              <span v-if="r.attendance_status" class="mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-semibold" :class="theme(r.attendance_status).pill">{{ r.attendance_status }}</span>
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
            <span class="mt-1.5 rounded-full px-7 py-0.5 text-2xl font-semibold uppercase tracking-wider shadow" :style="badgeStyle(division?.badge_color)">{{ division?.name }}</span></div>
          <div class="flex flex-col items-end justify-center px-6">
            <div class="rounded-xl bg-gradient-to-br from-[#0B2545] to-[#134074] px-5 py-1 font-mono text-5xl font-extrabold tabular-nums text-white shadow-inner ring-1 ring-amber-400/40">{{ fmtClock(now) }}</div>
            <div class="mt-1 whitespace-nowrap text-xl font-medium text-slate-600">{{ fmtDateLong(now) }}</div></div>
        </header>

        <div v-if="error" class="m-auto text-5xl font-semibold text-red-600">{{ error }}</div>
        <template v-else-if="division">
          <section class="flex shrink-0 flex-col overflow-hidden rounded-2xl border-l-8 bg-white shadow-lg" :class="th.border" :style="{ height: subOn ? '14.25rem' : '10.5rem' }">
            <div class="flex min-h-0 flex-1 items-stretch">
            <div class="flex min-w-0 flex-1 flex-col justify-center px-10">
              <span class="mb-2 inline-flex w-fit rounded-full px-5 py-0.5 text-xl font-semibold uppercase tracking-widest" :style="badgeStyle(division.badge_color)">{{ division.leader_position }}</span>
              <div class="font-extrabold leading-tight text-slate-900" :style="{ fontSize: nameSize }">{{ division.leader_name }}</div>
            </div>
            <div class="flex w-[37%] shrink-0 items-center p-4">
              <div class="flex h-full w-full items-center gap-4 rounded-2xl border-2 px-5" :class="th.card">
                <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-full ring-4" :class="th.iconCls"><Icon :name="th.icon" :size="34" /></div>
                <div class="min-w-0 flex-1">
                  <div class="text-base font-semibold uppercase tracking-[0.2em] text-slate-500">Status Kehadiran Saat Ini</div>
                  <div class="mt-0.5 font-bold leading-tight" :class="th.textCls" :style="{ fontSize: statusSize }">{{ division.status_description }}</div>
                  <div v-if="division.status_note" class="mt-1.5 inline-block max-w-full rounded-lg px-3 py-0.5 text-lg font-medium leading-snug" :class="th.noteCls">Catatan: {{ division.status_note }}</div>
                </div>
              </div>
            </div>
            </div>
            <!-- Kasubbid: satu kontainer, garis pembatas tipis (tanpa kotak terpisah) -->
            <div v-if="subOn" class="grid shrink-0 divide-x divide-slate-200 border-t border-slate-200" :style="{ gridTemplateColumns: `repeat(${subs.length}, minmax(0, 1fr))`, height: '4.75rem' }">
              <div v-for="(sub, i) in subs" :key="i" class="flex min-w-0 items-center justify-between gap-3 px-6">
                <div class="min-w-0 flex-1 leading-tight">
                  <div class="font-semibold uppercase tracking-wide" :style="{ color: subPosColor(sub), fontSize: fit_(sub.position, 0.95, 34, 0.65) }">{{ sub.position }}</div>
                  <div class="font-bold text-slate-900" :style="{ fontSize: fit_(sub.name, 1.5, 22, 1) }">{{ sub.name }}</div></div>
                <span v-if="sub.status" class="max-w-[46%] shrink-0 rounded-full px-4 py-1 text-center font-bold leading-tight" :class="subStatusClass(sub)" :style="{ ...subStatusStyle(sub), fontSize: fit_(sub.status, 1.125, 16, 0.8) }">{{ sub.status }}</span>
              </div>
            </div>
          </section>

          <section class="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-lg">
            <!-- Latar dekoratif ringan: aurora biru-emas (transform saja), garis tipis, watermark logo -->
            <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <div class="aurora aurora-a"></div><div class="aurora aurora-b"></div><div class="lines-bg absolute inset-0"></div>
              <img :src="settings.logo" class="absolute -bottom-12 -right-12 h-[28rem] w-[28rem] object-contain opacity-[0.04]" alt="" />
            </div>
            <div class="relative flex items-center justify-between border-b border-slate-200 px-8 py-2.5">
              <div class="flex items-center gap-3 text-3xl font-extrabold uppercase text-navy"><span class="h-8 w-1.5 rounded-full bg-amber-400"></span>Daftar Agenda Kegiatan</div>
              <div class="text-xl text-slate-500">{{ listShown.length }} agenda</div>
            </div>
            <div v-if="!schedules.length" class="relative m-auto text-4xl text-slate-400">Belum ada agenda</div>
            <div v-else class="relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-6 pb-3 pt-3">
              <div class="grid grid-cols-[18rem_16rem_minmax(0,1fr)_14rem_17rem] items-center gap-x-3 rounded-lg border border-transparent bg-slate-100 px-5 py-1.5 text-lg font-bold uppercase tracking-wider text-slate-600">
                <div>Hari / Tanggal</div><div>Waktu</div><div>Agenda</div><div>Lokasi</div><div>Status</div>
              </div>
              <article v-for="(r, i) in listShown" :key="r.id + (r.updated_at || '')" class="fade-up relative grid shrink-0 grid-cols-[18rem_16rem_minmax(0,1fr)_14rem_17rem] items-center gap-x-3 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/70 px-5 shadow-sm" :class="[sz(r).row, { 'live-glow border-emerald-300 bg-emerald-50': state(r) === 'now' }]" :style="{ animationDelay: i * 90 + 'ms' }">
                <span class="absolute inset-y-0 left-0 w-1.5 rounded-l-xl" :class="accent(r)"></span>
                <div class="flex flex-wrap items-center gap-x-2 font-semibold leading-tight" :class="sz(r).date">
                  <span v-for="(ln, j) in dayLines(r.start_time, r.end_time)" :key="j" :class="isMultiDay(r.start_time, r.end_time) && 'w-full'">{{ ln }}</span>
                  <span v-if="dayBadge(r.start_time, r.end_time)" class="rounded-full bg-emerald-100 px-2.5 text-sm font-bold leading-5 text-emerald-700">{{ dayBadge(r.start_time, r.end_time) }}</span><span v-if="finished(r)" class="rounded-full bg-slate-200 px-2.5 text-sm font-semibold leading-5 text-slate-600">Selesai</span></div>
                <div class="font-semibold leading-tight" :class="sz(r).time">{{ fmtTimeCol(r.start_time, r.end_time) }}</div>
                <div class="min-w-0 break-words leading-tight" :class="sz(r).agenda">
                  <div v-if="state(r) === 'now' || r.is_global" class="mb-1 flex flex-wrap gap-2">
                    <span v-if="state(r) === 'now'" class="inline-flex items-center gap-2 rounded-full bg-red-600 px-3 py-0.5 text-base font-bold uppercase tracking-wide text-white"><span class="relative flex h-2.5 w-2.5"><span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75"></span><span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-white"></span></span>Sedang Berlangsung</span>
                    <span v-if="r.is_global" class="inline-flex items-center rounded-full bg-indigo-100 px-3 py-0.5 text-base font-bold text-indigo-700">Umum / Lintas Bidang</span>
                  </div>
                  <div class="font-medium">{{ r.event_name }}</div></div>
                <div class="break-words leading-tight text-slate-600" :class="sz(r).loc">{{ r.location || '—' }}</div>
                <div><span v-if="r.attendance_status" class="inline-block break-words rounded-full font-bold leading-snug" :class="[sz(r).pill, theme(r.attendance_status).pill]">{{ r.attendance_status }}</span><span v-else class="text-2xl text-slate-400">—</span></div>
              </article>
              <!-- Panel info mikro: mengisi ruang kosong saat agenda sedikit -->
              <div v-if="listShown.length <= 4" class="mt-auto flex shrink-0 items-center justify-between rounded-xl border border-dashed border-navy/25 bg-white/70 px-6 py-3 text-xl text-slate-500">
                <span class="flex items-center gap-3"><span class="relative flex h-3 w-3"><span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span><span class="relative inline-flex h-3 w-3 rounded-full bg-emerald-500"></span></span>Menampilkan {{ listShown.length }} agenda terdekat • Diperbarui otomatis</span>
                <span class="tabular-nums">Terakhir diperbarui {{ lastUpdated ? fmtClock(lastUpdated) : '—' }} WITA</span>
              </div>
            </div>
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
