<script setup lang="ts">
import { apiFetch, type DashboardRow } from '~/utils/dashboard-api'

definePageMeta({ middleware: 'workspace-access', workspaceRole: 'student' })
const { rows, loading, errorMessage, loadPage } = useDashboardData(() => apiFetch<DashboardRow>('/api/student/grades'))
</script>

<template>
  <DashboardsDashboardShell role="student">
    <AssignmentsAssignmentList role="student" :items="rows()" :loading="loading" :error-message="errorMessage" @retry="loadPage" />
  </DashboardsDashboardShell>
</template>
