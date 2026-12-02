import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { Book, TextLanguage } from '../lib/types'
import { TEXT_LANGUAGES, uploadBookText } from '../lib/reader'
import { useT } from '../i18n'

interface Props {
  book: Book
}

/** Lets a user attach a .txt to a book so it can be read on the site. */
export function TextUpload({ book }: Props) {
  const { user } = useAuth()
  const { t, lang } = useT()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [language, setLanguage] = useState<TextLanguage>(lang)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || !file) return
    setError(null)
    if (!/\.txt$/i.test(file.name) && file.type !== 'text/plain') { setError(t('reader.notTxt')); return }
    const text = await file.text()
    if (text.trim().length < 200) { setError(t('reader.textTooShort')); return }
    setProgress({ done: 0, total: 0 })
    try {
      await uploadBookText(book, user.id, text, language, (done, total) => setProgress({ done, total }))
      navigate(`/read/${book.id}`)
    } catch (err) {
      setProgress(null)
      setError(err instanceof Error ? err.message : t('reader.uploadFailed'))
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        {t('reader.addText')}
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-dashed border-stone-300 p-3">
      <p className="text-xs text-stone-500">{t('reader.addTextHint')}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1">
          <span className="label">.txt</span>
          <input type="file" accept=".txt,text/plain" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label>
          <span className="label">{t('reader.textLanguage')}</span>
          <select className="input w-auto" value={language} onChange={(e) => setLanguage(e.target.value as TextLanguage)}>
            {TEXT_LANGUAGES.map((l) => <option key={l} value={l}>{t(`reader.lang.${l}`)}</option>)}
          </select>
        </label>
        <button type="submit" className="btn-primary" disabled={!file || progress !== null}>
          {progress ? t('reader.uploading', progress) : t('reader.upload')}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </form>
  )
}
