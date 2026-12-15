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
  <div class="flex min-h-screen items-center justify-center bg-white px-6 py-10">
    <div class="w-full max-w-sm">
      <img src="/logo-placeholder.svg" class="h-14 w-14" alt="Logo" />
      <h1 class="mt-5 text-xl font-semibold">Jadwal Kegiatan Pimpinan</h1>
      <p class="text-sm text-slate-500">BPKAD Provinsi Kalimantan Selatan</p>
      <div class="mt-8 space-y-4">
        <div><label class="lbl">Email</label><input v-model="email" type="email" class="inp" placeholder="nama@kalselprov.go.id" autocomplete="username" @keyup.enter="submit" /></div>
        <div><label class="lbl">Kata sandi</label>
          <div class="relative"><input v-model="password" :type="show ? 'text' : 'password'" class="inp pr-20" autocomplete="current-password" @keyup.enter="submit" />
            <button type="button" class="absolute right-3 top-2.5 text-xs text-slate-500" @click="show = !show">{{ show ? 'Sembunyikan' : 'Lihat' }}</button></div></div>
        <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
        <button class="btn-p w-full !py-2.5" :disabled="busy" @click="submit">{{ busy ? 'Memproses…' : 'Masuk' }}</button>
      </div>
      <p class="mt-6 text-xs text-slate-400">Khusus Superadmin dan Staff Bidang.</p>
    </div>
  </div>
</template>
