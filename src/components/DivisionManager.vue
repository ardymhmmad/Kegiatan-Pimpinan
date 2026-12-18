<script setup>
import { ref, reactive, computed, onUnmounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { badgeStyle, validColor, DEFAULT_BADGE } from '@/lib/color'
import Icon from './Icon.vue'

const props = defineProps({ divisions: Array })
const emit = defineEmits(['changed'])
const BUCKET = 'brand-assets'
const PALETTE = ['#134074', '#1D4ED8', '#0F766E', '#047857', '#6D28D9', '#BE185D', '#B91C1C', '#C2410C', '#B45309', '#334155']
const AUD_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave'], MAX_AUD = 15 * 1024 * 1024
const AUD_MIME = { mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav' }
const MODES = [{ k: 'default', t: 'Ikut Default' }, { k: 'custom', t: 'Musik Khusus' }, { k: 'off', t: 'Nonaktif' }]

const blank = () => ({ name: '', slug: '', leader_name: '', leader_position: '', badge_color: '', musicMode: 'default', musicUrl: '', musicVolume: 40 })
const f = reactive(blank()), editId = ref(null), err = ref(''), busy = ref(false), slugTouched = ref(false)
const audFile = ref(null), audPrev = ref(''), audInput = ref(null)
const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const extOf = (x) => (x.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const pathFromUrl = (u) => { const m = (u || '').split(`/${BUCKET}/`); return m.length > 1 ? decodeURIComponent(m[1].split('?')[0]) : null }
const shownAudio = computed(() => audPrev.value || f.musicUrl)
const musicLabel = (d) => (d.bg_music_enabled === false ? 'Nonaktif' : d.bg_music_url ? 'Musik khusus' : 'Ikut default')

function onName() { if (!editId.value && !slugTouched.value) f.slug = slugify(f.name) }
function clearAudio() { if (audPrev.value) URL.revokeObjectURL(audPrev.value); audPrev.value = ''; audFile.value = null }
function reset() { clearAudio(); editId.value = null; slugTouched.value = false; Object.assign(f, blank()); err.value = '' }
function edit(d) {
  clearAudio(); editId.value = d.id; slugTouched.value = true; err.value = ''
  Object.assign(f, {
    name: d.name, slug: d.slug, leader_name: d.leader_name, leader_position: d.leader_position, badge_color: d.badge_color || '',
    musicMode: d.bg_music_enabled === false ? 'off' : d.bg_music_url ? 'custom' : 'default', musicUrl: d.bg_music_url || '', musicVolume: d.bg_music_volume ?? 40,
  })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function pickAudio(e) {
  err.value = ''
  const x = e.target.files?.[0]; e.target.value = ''
  if (!x) return
  if (!(AUD_TYPES.includes(x.type) || (!x.type && AUD_MIME[extOf(x)]))) { err.value = 'Format audio harus MP3, OGG, atau WAV.'; return }
  if (x.size > MAX_AUD) { err.value = 'Ukuran file audio maksimal 15 MB.'; return }
  clearAudio(); audFile.value = x; audPrev.value = URL.createObjectURL(x)
}

async function save() {
  err.value = ''
  if (!f.name.trim() || !f.slug.trim()) { err.value = 'Nama dan slug wajib diisi.'; return }
  if (f.musicMode === 'custom' && !audFile.value && !f.musicUrl) { err.value = 'Unggah file audio untuk Musik Khusus, atau pilih "Ikut Default".'; return }
  busy.value = true
  let uploaded = null, saved = false
  try {
    const oldUrl = props.divisions?.find((d) => d.id === editId.value)?.bg_music_url || null
    let music_url = null
    if (f.musicMode === 'custom') {
      music_url = f.musicUrl || null
      if (audFile.value) {
        uploaded = `music-bidang-${slugify(f.slug) || 'x'}-${Date.now()}.${extOf(audFile.value) || 'mp3'}`
        const { error: ue } = await supabase.storage.from(BUCKET).upload(uploaded, audFile.value, { contentType: audFile.value.type || AUD_MIME[extOf(audFile.value)], cacheControl: '3600', upsert: false })
        if (ue) throw ue
        music_url = supabase.storage.from(BUCKET).getPublicUrl(uploaded).data.publicUrl
      }
    }
    const payload = {
      name: f.name.trim(), slug: slugify(f.slug), leader_name: f.leader_name.trim(), leader_position: f.leader_position.trim(),
      badge_color: validColor(f.badge_color) ? f.badge_color.toUpperCase() : null,
      bg_music_url: music_url, bg_music_enabled: f.musicMode === 'off' ? false : f.musicMode === 'custom' ? true : null,
      bg_music_volume: f.musicMode === 'custom' ? Math.round(f.musicVolume) : null,
    }
    const q = editId.value ? supabase.from('divisions').update(payload).eq('id', editId.value) : supabase.from('divisions').insert(payload)
    const { data, error } = await q.select('id')
    if (error) throw error
    if (!data?.length) throw new Error('Tidak ada data tersimpan (cek hak akses).')
    saved = true
    if (oldUrl && oldUrl !== music_url) {
      const old = pathFromUrl(oldUrl)
      if (old) { const { error: de } = await supabase.storage.from(BUCKET).remove([old]); if (de) console.error('File musik lama tidak terhapus:', de) }
    }
    reset(); emit('changed')
  } catch (e) {
    err.value = e.message; console.error(e)
    if (uploaded && !saved) { const { error: re } = await supabase.storage.from(BUCKET).remove([uploaded]); if (re) console.error('Gagal membersihkan file unggahan:', re) }
  } finally { busy.value = false }
}
async function remove(d) {
  if (!confirm(`Hapus bidang "${d.name}" beserta SEMUA jadwalnya?`)) return
  const { error } = await supabase.from('divisions').delete().eq('id', d.id)
  if (error) { err.value = error.message; return }
  emit('changed')
}
onUnmounted(clearAudio)
</script>
<template>
  <div class="space-y-5">
    <section class="card space-y-6">
      <h3 class="text-lg font-bold">{{ editId ? 'Ubah bidang' : 'Tambah bidang' }}</h3>
      <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
      <div class="grid gap-3 md:grid-cols-2">
        <div><label class="lbl">Nama bidang</label><input v-model="f.name" class="inp" @input="onName" /></div>
        <div><label class="lbl">Slug URL display</label><input v-model="f.slug" class="inp" @input="slugTouched = true" /></div>
        <div><label class="lbl">Nama pimpinan</label><input v-model="f.leader_name" class="inp" /></div>
        <div><label class="lbl">Jabatan pimpinan</label><input v-model="f.leader_position" class="inp" /></div>
      </div>

      <div class="space-y-3 border-t border-slate-200 pt-5">
        <h4 class="font-semibold">Warna Badge Kapsul (jabatan &amp; nama bidang di display)</h4>
        <div class="flex flex-wrap items-center gap-2">
          <button v-for="c in PALETTE" :key="c" type="button" class="h-9 w-9 rounded-full ring-2 ring-offset-2 transition" :class="f.badge_color.toUpperCase() === c ? 'ring-navy' : 'ring-transparent hover:ring-slate-300'" :style="{ background: c }" :title="c" :aria-label="'Warna ' + c" @click="f.badge_color = c"></button>
          <label class="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-slate-300 px-3 text-sm text-slate-600">Pilih bebas
            <input type="color" class="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" :value="validColor(f.badge_color) ? f.badge_color : DEFAULT_BADGE" @input="f.badge_color = $event.target.value" /></label>
          <button type="button" class="btn" :disabled="!f.badge_color" :class="!f.badge_color && 'opacity-50'" @click="f.badge_color = ''">Kembalikan ke default</button>
        </div>
        <div class="flex flex-wrap items-center gap-3 rounded-xl bg-slate-100 p-4">
          <span class="text-xs text-slate-500">Pratinjau:</span>
          <span class="rounded-full px-5 py-0.5 text-sm font-semibold uppercase tracking-widest" :style="badgeStyle(f.badge_color)">{{ f.leader_position || 'Jabatan Pimpinan' }}</span>
          <span class="rounded-full px-6 py-0.5 text-sm font-semibold uppercase tracking-wider" :style="badgeStyle(f.badge_color)">{{ f.name || 'Nama Bidang' }}</span>
        </div>
      </div>

      <div class="space-y-3 border-t border-slate-200 pt-5">
        <h4 class="font-semibold">Musik Latar Bidang</h4>
        <div class="inline-flex rounded-full bg-slate-100 p-1">
          <button v-for="m in MODES" :key="m.k" type="button" class="rounded-full px-4 py-1.5 text-sm font-medium" :class="f.musicMode === m.k ? 'bg-white text-navy shadow' : 'text-slate-500 hover:text-slate-800'" @click="f.musicMode = m.k">{{ m.t }}</button>
        </div>
        <p class="text-xs text-slate-500"><template v-if="f.musicMode === 'default'">Memakai musik default dari Pengaturan Sistem (termasuk volume dan statusnya).</template><template v-else-if="f.musicMode === 'off'">Layar bidang ini tidak memutar musik, meskipun musik default aktif.</template><template v-else>Layar bidang ini memutar musik sendiri, menggantikan musik default.</template></p>
        <template v-if="f.musicMode === 'custom'">
          <input ref="audInput" type="file" accept=".mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav" class="hidden" @change="pickAudio" />
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="btn" @click="audInput.click()"><Icon name="upload" :size="16" />Unggah audio (MP3)</button>
            <span class="text-xs text-slate-500">MP3, OGG, atau WAV · maks. 15 MB<template v-if="audFile"> · baru: {{ audFile.name }}</template><template v-else-if="!f.musicUrl"> · belum ada file</template></span>
          </div>
          <audio v-if="shownAudio" :src="shownAudio" controls preload="metadata" class="w-full"></audio>
          <div><label class="lbl">Volume: {{ f.musicVolume }}%</label><input v-model.number="f.musicVolume" type="range" min="0" max="100" step="1" class="w-full accent-navy" /></div>
        </template>
      </div>

      <div class="flex gap-2"><button class="btn-p" :disabled="busy" @click="save">{{ busy ? 'Menyimpan…' : editId ? 'Simpan' : 'Tambah' }}</button><button v-if="editId" class="btn" :disabled="busy" @click="reset">Batal</button></div>
    </section>

    <section class="card overflow-x-auto"><table class="w-full min-w-[44rem] text-left text-sm">
      <thead class="border-b text-xs uppercase text-slate-500"><tr><th class="p-2">Bidang</th><th class="p-2">Pimpinan</th><th class="p-2">Warna</th><th class="p-2">Musik</th><th class="p-2">Display</th><th class="p-2"></th></tr></thead>
      <tbody><tr v-for="d in divisions" :key="d.id" class="border-b">
        <td class="p-2">{{ d.name }}</td><td class="p-2">{{ d.leader_name }}<div class="text-xs text-slate-500">{{ d.leader_position }}</div></td>
        <td class="p-2"><span class="inline-block h-6 w-14 rounded-full" :style="badgeStyle(d.badge_color)" :title="d.badge_color || 'Default'"></span></td>
        <td class="p-2 text-slate-600">{{ musicLabel(d) }}</td>
        <td class="p-2"><a :href="'/display/' + d.slug" target="_blank" class="text-blue-700 underline">/display/{{ d.slug }}</a></td>
        <td class="whitespace-nowrap p-2 text-right"><button class="btn !py-0.5" @click="edit(d)">Ubah</button> <button class="btn-d !py-0.5" @click="remove(d)">Hapus</button></td></tr>
        <tr v-if="!divisions?.length"><td colspan="6" class="p-4 text-center text-slate-500">Belum ada bidang.</td></tr></tbody></table></section>
  </div>
</template>
