import { z } from 'zod'
import { isGmailAddress, MIN_ACCOUNT_PASSWORD_LENGTH, normalizeAccountLogin } from '#shared/constants/account-credentials'

export const accountUsernameSchema = z.string().trim().min(3).max(50)
  .refine((username) => !/@gmail[.]com$/i.test(username) || isGmailAddress(username), 'Gmail мекенжайы қате.')
  .transform(normalizeAccountLogin)

export const accountPasswordSchema = z.string().min(MIN_ACCOUNT_PASSWORD_LENGTH).max(72).refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  'Құпиясөз 72 байттан аспауы керек.'
)
