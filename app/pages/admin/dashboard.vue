<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'admin', alias: ['/admin'] })
</script>

<template>
  <DashboardsDashboardShell role="admin">
    <DashboardsAcademicOverview role="admin" />
  </DashboardsDashboardShell>
</template>
