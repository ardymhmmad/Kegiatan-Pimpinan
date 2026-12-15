<script setup>
defineProps({ title: String })
defineEmits(['close'])
</script>
<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" @mousedown.self="$emit('close')">
    <div class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl">
      <div class="flex items-center justify-between border-b px-5 py-3">
        <h3 class="font-semibold text-navy">{{ title }}</h3>
        <button class="text-2xl leading-none text-slate-400 hover:text-slate-700" @click="$emit('close')">×</button>
      </div>
      <div class="p-5"><slot /></div>
    </div>
  </div>
</template>
