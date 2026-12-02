import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { ReadingProgress, Visibility } from '../lib/types'
import { VisibilitySelect } from './VisibilitySelect'
import { useT } from '../i18n'

interface Props {
  bookId: string
  pageCount: number | null
  progress: ReadingProgress | null
  onChange: (p: ReadingProgress | null) => void
  compact?: boolean
}

/** US-05: enter the current page, see "160 / 320 (50%)", choose who can see it. */
export function ProgressEditor({ bookId, pageCount, progress, onChange, compact = false }: Props) {
  const { user } = useAuth()
  const { t } = useT()
  const [page, setPage] = useState(String(progress?.current_page ?? 0))
  const [total, setTotal] = useState(String(progress?.total_pages ?? pageCount ?? ''))
  const [visibility, setVisibility] = useState<Visibility>(progress?.visibility ?? 'public')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPage(String(progress?.current_page ?? 0))
    setTotal(String(progress?.total_pages ?? pageCount ?? ''))
    setVisibility(progress?.visibility ?? 'public')
  }, [progress, pageCount])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const tot = parseInt(total, 10)
    const p = parseInt(page, 10)
    if (!Number.isFinite(tot) || tot <= 0) { setError(t('progress.needTotal')); return }
    if (!Number.isFinite(p) || p < 0) { setError(t('progress.needPage')); return }
    const current = Math.min(p, tot)
    setBusy(true)
    setError(null)
    const res = progress
      ? await supabase.from('reading_progress').update({ current_page: current, total_pages: tot, visibility }).eq('id', progress.id).select('*').single()
      : await supabase.from('reading_progress').insert({ user_id: user.id, book_id: bookId, current_page: current, total_pages: tot, visibility }).select('*').single()
    setBusy(false)
    if (res.error) { setError(res.error.message); return }
    onChange(res.data as ReadingProgress)
  }

  const pct = progress ? Math.round(Number(progress.percentage)) : 0

  return (
    <form onSubmit={save} className="space-y-2">
      {progress && (
        <div>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{progress.current_page} / {progress.total_pages} ({pct}%)</span>
            <span className="text-xs text-stone-500">{t(`visibility.${progress.visibility}`)}</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full bg-amber-600" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <div className={`flex flex-wrap items-end gap-2 ${compact ? 'text-sm' : ''}`}>
        <label className="flex-1">
          <span className="label">{t('progress.currentPage')}</span>
          <input type="number" min={0} className="input" value={page} onChange={(e) => setPage(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="label">{t('progress.totalPages')}</span>
          <input type="number" min={1} className="input" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="label">{t('progress.visibleTo')}</span>
          <VisibilitySelect value={visibility} onChange={setVisibility} />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </form>
  )
}
