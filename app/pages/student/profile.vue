<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'student' })
await navigateTo('/settings', { replace: true })
</script>

<template>
  <div />
</template>
