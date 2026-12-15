<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/stores/auth'
import QuickFill from '@/components/QuickFill.vue'
import ScheduleManager from '@/components/ScheduleManager.vue'
import DivisionManager from '@/components/DivisionManager.vue'
import UserManager from '@/components/UserManager.vue'

const auth = useAuth(), router = useRouter()
const divisions = ref([]), selected = ref(''), tab = ref('jadwal'), err = ref(''), ok = ref('')
const status = ref({ status_description: '', status_note: '' })
const current = computed(() => divisions.value.find((d) => d.id === selected.value) || null)

function syncStatus() { status.value = { status_description: current.value?.status_description || '', status_note: current.value?.status_note || '' } }
async function loadDivisions() {
  const { data, error } = await supabase.from('divisions').select('*').order('name')
  if (error) { err.value = error.message; return }
  divisions.value = data
  if (!auth.isSuper) selected.value = auth.profile?.division_id || ''
  else if (selected.value && !data.find((d) => d.id === selected.value)) selected.value = ''
  syncStatus()
}
async function saveStatus() {
  err.value = ''; ok.value = ''
  const { data, error } = await supabase.from('divisions').update({
    status_description: status.value.status_description.trim(), status_note: status.value.status_note.trim() || null,
  }).eq('id', selected.value).select('id')
  if (error) { err.value = error.message; return }
  if (!data?.length) { err.value = 'Status tidak tersimpan (cek hak akses bidang).'; return }
  ok.value = 'Status pimpinan tersimpan & tampil di layar.'; await loadDivisions()
}
async function logout() { await auth.logout(); router.push('/login') }
watch(selected, syncStatus)
onMounted(() => { if (auth.profile) loadDivisions() })
watch(() => auth.profile, (p) => { if (p) loadDivisions() })
</script>
<template>
  <div class="min-h-screen bg-slate-100">
    <header class="flex items-center justify-between bg-blue-900 px-4 py-3 text-white">
      <div>
        <div class="font-bold">Jadwal Kegiatan Pimpinan — BPKAD Prov. Kalimantan Selatan</div>
        <div class="text-xs text-blue-200">{{ auth.profile?.full_name }} · {{ auth.isSuper ? 'Superadmin' : 'Staff Bidang' }}</div>
      </div>
      <button class="btn !text-slate-800" @click="logout">Keluar</button>
    </header>
    <main class="mx-auto max-w-6xl space-y-4 p-4">
      <p v-if="auth.profileError" class="rounded bg-red-50 p-3 text-sm text-red-700">Profil gagal dimuat: {{ auth.profileError }}</p>
      <p v-if="err" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ err }}</p>
      <p v-if="ok" class="rounded bg-green-50 p-3 text-sm text-green-700">{{ ok }}</p>

      <section class="card">
        <div class="flex flex-wrap items-end gap-3">
          <div class="min-w-64">
            <label class="lbl">Bidang</label>
            <select v-if="auth.isSuper" v-model="selected" class="inp">
              <option value="">Semua Bidang (Superadmin Mode)</option>
              <option v-for="d in divisions" :key="d.id" :value="d.id">{{ d.name }}</option>
            </select>
            <div v-else class="inp bg-slate-100">{{ current?.name || 'Akun belum dikaitkan dengan bidang — hubungi Superadmin' }}</div>
          </div>
          <a v-if="current" :href="'/display/' + current.slug" target="_blank" class="btn">Buka layar display ↗</a>
        </div>
        <div v-if="current" class="mt-4 grid gap-4 md:grid-cols-2">
          <div class="text-sm"><div class="lbl">Pimpinan</div><b>{{ current.leader_name }}</b><div class="text-slate-500">{{ current.leader_position }}</div></div>
          <div class="space-y-2">
            <label class="lbl">Status kehadiran pimpinan (badge besar di layar)</label>
            <input v-model="status.status_description" class="inp" placeholder="mis. Kabid berhadir" />
            <QuickFill @pick="(v) => (status.status_description = v)" />
            <input v-model="status.status_note" class="inp" placeholder="Catatan (opsional)" />
            <button class="btn-p" @click="saveStatus">Simpan status</button>
          </div>
        </div>
        <p v-else class="mt-3 text-sm text-slate-500">Pilih satu bidang untuk mengubah status kehadiran pimpinan.</p>
      </section>

      <nav class="flex gap-2">
        <button class="btn" :class="tab === 'jadwal' && '!bg-blue-700 !text-white'" @click="tab = 'jadwal'">Jadwal</button>
        <template v-if="auth.isSuper">
          <button class="btn" :class="tab === 'bidang' && '!bg-blue-700 !text-white'" @click="tab = 'bidang'">Master Bidang</button>
          <button class="btn" :class="tab === 'akun' && '!bg-blue-700 !text-white'" @click="tab = 'akun'">Akun Staf</button>
        </template>
      </nav>
      <ScheduleManager v-if="tab === 'jadwal'" :divisions="divisions" :division-id="selected" />
      <DivisionManager v-else-if="tab === 'bidang'" :divisions="divisions" @changed="loadDivisions" />
      <UserManager v-else-if="tab === 'akun'" :divisions="divisions" />
    </main>
  </div>
</template>
