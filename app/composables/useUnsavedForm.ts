import { onBeforeRouteLeave } from 'vue-router'

export function useUnsavedForm(form: Record<string, string>, open: Ref<boolean>, saving: Ref<boolean>) {
  const { t } = useLocale()
  const initial = ref('')
  const dirty = computed(() => open.value && initial.value !== JSON.stringify(form))

  function capture() {
    initial.value = JSON.stringify(form)
  }

  function mayLeave() {
    return !saving.value && (!dirty.value || window.confirm(t('Сақталмаған өзгерістерді жоясыз ба?')))
  }

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (!dirty.value && !saving.value) return
    event.preventDefault()
    event.returnValue = true
  }

  onBeforeRouteLeave(mayLeave)
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

  return { dirty, capture, mayLeave }
}
