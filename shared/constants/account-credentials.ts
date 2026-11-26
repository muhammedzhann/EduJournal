export const MIN_ACCOUNT_PASSWORD_LENGTH = 6
const GMAIL_PATTERN = '[A-Za-z0-9]+(?:[.][A-Za-z0-9]+)*(?:[+][A-Za-z0-9]+(?:[.][A-Za-z0-9]+)*)?@[Gg][Mm][Aa][Ii][Ll][.][Cc][Oo][Mm]'
export const STUDENT_USERNAME_PATTERN = `(?:[A-Za-z]+@[0-9]+|${GMAIL_PATTERN})`
export const STUDENT_USERNAME_FORMAT_MESSAGE = 'Gmail мекенжайын немесе zhasik@17 үлгісіндегі логинді енгізіңіз.'

const studentUsernameRegex = new RegExp(`^${STUDENT_USERNAME_PATTERN}$`)
const gmailRegex = new RegExp(`^${GMAIL_PATTERN}$`)

export function isStudentUsername(username: string) {
  return studentUsernameRegex.test(username)
}

export function isGmailAddress(username: string) {
  return gmailRegex.test(username)
}

export function normalizeAccountLogin(username: string) {
  return isGmailAddress(username) ? username.toLowerCase() : username
}
