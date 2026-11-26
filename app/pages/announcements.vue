<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'authenticated' })
const { user } = useSession()
</script>

<template>
  <DashboardsDashboardShell v-if="user" :role="user.role">
    <AnnouncementsAnnouncementBoard :role="user.role" />
  </DashboardsDashboardShell>
</template>
