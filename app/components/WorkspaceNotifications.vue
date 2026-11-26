<script setup lang="ts">
import { Bell, CalendarDays, Check, CircleAlert, FileText, Info, X } from '@lucide/vue'
import type { UserRole } from '#shared/types/authentication'
import type { NotificationFeedItem, NotificationKind, UpcomingExamination } from '#shared/types/notifications'
import { calendarDate } from '~/utils/calendar-dates'
import { apiFetch } from '~/utils/dashboard-api'

type NotificationFeed = { items: NotificationFeedItem[]; unread: number }

const props = defineProps<{ role: UserRole }>()
const { t, locale } = useLocale()
const dialog = useTemplateRef('dialog')
const titleId = useId()
const panelId = useId()
const opened = ref(false)
const feed = shallowRef<NotificationFeed>({ items: [], unread: 0 })
const exams = ref<UpcomingExamination[]>([])
const feedLoading = ref(false)
const examsLoading = ref(false)
const feedError = ref(false)
const examsError = ref(false)
const saveError = ref(false)
const saving = ref(false)

const examPath = computed(() => `/${props.role}/examinations`)
const dateTime = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Almaty' }))
const examDate = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))

const personal: Record<NotificationKind, { title: string; path: string }> = {
  grade_added: { title: 'Жаңа баға', path: '/student/grades' },
  grade_changed: { title: 'Баға өзгертілді', path: '/student/grades' },
  grade_removed: { title: 'Баға өшірілді', path: '/student/grades' },
  assessment_added: { title: 'Жаңа тапсырма', path: '/student/assignments' },
  schedule_changed: { title: 'Сабақ кестесі өзгертілді', path: '/student/schedule' },
  group_changed: { title: 'Оқу тобы өзгертілді', path: '/settings' }
}
const items = computed(() => feed.value.items.map((item) => ({
  ...item,
  displayTitle: item.kind === 'announcement' ? item.title : t(personal[item.kind].title),
  path: item.kind === 'announcement' ? '/announcements' : personal[item.kind].path
})))

async function refreshFeed() {
  if (feedLoading.value || saving.value) return
  feedLoading.value = true
  feedError.value = false
  try {
    feed.value = await apiFetch<NotificationFeed>('/api/notifications/feed')
  } catch {
    feedError.value = true
  } finally {
    feedLoading.value = false
  }
}

async function refreshExams() {
  if (examsLoading.value) return
  examsLoading.value = true
  examsError.value = false
  try {
    exams.value = (await apiFetch<{ items: UpcomingExamination[] }>('/api/announcements/upcoming-exams')).items
  } catch {
    examsError.value = true
  } finally {
    examsLoading.value = false
  }
}

function toggle() {
  const panel = dialog.value
  if (!panel) return
  if (panel.open) {
    panel.close()
    return
  }
  panel.showModal()
  opened.value = true
  void refreshFeed()
  void refreshExams()
}

async function markRead(item?: NotificationFeedItem) {
  if (saving.value || feedLoading.value) return
  saving.value = true
  saveError.value = false
  try {
    await apiFetch('/api/notifications/read', {
      method: 'PATCH',
      body: item ? { source: item.source, id: item.id } : { source: 'all' }
    })
  } catch {
    saveError.value = true
  } finally {
    saving.value = false
    await refreshFeed()
  }
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void refreshFeed()
  timer = setInterval(() => {
    if (!document.hidden) void refreshFeed()
  }, 60000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <button
    class="toolbar-button relative shrink-0 !text-slate-700"
    type="button"
    :aria-label="`${t('Хабарландырулар')} (${feed.unread})`"
    :title="t('Хабарландырулар')"
    aria-haspopup="dialog"
    :aria-controls="panelId"
    :aria-expanded="opened"
    @click="toggle"
  >
    <Bell :size="20" aria-hidden="true" />
    <span
      v-if="feed.unread"
      class="absolute -right-0.5 -top-0.5 grid min-h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-xs font-bold leading-none text-white ring-2 ring-white"
      aria-hidden="true"
    >{{ feed.unread > 99 ? '99+' : feed.unread }}</span>
  </button>

  <dialog
    :id="panelId"
    ref="dialog"
    class="workspace-dialog notification-panel"
    :aria-labelledby="titleId"
    @close="opened = false"
    @click.self="dialog?.close()"
  >
    <div class="min-w-0">
      <div class="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <h2 :id="titleId" class="card-title mr-auto text-slate-900">{{ t('Хабарландырулар') }}</h2>
        <button
          v-if="feed.unread"
          type="button"
          class="control-text rounded-lg px-2 py-2 text-blue-700 hover:bg-blue-50"
          :disabled="saving || feedLoading"
          @click="markRead()"
        >{{ t('Барлығын оқылды деп белгілеу') }}</button>
        <button autofocus type="button" class="toolbar-button" :aria-label="t('Жабу')" @click="dialog?.close()">
          <X :size="18" aria-hidden="true" />
        </button>
      </div>

      <section class="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="flex items-center gap-2 font-semibold text-slate-900">
            <CalendarDays :size="17" class="text-blue-700" aria-hidden="true" /> {{ t('Алдағы емтихандар') }}
          </h3>
          <NuxtLink :to="examPath" class="text-xs font-semibold text-blue-700 hover:underline" @click="dialog?.close()">
            {{ t('Емтихан кестесі') }}
          </NuxtLink>
        </div>
        <p v-if="examsError" role="alert" class="mt-2 text-xs text-rose-800">{{ t('Ақпаратты жүктеу мүмкін болмады') }}</p>
        <p v-else-if="examsLoading && !exams.length" role="status" class="mt-2 text-xs text-slate-600">{{ t('Ақпарат жүктелуде…') }}</p>
        <p v-else-if="!exams.length" class="mt-2 text-xs text-slate-600">{{ t('Алдағы емтихандар жоқ.') }}</p>
        <ul v-else class="mt-2 space-y-2">
          <li v-for="exam in exams" :key="exam.id" class="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
            <p class="break-words text-xs font-semibold text-slate-900">
              {{ exam.subject_name }}<template v-if="role !== 'student'"> · {{ exam.group_name }}</template>
            </p>
            <p class="mt-0.5 text-xs text-slate-600">
              <time :datetime="`${exam.exam_date}T${exam.start_time}`">{{ examDate.format(calendarDate(exam.exam_date)) }} · {{ exam.start_time }}</time> · {{ exam.classroom }}
            </p>
          </li>
        </ul>
      </section>

      <p v-if="feedError || saveError" role="alert" class="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-800">
        {{ t('Әрекетті орындау мүмкін болмады') }}
      </p>
      <p v-else-if="feedLoading && !items.length" role="status" class="px-4 py-4 text-sm text-slate-600">{{ t('Ақпарат жүктелуде…') }}</p>
      <p v-else-if="!items.length" class="px-4 py-4 text-sm text-slate-600">{{ t('Хабарландырулар жоқ') }}</p>

      <ul v-if="items.length" class="divide-y divide-slate-200">
        <li
          v-for="item in items"
          :key="`${item.source}:${item.id}`"
          class="flex items-start gap-3 px-4 py-3"
          :class="{ 'bg-blue-50/70': !item.read_at }"
        >
          <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg" :class="item.important ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-700'">
            <component :is="item.important ? CircleAlert : item.source === 'announcement' ? FileText : Info" :size="16" aria-hidden="true" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="break-words text-sm font-semibold text-slate-900">
              {{ item.displayTitle }}
              <span v-if="item.important" class="ml-1 inline-flex rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">{{ t('Маңызды') }}</span>
            </p>
            <p v-if="item.message" class="mt-1 line-clamp-2 break-words text-sm text-slate-600">{{ item.message }}</p>
            <div class="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
              <time :datetime="item.created_at" class="text-slate-500">{{ dateTime.format(new Date(item.created_at)) }}</time>
              <NuxtLink :to="item.path" class="font-semibold text-blue-700 hover:underline" @click="dialog?.close()">
                {{ t('Ашу') }}
              </NuxtLink>
            </div>
          </div>
          <button
            v-if="!item.read_at"
            type="button"
            class="toolbar-button shrink-0"
            :aria-label="t('Оқылды деп белгілеу')"
            :title="t('Оқылды деп белгілеу')"
            :disabled="saving || feedLoading"
            @click="markRead(item)"
          >
            <Check :size="17" aria-hidden="true" />
          </button>
        </li>
      </ul>

    </div>
  </dialog>
</template>

<style scoped>
.notification-panel {
  position: fixed;
  inset: 3.5rem 0.75rem auto auto;
  margin: 0;
  width: min(27rem, calc(100% - 1.5rem));
  max-height: min(36rem, calc(100dvh - 4.25rem));
  padding: 0;
  overflow: auto;
  border-radius: 16px;
  box-shadow: 0 14px 40px rgb(15 23 42 / 16%);
}

.notification-panel::backdrop { background: transparent; }

@media (min-width: 768px) {
  .notification-panel { right: 2rem; }
}
</style>
