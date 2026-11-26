import { saveExamination } from '../../../services/academic/examinations'

export default defineEventHandler((event) => saveExamination(event, true))
