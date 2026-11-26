<script setup lang="ts">
import { brandMark, brandName } from '#shared/constants/brand'

const { locale, loadBrowserLocale } = useLocale()
useHead(() => ({
  title: brandName,
  link: [{ rel: 'icon', type: 'image/png', href: brandMark }],
  htmlAttrs: { lang: locale.value }
}))
onMounted(loadBrowserLocale)
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtPage />
  </div>
</template>
