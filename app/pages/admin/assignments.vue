<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'admin' })
</script>

<template>
  <DashboardsDashboardShell role="admin">
    <AdministrationAdminResource resource="assignments" title="Бекітулер" />
  </DashboardsDashboardShell>
</template>
