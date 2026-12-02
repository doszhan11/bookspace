import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { BookshelfItem, ShelfStatus } from '../lib/types'
import { SHELF_LABELS } from '../lib/types'

interface Props {
  bookId: string
  item: BookshelfItem | null
  onChange: (item: BookshelfItem | null) => void
}

/** US-04: add to shelf / change status (no duplicates) / remove. */
export function ShelfControls({ bookId, item, onChange }: Props) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function setStatus(status: ShelfStatus) {
    if (!user) return
    setBusy(true)
    setError(null)
    const res = item
      ? await supabase.from('bookshelf_items').update({ status }).eq('id', item.id).select('*').single()
      : await supabase.from('bookshelf_items').insert({ user_id: user.id, book_id: bookId, status }).select('*').single()
    setBusy(false)
    if (res.error) { setError(res.error.message); return }
    onChange(res.data as BookshelfItem)
  }

  async function remove() {
    if (!item) return
    setBusy(true)
    const { error } = await supabase.from('bookshelf_items').delete().eq('id', item.id)
    setBusy(false)
    if (error) { setError(error.message); return }
    onChange(null)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(SHELF_LABELS) as ShelfStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => setStatus(s)}
            className={item?.status === s ? 'btn-primary' : 'btn-secondary'}
            aria-pressed={item?.status === s}
          >
            {SHELF_LABELS[s]}
          </button>
        ))}
        {item && (
          <button type="button" className="btn-danger" disabled={busy} onClick={remove}>Remove from shelf</button>
        )}
      </div>
      {!item && <p className="text-xs text-stone-500">Add to shelf: pick a status.</p>}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}
