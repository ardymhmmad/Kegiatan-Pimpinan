import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase } from '@/lib/supabase'

export const useAuth = defineStore('auth', () => {
  const session = ref(null), profile = ref(null), profileError = ref('')
  const isSuper = computed(() => profile.value?.role === 'superadmin')

  async function loadProfile() {
    profileError.value = ''
    if (!session.value) { profile.value = null; return }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', session.value.user.id).maybeSingle()
    if (error) { profileError.value = error.message; throw error }
    if (!data) { profileError.value = 'Profil akun tidak ditemukan.'; profile.value = null; return }
    profile.value = data
  }
  async function init() {
    const { data } = await supabase.auth.getSession()
    session.value = data.session
    try { await loadProfile() } catch (e) { console.error(e) } // error tetap tampil via profileError
    supabase.auth.onAuthStateChange((_ev, s) => {
      session.value = s
      setTimeout(() => loadProfile().catch(console.error), 0) // hindari memanggil supabase di dalam callback
    })
  }
  async function login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    session.value = data.session
    await loadProfile()
  }
  async function logout() { await supabase.auth.signOut(); session.value = null; profile.value = null }
  return { session, profile, profileError, isSuper, init, login, logout }
})
