import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useAuth } from './stores/auth'
import './style.css'

async function start() {
  const app = createApp(App)
  app.use(createPinia())
  await useAuth().init() // sesi harus siap sebelum router menjalankan guard
  app.use(router).mount('#app')
}
start()
