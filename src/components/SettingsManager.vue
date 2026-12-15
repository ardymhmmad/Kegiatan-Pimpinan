<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useSettings, DEFAULTS, DEFAULT_LOGO } from '@/stores/settings'
import Icon from './Icon.vue'

const settings = useSettings()
const KEYS = Object.keys(DEFAULTS)
const OK_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']
const MAX = 2 * 1024 * 1024
const form = reactive({ ...DEFAULTS })
const file = ref(null), preview = ref(''), resetLogo = ref(false), fileInput = ref(null)
const err = ref(''), ok = ref(''), warn = ref(''), busy = ref(false)

const fill = () => KEYS.forEach((k) => (form[k] = settings.s[k]))
const p = (k) => form[k].trim() || DEFAULTS[k]
const shownLogo = computed(() => preview.value || (resetLogo.value ? DEFAULT_LOGO : settings.logo))
const canReset = computed(() => !!(file.value || (settings.row?.logo_url && !resetLogo.value)))
const pathFromUrl = (u) => { const m = (u || '').split('/brand-assets/'); return m.length > 1 ? decodeURIComponent(m[1].split('?')[0]) : null }

function clearPending() { if (preview.value) URL.revokeObjectURL(preview.value); preview.value = ''; file.value = null }
function pick(e) {
  err.value = ''; ok.value = ''
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  if (!OK_TYPES.includes(f.type)) { err.value = 'Format logo harus PNG, JPG, SVG, atau WebP.'; return }
  if (f.size > MAX) { err.value = 'Ukuran logo maksimal 2 MB.'; return }
  clearPending(); file.value = f; preview.value = URL.createObjectURL(f); resetLogo.value = false
}
function removeLogo() { clearPending(); resetLogo.value = !!settings.row?.logo_url }
function cancel() { fill(); clearPending(); resetLogo.value = false; err.value = ''; ok.value = ''; warn.value = '' }

async function save() {
  err.value = ''; ok.value = ''; warn.value = ''; busy.value = true
  const oldUrl = settings.row?.logo_url || null
  let logo_url = oldUrl, uploaded = null, saved = false
  try {
    if (file.value) {
      const ext = (file.value.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '')
      uploaded = `logo-${Date.now()}.${ext}` // nama unik => tidak tertahan cache
      const { error: ue } = await supabase.storage.from('brand-assets').upload(uploaded, file.value, { contentType: file.value.type, cacheControl: '3600', upsert: false })
      if (ue) throw ue
      logo_url = supabase.storage.from('brand-assets').getPublicUrl(uploaded).data.publicUrl
    } else if (resetLogo.value) logo_url = null

    const payload = { id: 1, logo_url }
    KEYS.forEach((k) => (payload[k] = form[k].trim()))
    const { data, error: e } = await supabase.from('app_settings').upsert(payload).select('id')
    if (e) throw e
    if (!data?.length) throw new Error('Pengaturan tidak tersimpan (hanya Superadmin yang boleh mengubah).')
    saved = true
    await settings.load()
    if (oldUrl && oldUrl !== logo_url) {
      const old = pathFromUrl(oldUrl)
      if (old) {
        const { error: de } = await supabase.storage.from('brand-assets').remove([old])
        if (de) warn.value = 'Logo lama tidak terhapus dari storage: ' + de.message
      }
    }
    clearPending(); resetLogo.value = false; fill()
    ok.value = 'Pengaturan tersimpan. Layar display, halaman login, dan header admin langsung ikut berubah.'
  } catch (e) {
    err.value = e.message; console.error(e)
    if (uploaded && !saved) { // bersihkan file yang sudah terunggah tetapi gagal disimpan
      const { error: re } = await supabase.storage.from('brand-assets').remove([uploaded])
      if (re) console.error('Gagal membersihkan file logo:', re)
    }
  } finally { busy.value = false }
}
onMounted(fill)
onUnmounted(clearPending)
</script>
<template>
  <div class="grid gap-5 xl:grid-cols-2">
    <section class="card space-y-5">
      <div>
        <h2 class="mb-3 text-lg font-semibold">Logo Instansi</h2>
        <div class="flex flex-wrap items-center gap-4">
          <div class="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2"><img :src="shownLogo" class="max-h-full max-w-full object-contain" alt="Logo saat ini" /></div>
          <div class="space-y-2">
            <input ref="fileInput" type="file" accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/svg+xml,image/webp" class="hidden" @change="pick" />
            <div class="flex flex-wrap gap-2">
              <button class="btn" @click="fileInput.click()"><Icon name="upload" :size="16" />Unggah logo</button>
              <button class="btn-d" :disabled="!canReset" :class="!canReset && 'opacity-50'" @click="removeLogo"><Icon name="trash" :size="16" />Hapus logo (pakai default)</button>
            </div>
            <p class="text-xs text-slate-500">PNG, JPG, SVG, atau WebP · maks. 2 MB<template v-if="file"> · baru: {{ file.name }}</template><template v-else-if="resetLogo"> · akan dikembalikan ke default</template></p>
          </div>
        </div>
      </div>
      <div class="space-y-3">
        <div><label class="lbl">Teks Strip Atas (Top Banner)</label><input v-model="form.top_banner_text" class="inp" /></div>
        <div><label class="lbl">Nama Pemerintah Daerah (Baris 1 Kop)</label><input v-model="form.institution_line_1" class="inp" /></div>
        <div><label class="lbl">Nama Instansi/SKPD (Baris 2 Kop)</label><input v-model="form.institution_line_2" class="inp" /></div>
        <div><label class="lbl">Judul Utama Display</label><input v-model="form.display_title" class="inp" /></div>
        <div><label class="lbl">Teks Informasi Footer Bawah (berjalan)</label><textarea v-model="form.footer_running_text" rows="3" class="inp !h-auto py-2"></textarea></div>
        <p class="text-xs text-slate-500">Kolom yang dikosongkan otomatis memakai teks default.</p>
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
              <div class="text-[9px] leading-tight"><div class="text-slate-600">{{ p('institution_line_1') }}</div><div class="font-extrabold">{{ p('institution_line_2') }}</div></div></div>
            <div class="text-center text-xs font-extrabold">{{ p('display_title') }}<div class="font-normal text-slate-500">NAMA BIDANG</div></div>
            <div class="text-right text-sm font-extrabold tabular-nums">10:14:28</div>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-lg bg-white p-3 shadow-sm"><div><div class="text-[9px] text-slate-500">KEPALA BIDANG</div><div class="text-sm font-extrabold">Nama Pimpinan</div></div>
            <div class="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white">✓ Kabid berhadir</div></div>
        </div>
        <div class="bg-navy px-3 py-1.5 text-[10px] text-white"><div class="truncate">{{ p('footer_running_text') }}</div></div>
      </div>
      <p class="mt-3 text-xs text-slate-500">Setelah disimpan, perubahan tampil otomatis di semua layar display ruangan, halaman login, dan header admin tanpa refresh.</p>
    </section>
  </div>
</template>
