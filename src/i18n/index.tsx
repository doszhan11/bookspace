import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { en, type TranslationKey } from './en'
import { ru } from './ru'
import { kk } from './kk'

export type Lang = 'en' | 'ru' | 'kk'
export const LANGS: { code: Lang; label: string; locale: string }[] = [
  { code: 'kk', label: 'Қазақша', locale: 'kk-KZ' },
  { code: 'ru', label: 'Русский', locale: 'ru-RU' },
  { code: 'en', label: 'English', locale: 'en-US' },
]

const DICTS: Record<Lang, Record<TranslationKey, string>> = { en, ru, kk }
const STORAGE_KEY = 'bookspace.lang'

function detectLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'en' || saved === 'ru' || saved === 'kk') return saved
  const nav = (navigator.language || 'en').toLowerCase()
  if (nav.startsWith('kk')) return 'kk'
  if (nav.startsWith('ru')) return 'ru'
  return 'en'
}

type Vars = Record<string, string | number>
export type TFunction = (key: TranslationKey, vars?: Vars) => string

interface I18nState {
  lang: Lang
  locale: string
  setLang: (l: Lang) => void
  t: TFunction
}

const I18nContext = createContext<I18nState | undefined>(undefined)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(STORAGE_KEY, l)
    setLangState(l)
    document.documentElement.lang = l
  }, [])

  const t = useCallback<TFunction>(
    (key, vars) => {
      let text = DICTS[lang][key] ?? en[key] ?? key
      if (vars) {
        for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v))
      }
      return text
    },
    [lang],
  )

  const value = useMemo(
    () => ({ lang, locale: LANGS.find((l) => l.code === lang)?.locale ?? 'en-US', setLang, t }),
    [lang, setLang, t],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useT() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useT must be used inside I18nProvider')
  return ctx
}
