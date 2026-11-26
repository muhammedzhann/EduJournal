<script setup lang="ts">
definePageMeta({ middleware: 'workspace-access', workspaceRole: 'student' })
</script>

<template>
  <DashboardsDashboardShell role="student">
    <StudentsStudentGrades />
  </DashboardsDashboardShell>
</template>
