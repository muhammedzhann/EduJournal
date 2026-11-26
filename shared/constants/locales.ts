export const appLocales = ['kk', 'ru', 'en'] as const
export type AppLocale = typeof appLocales[number]

export function isAppLocale(value: string | null): value is AppLocale {
  return appLocales.some((locale) => locale === value)
}
