<script setup lang="ts">
import { brandMark, brandName } from '#shared/constants/brand'

defineProps<{ large?: boolean; inverted?: boolean }>()
</script>

<template>
  <span class="inline-flex items-center gap-3">
    <img
      :src="brandMark"
      alt=""
      :width="large ? 56 : 42"
      :height="large ? 56 : 42"
      class="shrink-0"
    >
    <span
      class="font-extrabold leading-none tracking-[-.05em]"
      :class="[large ? 'text-[32px]' : 'text-[22px]', inverted ? 'text-white' : 'text-slate-900']"
    >{{ brandName }}</span>
  </span>
</template>
