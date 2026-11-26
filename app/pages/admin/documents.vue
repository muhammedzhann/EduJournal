<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'admin' })
</script>

<template>
  <DashboardsDashboardShell role="admin">
    <AdministrationDocumentLibrary />
  </DashboardsDashboardShell>
</template>
