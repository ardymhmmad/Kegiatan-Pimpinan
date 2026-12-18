<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useSettings } from '@/stores/settings'
import Icon from './Icon.vue'

const props = defineProps({ division: Object })
const emit = defineEmits(['changed'])
const settings = useSettings()
const BUCKET = 'brand-assets'
const AUD_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave'], MAX_AUD = 15 * 1024 * 1024
const AUD_MIME = { mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav' }
const MODES = [{ k: 'default', t: 'Ikut Default' }, { k: 'custom', t: 'Musik Khusus' }, { k: 'off', t: 'Nonaktif' }]

const f = reactive({ mode: 'default', url: '', volume: 40 })
const audFile = ref(null), audPrev = ref(''), audInput = ref(null)
const err = ref(''), ok = ref(''), warn = ref(''), busy = ref(false)
const extOf = (x) => (x.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const pathFromUrl = (u) => { const m = (u || '').split(`/${BUCKET}/`); return m.length > 1 ? decodeURIComponent(m[1].split('?')[0]) : null }
const shownAudio = computed(() => audPrev.value || f.url)
const defInfo = computed(() => (settings.music.url ? (settings.music.enabled ? 'Musik default aktif' : 'Musik default sedang dinonaktifkan') : 'Belum ada musik default'))

function clearAudio() { if (audPrev.value) URL.revokeObjectURL(audPrev.value); audPrev.value = ''; audFile.value = null }
function fill() {
  const d = props.division
  if (!d) return
  f.mode = d.bg_music_enabled === false ? 'off' : d.bg_music_url ? 'custom' : 'default'
  f.url = d.bg_music_url || ''; f.volume = d.bg_music_volume ?? 40
}
function cancel() { clearAudio(); fill(); err.value = ok.value = warn.value = '' }
function pickAudio(e) {
  err.value = ''; ok.value = ''
  const x = e.target.files?.[0]; e.target.value = ''
  if (!x) return
  if (!(AUD_TYPES.includes(x.type) || (!x.type && AUD_MIME[extOf(x)]))) { err.value = 'Format audio harus MP3, OGG, atau WAV.'; return }
  if (x.size > MAX_AUD) { err.value = 'Ukuran file audio maksimal 15 MB.'; return }
  clearAudio(); audFile.value = x; audPrev.value = URL.createObjectURL(x)
}

async function save() {
  err.value = ok.value = warn.value = ''
  const d = props.division
  if (!d) { err.value = 'Akun belum dikaitkan dengan bidang.'; return }
  if (f.mode === 'custom' && !audFile.value && !f.url) { err.value = 'Unggah file audio untuk Musik Khusus, atau pilih "Ikut Default".'; return }
  busy.value = true
  let uploaded = null, saved = false
  try {
    const oldUrl = d.bg_music_url || null
    let url = null
    if (f.mode === 'custom') {
      url = f.url || null
      if (audFile.value) {
        uploaded = `music-div-${d.id}-${Date.now()}.${extOf(audFile.value) || 'mp3'}` // awalan ini yang diizinkan untuk staf bidang
        const { error: ue } = await supabase.storage.from(BUCKET).upload(uploaded, audFile.value, { contentType: audFile.value.type || AUD_MIME[extOf(audFile.value)], cacheControl: '3600', upsert: false })
        if (ue) throw ue
        url = supabase.storage.from(BUCKET).getPublicUrl(uploaded).data.publicUrl
      }
    }
    const { data, error } = await supabase.from('divisions').update({
      bg_music_url: url, bg_music_enabled: f.mode === 'off' ? false : f.mode === 'custom' ? true : null, bg_music_volume: f.mode === 'custom' ? Math.round(f.volume) : null,
    }).eq('id', d.id).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('Pengaturan tidak tersimpan (cek hak akses bidang).')
    saved = true
    if (oldUrl && oldUrl !== url) {
      const old = pathFromUrl(oldUrl)
      if (old) {
        const { error: de } = await supabase.storage.from(BUCKET).remove([old])
        if (de) warn.value = 'File musik lama tidak terhapus dari storage: ' + de.message
      }
    }
    clearAudio(); emit('changed')
    ok.value = 'Pengaturan musik tersimpan. Layar display bidang Anda langsung ikut berubah.'
  } catch (e) {
    err.value = e.message; console.error(e)
    if (uploaded && !saved) { const { error: re } = await supabase.storage.from(BUCKET).remove([uploaded]); if (re) console.error('Gagal membersihkan file unggahan:', re) }
  } finally { busy.value = false }
}
watch(() => props.division?.id, () => { clearAudio(); fill() })
onMounted(fill)
onUnmounted(clearAudio)
</script>
<template>
  <section class="card max-w-3xl space-y-5">
    <div v-if="!division" class="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Akun Anda belum dikaitkan dengan bidang. Hubungi Superadmin.</div>
    <template v-else>
      <div><h2 class="text-lg font-bold">Musik Latar — {{ division.name }}</h2>
        <p class="text-sm text-slate-500">Atur musik yang diputar di layar display bidang Anda. Warna badge dan data bidang diatur oleh Superadmin.</p></div>
      <div class="inline-flex rounded-full bg-slate-100 p-1">
        <button v-for="m in MODES" :key="m.k" type="button" class="rounded-full px-4 py-1.5 text-sm font-medium" :class="f.mode === m.k ? 'bg-white text-navy shadow' : 'text-slate-500 hover:text-slate-800'" @click="f.mode = m.k">{{ m.t }}</button>
      </div>
      <p class="text-sm text-slate-600">
        <template v-if="f.mode === 'default'">Layar bidang Anda memakai musik default dari Superadmin. <span class="text-slate-400">({{ defInfo }})</span></template>
        <template v-else-if="f.mode === 'off'">Layar bidang Anda tidak memutar musik, meskipun musik default aktif.</template>
        <template v-else>Layar bidang Anda memutar musik sendiri, menggantikan musik default.</template>
      </p>
      <template v-if="f.mode === 'custom'">
        <input ref="audInput" type="file" accept=".mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav" class="hidden" @change="pickAudio" />
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn" @click="audInput.click()"><Icon name="upload" :size="16" />Unggah audio (MP3)</button>
          <span class="text-xs text-slate-500">MP3, OGG, atau WAV · maks. 15 MB<template v-if="audFile"> · baru: {{ audFile.name }}</template><template v-else-if="!f.url"> · belum ada file</template></span>
        </div>
        <audio v-if="shownAudio" :src="shownAudio" controls preload="metadata" class="w-full"></audio>
        <div><label class="lbl">Volume: {{ f.volume }}%</label><input v-model.number="f.volume" type="range" min="0" max="100" step="1" class="w-full accent-navy" /></div>
      </template>
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <p v-if="warn" class="rounded bg-amber-50 p-2 text-sm text-amber-800">{{ warn }}</p>
      <p v-if="ok" class="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{{ ok }}</p>
      <div class="flex gap-2"><button class="btn-p" :disabled="busy" @click="save">{{ busy ? 'Menyimpan…' : 'Simpan Musik' }}</button><button class="btn" :disabled="busy" @click="cancel">Batalkan perubahan</button></div>
    </template>
  </section>
</template>
