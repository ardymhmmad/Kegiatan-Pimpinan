<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
const auth = useAuth(), router = useRouter()
const email = ref(''), password = ref(''), err = ref(''), busy = ref(false)
async function submit() {
  err.value = ''; busy.value = true
  try { await auth.login(email.value.trim(), password.value); router.push('/admin') }
  catch (e) { err.value = e.message }
  finally { busy.value = false }
}
</script>
<template>
  <div class="flex min-h-screen items-center justify-center bg-blue-950 p-4">
    <div class="card w-full max-w-sm">
      <div class="mb-4 flex items-center gap-3">
        <img src="/logo-placeholder.svg" class="h-12 w-12" alt="Logo" />
        <div class="text-sm leading-tight"><b>BPKAD</b><br />Provinsi Kalimantan Selatan<div class="text-xs text-slate-500">Jadwal Kegiatan Pimpinan</div></div>
      </div>
      <div class="space-y-3">
        <div><label class="lbl">Email</label><input v-model="email" type="email" class="inp" autocomplete="username" @keyup.enter="submit" /></div>
        <div><label class="lbl">Password</label><input v-model="password" type="password" class="inp" autocomplete="current-password" @keyup.enter="submit" /></div>
        <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
        <button class="btn-p w-full" :disabled="busy" @click="submit">{{ busy ? 'Masuk…' : 'Masuk' }}</button>
      </div>
    </div>
  </div>
</template>
