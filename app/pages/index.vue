<script setup lang="ts">
const { refresh } = useSession()
const { t } = useLocale()

onMounted(async () => {
  const currentUser = await refresh()
  await navigateTo(currentUser ? `/${currentUser.role}/dashboard` : '/login')
})
</script>

<template>
  <main class="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">
    <div class="grid justify-items-center gap-4">
      <AppBrand />
      <p role="status">{{ t('Жүктелуде…') }}</p>
    </div>
  </main>
</template>
