export function useToast() {
  const message = useState<string | null>('toast-message', () => null)
  let timeout: ReturnType<typeof setTimeout> | undefined

  function show(text: string) {
    message.value = text
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => {
      message.value = null
    }, 3200)
  }

  return { message, show }
}
