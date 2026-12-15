import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAuth } from './stores/auth'
import { useSettings } from './stores/settings'
import './style.css'

async function start() {
  const app = createApp(App)
  app.use(createPinia())
  await Promise.all([useAuth().init(), useSettings().load()]) // sesi & pengaturan siap sebelum render
  app.use(router).mount('#app')
}
start()
