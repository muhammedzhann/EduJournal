<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'teacher' })
</script>

<template>
  <DashboardsDashboardShell role="teacher">
    <GradebookGradeAuditHistory role="teacher" />
  </DashboardsDashboardShell>
</template>
