import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { ReadingProgress, Visibility } from '../lib/types'
import { VisibilitySelect } from './VisibilitySelect'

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
    const t = parseInt(total, 10)
    const p = parseInt(page, 10)
    if (!Number.isFinite(t) || t <= 0) { setError('Enter the total number of pages.'); return }
    if (!Number.isFinite(p) || p < 0) { setError('Enter a valid page.'); return }
    const current = Math.min(p, t)
    setBusy(true)
    setError(null)
    const res = progress
      ? await supabase.from('reading_progress').update({ current_page: current, total_pages: t, visibility }).eq('id', progress.id).select('*').single()
      : await supabase.from('reading_progress').insert({ user_id: user.id, book_id: bookId, current_page: current, total_pages: t, visibility }).select('*').single()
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
            <span className="text-xs text-stone-500">{progress.visibility === 'public' ? 'Public' : progress.visibility === 'friends' ? 'Friends only' : 'Only me'}</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full bg-amber-600" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <div className={`flex flex-wrap items-end gap-2 ${compact ? 'text-sm' : ''}`}>
        <label className="flex-1">
          <span className="label">Current page</span>
          <input type="number" min={0} className="input" value={page} onChange={(e) => setPage(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="label">Total pages</span>
          <input type="number" min={1} className="input" value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="flex-1">
          <span className="label">Visible to</span>
          <VisibilitySelect value={visibility} onChange={setVisibility} />
        </label>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </form>
  )
}
