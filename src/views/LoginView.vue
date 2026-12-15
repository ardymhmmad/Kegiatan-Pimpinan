<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/stores/auth'
import { useSettings } from '@/stores/settings'
import Icon from '@/components/Icon.vue'
const auth = useAuth(), router = useRouter(), settings = useSettings()
const email = ref(''), password = ref(''), err = ref(''), busy = ref(false), show = ref(false)
async function submit() {
  err.value = ''; busy.value = true
  try { await auth.login(email.value.trim(), password.value); router.push('/admin') }
  catch (e) { err.value = e.message }
  finally { busy.value = false }
}
</script>
<template>
  <div class="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-200 p-4">
    <div class="w-full max-w-[34rem] rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-100 sm:p-10">
      <img :src="settings.logo" class="mx-auto h-24 w-24 object-contain" alt="Logo instansi" @error="settings.logoError()" />
      <div class="mt-6 text-center text-sm font-semibold uppercase leading-snug text-slate-800 sm:text-base">{{ settings.s.institution_line_1 }}<br />{{ settings.s.institution_line_2 }}</div>
      <h1 class="mt-5 text-center text-xl font-extrabold uppercase text-navy sm:text-3xl">{{ settings.s.display_title }}</h1>
      <p class="mt-1 text-center text-slate-500">Portal Operator &amp; Staf Bidang</p>
      <hr class="my-6" />
      <div class="space-y-4">
        <div><label class="mb-1.5 block text-sm font-medium">Email / Nama Pengguna</label>
          <div class="relative"><span class="absolute left-3 top-3 text-slate-400"><Icon name="user" /></span><input v-model="email" class="inp !h-12 !pl-10" placeholder="operator@kalselprov.go.id" autocomplete="username" @keyup.enter="submit" /></div></div>
        <div><label class="mb-1.5 block text-sm font-medium">Kata Sandi</label>
          <div class="relative"><span class="absolute left-3 top-3 text-slate-400"><Icon name="lock" /></span>
            <input v-model="password" :type="show ? 'text' : 'password'" class="inp !h-12 !pl-10 !pr-11" autocomplete="current-password" @keyup.enter="submit" />
            <button type="button" class="absolute right-3 top-3 text-slate-400 hover:text-slate-600" :aria-label="show ? 'Sembunyikan' : 'Lihat'" @click="show = !show"><Icon :name="show ? 'eyeoff' : 'eye'" /></button></div></div>
        <p v-if="err" class="rounded bg-red-50 p-2 text-sm text-red-700">{{ err }}</p>
        <button class="btn-p w-full !h-14 !rounded-xl !text-lg" :disabled="busy" @click="submit">{{ busy ? 'Memproses…' : 'Masuk ke Sistem' }}</button>
        <p class="pt-1 text-center text-sm italic text-slate-500">Akses khusus Operator Utama (Superadmin) &amp; Staf Bidang</p>
      </div>
    </div>
  </div>
</template>
