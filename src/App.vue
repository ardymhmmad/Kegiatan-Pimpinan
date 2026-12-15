<script setup>
import { onMounted } from 'vue'
import { useSettings } from '@/stores/settings'
const settings = useSettings()
onMounted(() => settings.subscribe()) // logo & teks tersinkron realtime di semua halaman (login, admin, display)
</script>
<template><RouterView /></template>
