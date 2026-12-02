import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookshelfItem, ReadingProgress, ShelfStatus } from '../lib/types'
import { SHELF_STATUSES } from '../lib/types'
import { useT } from '../i18n'
import { BookCover } from '../components/BookCover'
import { ProgressEditor } from '../components/ProgressEditor'
import { Spinner } from '../components/Spinner'

type Item = BookshelfItem & { book: Book }

/** US-04 (shelf with 3 statuses) + US-05 (progress on "Reading" books). */
export function BookshelfPage() {
  const { user } = useAuth()
  const { t } = useT()
  const [items, setItems] = useState<Item[] | null>(null)
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({})
  const [tab, setTab] = useState<ShelfStatus>('reading')
  const [editing, setEditing] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    ;(async () => {
      const { data } = await supabase
        .from('bookshelf_items')
        .select('*, book:books(*)')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
      const { data: prog } = await supabase.from('reading_progress').select('*').eq('user_id', user.id)
      if (!active) return
      setItems(((data ?? []) as Item[]).filter((i) => i.book))
      const map: Record<string, ReadingProgress> = {}
      for (const r of (prog ?? []) as ReadingProgress[]) map[r.book_id] = r
      setProgress(map)
    })()
    return () => { active = false }
  }, [user])

  async function changeStatus(item: Item, status: ShelfStatus) {
    const { data, error } = await supabase.from('bookshelf_items').update({ status }).eq('id', item.id).select('*').single()
    if (!error && data) setItems((list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, ...(data as BookshelfItem) } : i)))
  }

  async function remove(item: Item) {
    if (!confirm(t('bookshelf.removeConfirm', { title: item.book.title }))) return
    const { error } = await supabase.from('bookshelf_items').delete().eq('id', item.id)
    if (!error) setItems((list) => (list ?? []).filter((i) => i.id !== item.id))
  }

  if (items === null) return <Spinner />
  const counts = { want_to_read: 0, reading: 0, read: 0 } as Record<ShelfStatus, number>
  for (const i of items) counts[i.status]++
  const visible = items.filter((i) => i.status === tab)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('bookshelf.title')}</h1>
        <Link to="/search" className="btn-primary">{t('bookshelf.find')}</Link>
      </div>

      <nav className="flex gap-1 border-b border-stone-200">
        {(['reading', 'want_to_read', 'read'] as ShelfStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setTab(s)}
            className={`px-4 py-2 text-sm font-medium ${tab === s ? 'border-b-2 border-amber-700 text-amber-900' : 'text-stone-500 hover:text-stone-800'}`}
          >
            {t(`shelf.${s}`)} <span className="text-stone-400">({counts[s]})</span>
          </button>
        ))}
      </nav>

      {visible.length === 0 ? (
        <p className="py-10 text-center text-stone-500">
          {t('bookshelf.empty')} <Link to="/search" className="text-amber-800 underline">{t('bookshelf.searchLink')}</Link> {t('bookshelf.emptyTail')}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((item) => {
            const pr = progress[item.book_id] ?? null
            const pct = pr ? Math.round(Number(pr.percentage)) : null
            return (
              <li key={item.id} className="card">
                <div className="flex gap-4">
                  <Link to={`/books/${item.book.id}`}>
                    <BookCover url={item.book.cover_url} title={item.book.title} className="h-28 w-20 shrink-0" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/books/${item.book.id}`} className="font-semibold hover:underline">{item.book.title}</Link>
                    <div className="text-sm text-stone-600">{item.book.author}</div>
                    {pr && (
                      <div className="mt-2 text-sm">
                        <span className="font-medium">{pr.current_page} / {pr.total_pages} ({pct}%)</span>
                        <div className="mt-1 h-2 w-full max-w-xs overflow-hidden rounded-full bg-stone-200">
                          <div className="h-full bg-amber-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        className="input w-auto"
                        value={item.status}
                        onChange={(e) => changeStatus(item, e.target.value as ShelfStatus)}
                        aria-label={t('bookshelf.status')}
                      >
                        {SHELF_STATUSES.map((s) => (
                          <option key={s} value={s}>{t(`shelf.${s}`)}</option>
                        ))}
                      </select>
                      {item.book.text_pages > 0 && (
                        <Link to={`/read/${item.book.id}`} className="btn-primary">{t('reader.read')}</Link>
                      )}
                      {(item.status === 'reading' || pr) && (
                        <button type="button" className="btn-secondary" onClick={() => setEditing(editing === item.id ? null : item.id)}>
                          {editing === item.id ? t('common.close') : pr ? t('bookshelf.updateProgress') : t('bookshelf.trackProgress')}
                        </button>
                      )}
                      <button type="button" className="btn-danger" onClick={() => remove(item)}>{t('common.remove')}</button>
                    </div>
                  </div>
                </div>
                {editing === item.id && (
                  <div className="mt-4 border-t border-stone-100 pt-4">
                    <ProgressEditor
                      bookId={item.book_id}
                      pageCount={item.book.page_count}
                      progress={pr}
                      compact
                      onChange={(p) => {
                        setProgress((m) => {
                          const next = { ...m }
                          if (p) next[item.book_id] = p
                          else delete next[item.book_id]
                          return next
                        })
                      }}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
