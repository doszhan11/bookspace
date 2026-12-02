import { useT, type TFunction } from '../i18n'

// Kazakh month abbreviations are missing in some browsers, so dates stay numeric there.
export function formatDate(iso: string, locale = 'en-US'): string {
  const d = new Date(iso)
  if (locale.startsWith('kk')) return d.toLocaleDateString('ru-RU', { year: 'numeric', month: '2-digit', day: '2-digit' })
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatDateTime(iso: string, locale = 'en-US'): string {
  const d = new Date(iso)
  const dateLocale = locale.startsWith('kk') ? 'ru-RU' : locale
  return d.toLocaleString(dateLocale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function timeAgo(iso: string, t: TFunction, locale = 'en-US'): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return t('time.justNow')
  if (diff < 3600) return t('time.minutes', { n: Math.floor(diff / 60) })
  if (diff < 86400) return t('time.hours', { n: Math.floor(diff / 3600) })
  if (diff < 86400 * 7) return t('time.days', { n: Math.floor(diff / 86400) })
  return formatDate(iso, locale)
}

export function displayName(p: { display_name?: string | null; username?: string } | null | undefined): string {
  if (!p) return 'Unknown'
  return p.display_name?.trim() || p.username || 'Unknown'
}

/** Locale-aware formatting helpers bound to the current interface language. */
export function useFormat() {
  const { t, locale } = useT()
  return {
    date: (iso: string) => formatDate(iso, locale),
    dateTime: (iso: string) => formatDateTime(iso, locale),
    ago: (iso: string) => timeAgo(iso, t, locale),
  }
}
