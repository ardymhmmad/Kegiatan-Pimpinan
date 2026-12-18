<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useSettings, DEFAULTS, DEFAULT_LOGO } from '@/stores/settings'
import Icon from './Icon.vue'

const BUCKET = 'brand-assets'
const settings = useSettings()
const KEYS = Object.keys(DEFAULTS)
const IMG_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'], MAX_IMG = 2 * 1024 * 1024
const AUD_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave'], MAX_AUD = 15 * 1024 * 1024
const AUD_MIME = { mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav' }

const form = reactive({ ...DEFAULTS }), music = reactive({ enabled: true, volume: 40 })
const logoFile = ref(null), logoPrev = ref(''), resetLogo = ref(false), logoInput = ref(null)
const audFile = ref(null), audPrev = ref(''), resetMusic = ref(false), audInput = ref(null), previewEl = ref(null)
const err = ref(''), ok = ref(''), warn = ref(''), busy = ref(false)

const fill = () => { KEYS.forEach((k) => (form[k] = settings.s[k])); music.enabled = settings.music.enabled; music.volume = settings.music.volume }
const p = (k) => form[k].trim() || DEFAULTS[k]
const shownLogo = computed(() => logoPrev.value || (resetLogo.value ? DEFAULT_LOGO : settings.logo))
const canResetLogo = computed(() => !!(logoFile.value || (settings.row?.logo_url && !resetLogo.value)))
const shownMusic = computed(() => audPrev.value || (resetMusic.value ? '' : settings.music.url))
const canResetMusic = computed(() => !!(audFile.value || (settings.music.url && !resetMusic.value)))
const pathFromUrl = (u) => { const m = (u || '').split(`/${BUCKET}/`); return m.length > 1 ? decodeURIComponent(m[1].split('?')[0]) : null }
const extOf = (f) => (f.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')

function clearLogo() { if (logoPrev.value) URL.revokeObjectURL(logoPrev.value); logoPrev.value = ''; logoFile.value = null }
function clearAudio() { if (audPrev.value) URL.revokeObjectURL(audPrev.value); audPrev.value = ''; audFile.value = null }
function pickLogo(e) {
  err.value = ''; ok.value = ''
  const f = e.target.files?.[0]; e.target.value = ''
  if (!f) return
  if (!IMG_TYPES.includes(f.type)) { err.value = 'Format logo harus PNG, JPG, SVG, atau WebP.'; return }
  if (f.size > MAX_IMG) { err.value = 'Ukuran logo maksimal 2 MB.'; return }
  clearLogo(); logoFile.value = f; logoPrev.value = URL.createObjectURL(f); resetLogo.value = false
}
function pickAudio(e) {
  err.value = ''; ok.value = ''
  const f = e.target.files?.[0]; e.target.value = ''
  if (!f) return
  if (!(AUD_TYPES.includes(f.type) || (!f.type && AUD_MIME[extOf(f)]))) { err.value = 'Format audio harus MP3, OGG, atau WAV.'; return }
  if (f.size > MAX_AUD) { err.value = 'Ukuran file audio maksimal 15 MB.'; return }
  clearAudio(); audFile.value = f; audPrev.value = URL.createObjectURL(f); resetMusic.value = false
}
const removeLogo = () => { clearLogo(); resetLogo.value = !!settings.row?.logo_url }
const removeMusic = () => { clearAudio(); resetMusic.value = !!settings.music.url }
function cancel() { fill(); clearLogo(); clearAudio(); resetLogo.value = false; resetMusic.value = false; err.value = ok.value = warn.value = '' }
const applyPreviewVolume = () => { if (previewEl.value) previewEl.value.volume = music.volume / 100 }
watch(() => music.volume, applyPreviewVolume)

async function save() {
  err.value = ''; ok.value = ''; warn.value = ''; busy.value = true
  const uploaded = [], oldUrls = []
  let saved = false
  let logo_url = settings.row?.logo_url || null, music_url = settings.row?.bg_music_url || null
  async function up(f, prefix, contentType) {
    const path = `${prefix}-${Date.now()}.${extOf(f) || 'bin'}` // nama unik => tidak tertahan cache
    const { error: ue } = await supabase.storage.from(BUCKET).upload(path, f, { contentType, cacheControl: '3600', upsert: false })
    if (ue) throw ue
    uploaded.push(path)
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  }
  try {
    if (logoFile.value) { oldUrls.push(logo_url); logo_url = await up(logoFile.value, 'logo', logoFile.value.type) }
    else if (resetLogo.value) { oldUrls.push(logo_url); logo_url = null }
    if (audFile.value) { oldUrls.push(music_url); music_url = await up(audFile.value, 'music', audFile.value.type || AUD_MIME[extOf(audFile.value)]) }
    else if (resetMusic.value) { oldUrls.push(music_url); music_url = null }

    const payload = { id: 1, logo_url, bg_music_url: music_url, bg_music_enabled: music.enabled, bg_music_volume: Math.round(music.volume) }
    KEYS.forEach((k) => (payload[k] = form[k].trim()))
    const { data, error: e } = await supabase.from('app_settings').upsert(payload).select('id')
    if (e) throw e
    if (!data?.length) throw new Error('Pengaturan tidak tersimpan (hanya Superadmin yang boleh mengubah).')
    saved = true
    await settings.load()
    const old = oldUrls.filter((u) => u && u !== logo_url && u !== music_url).map(pathFromUrl).filter(Boolean)
    if (old.length) {
      const { error: de } = await supabase.storage.from(BUCKET).remove(old)
      if (de) warn.value = 'File lama tidak terhapus dari storage: ' + de.message
    }
    clearLogo(); clearAudio(); resetLogo.value = false; resetMusic.value = false; fill()
    ok.value = 'Pengaturan tersimpan. Layar display, halaman login, dan header admin langsung ikut berubah.'
  } catch (e) {
    err.value = e.message; console.error(e)
    if (uploaded.length && !saved) { // bersihkan file yang sudah terunggah tetapi gagal disimpan
      const { error: re } = await supabase.storage.from(BUCKET).remove(uploaded)
      if (re) console.error('Gagal membersihkan file unggahan:', re)
    }
  } finally { busy.value = false }
}
onMounted(fill)
onUnmounted(() => { clearLogo(); clearAudio() })
</script>
<template>
  <div class="grid gap-5 xl:grid-cols-2">
    <section class="card space-y-6">
      <div>
        <h2 class="mb-3 text-lg font-semibold">Logo Instansi</h2>
        <div class="flex flex-wrap items-center gap-4">
          <div class="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2"><img :src="shownLogo" class="max-h-full max-w-full object-contain" alt="Logo saat ini" /></div>
          <div class="space-y-2">
            <input ref="logoInput" type="file" accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/svg+xml,image/webp" class="hidden" @change="pickLogo" />
            <div class="flex flex-wrap gap-2">
              <button class="btn" @click="logoInput.click()"><Icon name="upload" :size="16" />Unggah logo</button>
              <button class="btn-d" :disabled="!canResetLogo" :class="!canResetLogo && 'opacity-50'" @click="removeLogo"><Icon name="trash" :size="16" />Hapus logo (pakai default)</button>
            </div>
            <p class="text-xs text-slate-500">PNG, JPG, SVG, atau WebP · maks. 2 MB<template v-if="logoFile"> · baru: {{ logoFile.name }}</template><template v-else-if="resetLogo"> · akan dikembalikan ke default</template></p>
          </div>
        </div>
      </div>

      <div class="space-y-3">
        <h2 class="text-lg font-semibold">Teks Header &amp; Footer</h2>
        <div><label class="lbl">Teks Strip Atas (Top Banner)</label><input v-model="form.top_banner_text" class="inp" /></div>
        <div><label class="lbl">Nama Pemerintah Daerah (Baris 1 Kop)</label><input v-model="form.institution_line_1" class="inp" /></div>
        <div><label class="lbl">Nama Instansi/SKPD (Baris 2 Kop)</label><input v-model="form.institution_line_2" class="inp" /></div>
        <div><label class="lbl">Judul Utama Display</label><input v-model="form.display_title" class="inp" /></div>
        <div><label class="lbl">Teks Informasi Footer Bawah (berjalan)</label><textarea v-model="form.footer_running_text" rows="3" class="inp !h-auto py-2"></textarea></div>
        <p class="text-xs text-slate-500">Kolom yang dikosongkan otomatis memakai teks default.</p>
      </div>

      <div class="space-y-3 border-t border-slate-200 pt-5">
        <h2 class="text-lg font-semibold">Musik Latar Default</h2>
        <p class="text-xs text-slate-500">Dipakai semua bidang yang tidak punya musik sendiri. Musik khusus, atau nonaktif, per bidang diatur di Master Bidang/Divisi.</p>
        <div class="flex items-center gap-3">
          <button type="button" role="switch" :aria-checked="music.enabled" class="relative h-6 w-11 shrink-0 rounded-full transition" :class="music.enabled ? 'bg-emerald-500' : 'bg-slate-300'" @click="music.enabled = !music.enabled">
            <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="music.enabled ? 'left-[1.375rem]' : 'left-0.5'"></span></button>
          <span class="text-sm font-medium">{{ music.enabled ? 'Musik latar aktif' : 'Musik latar nonaktif' }}</span>
        </div>
        <div>
          <input ref="audInput" type="file" accept=".mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav" class="hidden" @change="pickAudio" />
          <div class="flex flex-wrap gap-2">
            <button class="btn" @click="audInput.click()"><Icon name="upload" :size="16" />Unggah audio (MP3)</button>
            <button class="btn-d" :disabled="!canResetMusic" :class="!canResetMusic && 'opacity-50'" @click="removeMusic"><Icon name="trash" :size="16" />Hapus musik</button>
          </div>
          <p class="mt-1 text-xs text-slate-500">MP3, OGG, atau WAV · maks. 15 MB<template v-if="audFile"> · baru: {{ audFile.name }}</template><template v-else-if="resetMusic"> · musik akan dihapus</template><template v-else-if="!shownMusic"> · belum ada file</template></p>
        </div>
        <audio v-if="shownMusic" ref="previewEl" :src="shownMusic" controls preload="metadata" class="w-full" @loadedmetadata="applyPreviewVolume"></audio>
        <div><label class="lbl">Volume default: {{ music.volume }}%</label><input v-model.number="music.volume" type="range" min="0" max="100" step="1" class="w-full accent-navy" /></div>
        <p class="text-xs text-slate-500">Pratinjau audio di atas mengikuti slider volume. Perubahan baru berlaku di layar display setelah menekan "Simpan Pengaturan".</p>
      </div>

      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <p v-if="warn" class="rounded bg-amber-50 p-2 text-sm text-amber-800">{{ warn }}</p>
      <p v-if="ok" class="rounded bg-emerald-50 p-2 text-sm text-emerald-700">{{ ok }}</p>
      <div class="flex flex-wrap justify-end gap-2"><button class="btn" :disabled="busy" @click="cancel">Batalkan perubahan</button><button class="btn-p" :disabled="busy" @click="save">{{ busy ? 'Menyimpan…' : 'Simpan Pengaturan' }}</button></div>
    </section>

    <section class="card">
      <h2 class="mb-3 text-lg font-semibold">Pratinjau Langsung</h2>
      <div class="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-slate-900">
        <div class="bg-navy px-3 py-1.5 text-center text-[10px] font-extrabold uppercase text-white">{{ p('top_banner_text') }}</div>
        <div class="space-y-2 p-3">
          <div class="grid grid-cols-3 items-center gap-2 rounded-lg bg-white p-3 shadow-sm">
            <div class="flex items-center gap-2"><img :src="shownLogo" class="h-10 w-9 shrink-0 object-contain" alt="Logo" />
              <div class="text-[9px] leading-tight"><div class="whitespace-nowrap text-slate-600">{{ p('institution_line_1') }}</div><div class="font-extrabold">{{ p('institution_line_2') }}</div></div></div>
            <div class="text-center text-xs font-extrabold">{{ p('display_title') }}<div class="font-normal text-slate-500">NAMA BIDANG</div></div>
            <div class="text-right text-sm font-extrabold tabular-nums">10:14:28</div>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-lg bg-white p-3 shadow-sm"><div><div class="text-[9px] text-slate-500">KEPALA BIDANG</div><div class="text-sm font-extrabold">Nama Pimpinan</div></div>
            <div class="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white">✓ Kabid berhadir</div></div>
        </div>
        <div class="bg-navy px-3 py-1.5 text-[10px] text-white"><div class="truncate">{{ p('footer_running_text') }}</div></div>
      </div>
      <p class="mt-3 text-xs text-slate-500">Setelah disimpan, perubahan tampil otomatis di semua layar display ruangan, halaman login, dan header admin tanpa refresh — termasuk musik latar.</p>
    </section>
  </div>
</template>
