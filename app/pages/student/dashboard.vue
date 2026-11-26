<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'student', alias: ['/student'] })
</script>

<template>
  <DashboardsDashboardShell role="student">
    <StudentsStudentDashboard />
  </DashboardsDashboardShell>
</template>
