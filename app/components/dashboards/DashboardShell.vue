<script setup lang="ts">
import { Check, X } from '@lucide/vue'
import { workspaceNavigation } from '~/utils/workspace-navigation'

const props = defineProps<{
  role: 'student' | 'teacher' | 'admin'
}>()

const route = useRoute()
const { user } = useSession()
const { message: toastMessage } = useToast()
const { t } = useLocale()
const mobileMenuOpen = ref(false)
const mobileMenu = ref<HTMLDialogElement | null>(null)
const sidebarOpen = useState('workspace-sidebar-open', () => true)
const navItems = computed(() => workspaceNavigation[props.role])
function openMobileMenu() {
  if (!mobileMenu.value || mobileMenu.value.open) return
  mobileMenu.value.showModal()
  mobileMenuOpen.value = true
}

function closeMobileMenu() {
  mobileMenu.value?.close()
  mobileMenuOpen.value = false
}

function handleMobileNavigation(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('a')) closeMobileMenu()
}

function toggleNavigationMenu() {
  if (window.matchMedia('(min-width: 1024px)').matches) {
    sidebarOpen.value = !sidebarOpen.value
  } else {
    if (mobileMenuOpen.value) closeMobileMenu()
    else openMobileMenu()
  }
}

</script>

<template>
  <div class="min-h-screen bg-[#f5f7fb] text-slate-800">
    <div v-if="!user" role="status" class="grid min-h-screen place-items-center text-sm text-slate-500">{{ t('Жүйеге қосылуда…') }}</div>
    <div v-else class="min-h-screen lg:grid" :class="sidebarOpen ? 'lg:grid-cols-[244px_1fr]' : 'lg:grid-cols-1'">
      <AppSidebar v-if="sidebarOpen" class="!fixed inset-y-0 left-0 z-30 hidden w-[244px] lg:flex" :user="user" :current-path="route.path" />
      <div class="min-w-0" :class="{ 'lg:col-start-2': sidebarOpen }">
        <AppHeader :user="user" @toggle-menu="toggleNavigationMenu" />
        <nav class="flex gap-2 overflow-x-auto border-b border-slate-200/80 bg-white px-4 py-2.5 lg:hidden">
          <NuxtLink
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="nav-item shrink-0 rounded-lg px-3 py-2"
            :class="route.path === item.path ? 'bg-blue-50 text-blue-700' : 'text-slate-500'"
          >{{ t(item.label) }}</NuxtLink>
        </nav>
        <dialog
          ref="mobileMenu"
          :aria-label="t('Жұмыс кеңістігі')"
          class="fixed inset-y-0 left-0 right-auto m-0 h-[100dvh] max-h-none w-[min(18rem,90vw)] max-w-none overflow-auto bg-white p-0 backdrop:bg-slate-950/40"
          @cancel.prevent="closeMobileMenu"
          @click.self="closeMobileMenu"
        >
          <div class="relative h-full">
            <button type="button" class="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" :aria-label="t('Жабу')" @click="closeMobileMenu"><X :size="19" /></button>
            <AppSidebar class="h-full w-full" :user="user" :current-path="route.path" @click="handleMobileNavigation" />
          </div>
        </dialog>
        <main class="mx-auto max-w-[1440px] px-4 pb-6 pt-3 md:px-7 md:pb-7 md:pt-4">
          <slot />
        </main>
      </div>
    </div>
    <Transition name="fade">
      <div v-if="toastMessage" role="status" class="fixed bottom-5 right-5 z-[60] flex max-w-sm items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
        <Check :size="15" class="text-emerald-400" /> {{ toastMessage }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .fade-enter-active, .fade-leave-active { transition: opacity .16s ease, transform .16s ease; }
  .fade-enter-from, .fade-leave-to { opacity: 0; transform: translateY(6px); }
}
</style>
