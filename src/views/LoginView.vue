<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
const auth = useAuth(), router = useRouter()
const email = ref(''), password = ref(''), err = ref(''), busy = ref(false), show = ref(false)
async function submit() {
  err.value = ''; busy.value = true
  try { await auth.login(email.value.trim(), password.value); router.push('/admin') }
  catch (e) { err.value = e.message }
  finally { busy.value = false }
}
</script>
<template>
  <div class="bg-geo flex min-h-screen items-center justify-center p-4">
    <div class="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl ring-1 ring-slate-100">
      <img src="/logo-placeholder.svg" class="mx-auto h-24 w-24" alt="Logo Provinsi Kalimantan Selatan" />
      <div class="mt-4 text-center text-sm font-semibold uppercase leading-snug text-slate-900">Pemerintah Provinsi Kalimantan Selatan<br />Badan Pengelola Keuangan dan Aset Daerah (BPKAD)</div>
      <h1 class="mt-4 text-center text-2xl font-extrabold uppercase text-navy">Sistem Jadwal Kegiatan Pimpinan</h1>
      <p class="text-center text-sm text-slate-500">Portal Operator &amp; Staf Bidang</p>
      <hr class="my-5" />
      <div class="space-y-4">
        <div><label class="lbl !text-sm !text-slate-800">Email / Nama Pengguna</label>
          <div class="relative"><span class="absolute left-3 top-2.5 text-slate-400">✉</span><input v-model="email" class="inp !pl-9" placeholder="operator@kalselprov.go.id" autocomplete="username" @keyup.enter="submit" /></div></div>
        <div><label class="lbl !text-sm !text-slate-800">Kata Sandi</label>
          <div class="relative"><span class="absolute left-3 top-2.5 text-slate-400">🔒</span><input v-model="password" :type="show ? 'text' : 'password'" class="inp !pl-9 !pr-10" autocomplete="current-password" @keyup.enter="submit" />
            <button type="button" class="absolute right-3 top-2 text-slate-400" @click="show = !show">{{ show ? '🙈' : '👁' }}</button></div></div>
        <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
        <button class="btn-p w-full !py-3 !text-base" :disabled="busy" @click="submit">{{ busy ? 'Memproses…' : 'Masuk ke Sistem' }}</button>
        <p class="text-center text-xs italic text-slate-500">Akses khusus Operator Utama (Superadmin) &amp; Staf Bidang</p>
      </div>
    </div>
  </div>
</template>
