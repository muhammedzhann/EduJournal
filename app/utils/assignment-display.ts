import { text } from '~/utils/dashboard-api'

export const assignmentTypeLabels = {
  quiz: 'Тест',
  homework: 'Практикалық жұмыс',
  exam: 'Емтихан',
  project: 'Жоба',
  participation: 'Белсенділік'
}

export function formatAssessmentTitle(title: unknown) {
  return text(title).replace(/^\d+-сабақ\s*·\s*/, '')
}
