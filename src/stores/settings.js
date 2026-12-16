import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase } from '@/lib/supabase'

export const DEFAULT_LOGO = '/logo-placeholder.svg'
export const DEFAULTS = {
  top_banner_text: 'SISTEM JADWAL KEGIATAN PIMPINAN - BPKAD PROVINSI KALIMANTAN SELATAN',
  institution_line_1: 'PEMERINTAH PROVINSI KALIMANTAN SELATAN',
  institution_line_2: 'BADAN PENGELOLA KEUANGAN DAN ASET DAERAH (BPKAD)',
  display_title: 'JADWAL KEGIATAN PIMPINAN',
  footer_running_text: 'INFORMASI: Perubahan jadwal pimpinan dikelola langsung oleh Staf Administrasi Bidang • Hubungi Subbagian Umum & Kepegawaian BPKAD Kalsel untuk koordinasi lintas bidang',
}

export const useSettings = defineStore('settings', () => {
  const row = ref(null), error = ref(''), logoFailed = ref(false)
  let channel = null
  // Teks kosong -> otomatis memakai default
  const s = computed(() => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, (row.value?.[k] || '').trim() || DEFAULTS[k]])))
  const logo = computed(() => (row.value?.logo_url && !logoFailed.value ? row.value.logo_url : DEFAULT_LOGO))
  // Musik latar (kolom baru dari migrasi 004; bila belum dijalankan => tidak ada musik)
  const music = computed(() => ({
    url: row.value?.bg_music_url || '',
    enabled: row.value?.bg_music_enabled ?? true,
    volume: Math.min(100, Math.max(0, Number(row.value?.bg_music_volume ?? 40))),
  }))

  function apply(r) {
    if ((r?.logo_url || null) !== (row.value?.logo_url || null)) logoFailed.value = false
    row.value = r
  }
  async function load() {
    const { data, error: e } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle()
    if (e) { error.value = e.message; console.error('Gagal memuat app_settings:', e); return }
    error.value = ''; apply(data)
  }
  function subscribe() {
    if (channel) return
    channel = supabase.channel('app-settings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (p) => apply(p.eventType === 'DELETE' ? null : p.new))
      .subscribe()
  }
  function logoError() { logoFailed.value = true; console.error('Logo gagal dimuat, memakai logo default') }
  return { row, error, s, logo, music, apply, load, subscribe, logoError }
})
