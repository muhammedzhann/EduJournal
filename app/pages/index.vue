<script setup lang="ts">
const { refresh, user } = useSession()

onMounted(async () => {
  const currentUser = await refresh()
  await navigateTo(currentUser ? `/${currentUser.role}/dashboard` : '/login')
})
</script>

<template>
  <main class="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">
    EduJournal жүктелуде…
  </main>
</template>
