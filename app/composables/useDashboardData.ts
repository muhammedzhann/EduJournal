import { getErrorMessage, type DashboardRow } from '~/utils/dashboard-api'

export function useDashboardData(fetchData: () => Promise<DashboardRow>) {
  const data = shallowRef<DashboardRow>({})
  const loading = ref(true)
  const errorMessage = ref('')
  let latestRequest = 0

  function rows(key = 'items'): DashboardRow[] {
    const value = data.value[key]
    return Array.isArray(value) ? value as DashboardRow[] : []
  }

  async function loadPage() {
    const request = ++latestRequest
    loading.value = true
    errorMessage.value = ''
    try {
      const result = await fetchData()
      if (request === latestRequest) data.value = result
    } catch (error) {
      if (request === latestRequest) {
        errorMessage.value = getErrorMessage(error, 'Ақпаратты жүктеу мүмкін болмады')
      }
    } finally {
      if (request === latestRequest) loading.value = false
    }
  }

  onMounted(loadPage)
  onScopeDispose(() => latestRequest++)

  return { data, rows, loading, errorMessage, loadPage }
}
