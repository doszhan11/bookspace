import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Book } from '../lib/types'
import { BookCover } from './BookCover'
import { useT } from '../i18n'

type BookLite = Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>

interface Props {
  value: BookLite | null
  onChange: (book: BookLite | null) => void
  placeholder?: string
  /** restrict to the given user's shelf (used for "current book") */
  shelfOf?: string
}

/** Searches books already cached in BookSpace (add new ones from the Search page). */
export function BookPicker({ value, onChange, placeholder, shelfOf }: Props) {
  const { t } = useT()
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<BookLite[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    const timer = setTimeout(async () => {
      if (shelfOf) {
        const { data } = await supabase
          .from('bookshelf_items')
          .select('book:books(id,title,author,cover_url)')
          .eq('user_id', shelfOf)
          .limit(50)
        const books = ((data ?? []) as unknown as { book: BookLite | null }[])
          .map((r) => r.book)
          .filter((b): b is BookLite => !!b)
          .filter((b) => !q || b.title.toLowerCase().includes(q.toLowerCase()))
        setOptions(books)
      } else {
        let req = supabase.from('books').select('id,title,author,cover_url').order('title').limit(10)
        if (q) req = req.ilike('title', `%${q}%`)
        const { data } = await req
        setOptions((data ?? []) as BookLite[])
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [query, open, shelfOf])

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 p-2">
        <BookCover url={value.cover_url} title={value.title} className="h-12 w-8" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{value.title}</div>
          <div className="truncate text-xs text-stone-500">{value.author}</div>
        </div>
        <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => onChange(null)}>
          {t('common.remove')}
        </button>
      </div>
    )
  }

  return (
    <div className="relative">
      <input
        className="input"
        value={query}
        placeholder={placeholder ?? t('bookPicker.placeholder')}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && (
        <ul className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-stone-200 bg-white shadow-lg">
          {options.length === 0 && <li className="px-3 py-2 text-sm text-stone-500">{t('bookPicker.none')}</li>}
          {options.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-stone-100"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(b); setOpen(false); setQuery('') }}
              >
                <BookCover url={b.cover_url} title={b.title} className="h-10 w-7" />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{b.title}</span>
                  <span className="block truncate text-xs text-stone-500">{b.author}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
