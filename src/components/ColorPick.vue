<script setup>
import { validColor } from '@/lib/color'
defineProps({ modelValue: String, fallback: { type: String, default: '#0b2545' } })
const emit = defineEmits(['update:modelValue'])
const PRESETS = [['#0b2545', 'Biru Navy'], ['#b91c1c', 'Merah Marun'], ['#059669', 'Hijau'], ['#d97706', 'Oranye / Amber'], ['#7c3aed', 'Ungu'], ['#475569', 'Abu-abu']]
const same = (a, b) => (a || '').toLowerCase() === b
</script>
<template>
  <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
    <button v-for="[c, n] in PRESETS" :key="c" type="button" class="h-6 w-6 rounded-full ring-2 ring-offset-1 transition" :class="same(modelValue, c) ? 'ring-navy' : 'ring-transparent hover:ring-slate-300'" :style="{ background: c }" :title="n" :aria-label="n" @click="emit('update:modelValue', c)"></button>
    <label class="flex h-6 cursor-pointer items-center" title="Pilih warna bebas"><input type="color" class="h-6 w-7 cursor-pointer border-0 bg-transparent p-0" :value="validColor(modelValue) ? modelValue : fallback" @input="emit('update:modelValue', $event.target.value)" /></label>
    <button v-if="modelValue" type="button" class="text-xs text-slate-500 hover:underline" @click="emit('update:modelValue', '')">Reset</button>
  </div>
</template>
