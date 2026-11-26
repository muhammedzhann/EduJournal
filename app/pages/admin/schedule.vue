<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'admin' })
</script>

<template>
  <DashboardsDashboardShell role="admin">
    <AdministrationAdminResource resource="schedule" title="Сабақ кестесі" />
  </DashboardsDashboardShell>
</template>
