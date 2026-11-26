export const assessmentDocumentAccept = '.doc,.docx,.pdf'
export const assessmentDocumentLimit = 8 * 1024 * 1024

export function assessmentRequest(body: object, document: File | null) {
  return document ? documentUpload(body, document, 'assessment') : body
}

export function documentUpload(body: object, document: File, field = 'metadata') {
  if (!/\.(doc|docx|pdf)$/i.test(document.name)) throw new Error('Тек DOC, DOCX немесе PDF файлын жүктеңіз.')
  if (document.size > assessmentDocumentLimit) throw new Error('Файл көлемі 8 МБ-тан аспауы керек.')
  const payload = new FormData()
  payload.set(field, JSON.stringify(body))
  payload.set('document', document)
  return payload
}
