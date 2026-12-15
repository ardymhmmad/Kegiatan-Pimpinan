<script setup>
defineProps({ title: String })
defineEmits(['close'])
</script>
<template>
  <div class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" @mousedown.self="$emit('close')">
    <div class="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white sm:max-w-lg sm:rounded-xl">
      <div class="sticky top-0 flex items-center justify-between border-b bg-white px-4 py-3">
        <h3 class="font-semibold">{{ title }}</h3>
        <button class="px-2 text-2xl leading-none text-slate-400 hover:text-slate-700" aria-label="Tutup" @click="$emit('close')">×</button>
      </div>
      <div class="p-4"><slot /></div>
    </div>
  </div>
</template>
