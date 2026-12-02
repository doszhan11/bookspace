import { LANGS, useT, type Lang } from '../i18n'

export function LangSwitcher({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useT()
  return (
    <select
      aria-label={t('common.language')}
      className={`rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm ${className}`}
      value={lang}
      onChange={(e) => setLang(e.target.value as Lang)}
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.code.toUpperCase()}</option>
      ))}
    </select>
  )
}
