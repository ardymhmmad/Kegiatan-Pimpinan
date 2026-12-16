<script setup>
import { ref } from 'vue'
const emit = defineEmits(['pick'])
const staf = ref('')
const presets = ['Kabid berhadir', 'Sekretaris berhadir', 'Kepala Badan berhadir', 'Kasubbag berhadir', 'Dinas Luar']
const stafText = () => `Staf a.n. ${staf.value.trim() || '[Nama Staf]'} berhadir`
</script>
<template>
  <div class="flex flex-wrap items-center gap-1.5">
    <button v-for="p in presets" :key="p" type="button" class="btn !px-2 !py-1 !text-xs" @click="emit('pick', p)">{{ p }}</button>
    <input v-model="staf" class="inp !w-36 !py-1 !text-xs" placeholder="Nama staf…" />
    <button type="button" class="btn !px-2 !py-1 !text-xs" @click="emit('pick', stafText())">Staf a.n. … berhadir</button>
  </div>
</template>
