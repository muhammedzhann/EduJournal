<script setup lang="ts">
const { t } = useLocale()
defineProps<{ loading: boolean; errorMessage: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="loading" role="status" class="surface min-h-56 space-y-4 card-padding">
    <span class="sr-only">{{ t('Ақпарат жүктелуде…') }}</span>
    <div class="h-5 w-40 animate-pulse rounded bg-slate-100" aria-hidden="true" />
    <div v-for="row in 3" :key="row" class="h-7 animate-pulse rounded-lg bg-slate-100" aria-hidden="true" />
  </div>
  <div v-else-if="errorMessage" role="alert" class="surface grid min-h-56 place-items-center card-padding text-center">
    <div><p class="font-bold text-slate-800">{{ t('Ақпаратты жүктеу мүмкін болмады') }}</p><p class="mt-2 text-sm text-slate-500">{{ t(errorMessage) }}</p><button class="btn-secondary mt-4" @click="$emit('retry')">{{ t('Қайталап көру') }}</button></div>
  </div>
  <slot v-else />
</template>
