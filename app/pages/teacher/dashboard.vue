<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'teacher', alias: ['/teacher'] })
</script>

<template>
  <DashboardsDashboardShell role="teacher">
    <DashboardsAcademicOverview role="teacher" />
  </DashboardsDashboardShell>
</template>
