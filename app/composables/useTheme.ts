const STORAGE_KEY = 'edujournal-theme'

export function useTheme() {
  const isDark = useState('edujournal-dark-theme', () => false)

  function applyTheme(dark: boolean) {
    isDark.value = dark
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
  }

  onMounted(() => {
    applyTheme(localStorage.getItem(STORAGE_KEY) === 'dark')
  })

  return {
    isDark,
    toggleTheme: () => applyTheme(!isDark.value)
  }
}
