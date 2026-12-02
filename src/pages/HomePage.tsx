import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookshelfItem, Post, ReadingProgress, Visibility } from '../lib/types'
import { BookCover } from '../components/BookCover'
import { fetchPosts, POST_SELECT } from '../lib/posts'
import { displayName } from '../lib/format'
import { PostCard } from '../components/PostCard'
import { BookPicker } from '../components/BookPicker'
import { VisibilitySelect } from '../components/VisibilitySelect'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'
import { useT } from '../i18n'

type BookLite = Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>

/** US-07: home feed (own + friends + public posts) with a composer. */
export function HomePage() {
  const { user, profile } = useAuth()
  const { t } = useT()
  const [feed, setFeed] = useState<{ posts: Post[]; liked: Set<string> } | null>(null)
  const [reading, setReading] = useState<(BookshelfItem & { book: Book; progress?: ReadingProgress })[]>([])
  const [requests, setRequests] = useState(0)
  const [content, setContent] = useState('')
  const [book, setBook] = useState<BookLite | null>(null)
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    fetchPosts(user.id).then((r) => active && setFeed(r)).catch((e) => setError(String(e.message ?? e)))
    ;(async () => {
      const [{ data: items }, { data: prog }, { count }] = await Promise.all([
        supabase.from('bookshelf_items').select('*, book:books(*)').eq('user_id', user.id).eq('status', 'reading').order('updated_at', { ascending: false }).limit(4),
        supabase.from('reading_progress').select('*').eq('user_id', user.id),
        supabase.from('friendships').select('id', { count: 'exact', head: true }).eq('status', 'pending').eq('addressee_id', user.id),
      ])
      if (!active) return
      const progByBook: Record<string, ReadingProgress> = {}
      for (const p of (prog ?? []) as ReadingProgress[]) progByBook[p.book_id] = p
      setReading(((items ?? []) as (BookshelfItem & { book: Book })[]).filter((i) => i.book).map((i) => ({ ...i, progress: progByBook[i.book_id] })))
      setRequests(count ?? 0)
    })()
    return () => { active = false }
  }, [user])

  async function publish(e: FormEvent) {
    e.preventDefault()
    if (!user || !content.trim()) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase
      .from('posts')
      .insert({ user_id: user.id, book_id: book?.id ?? null, content: content.trim(), visibility })
      .select(POST_SELECT)
      .single()
    setBusy(false)
    if (error) { setError(error.message); return }
    setFeed((f) => ({ posts: [data as Post, ...(f?.posts ?? [])], liked: f?.liked ?? new Set() }))
    setContent('')
    setBook(null)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold">{t('home.hello', { name: displayName(profile) })}</h1>

      <form onSubmit={publish} className="card space-y-3">
        <textarea
          className="input"
          rows={3}
          placeholder={t('home.placeholder')}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={5000}
        />
        <BookPicker value={book} onChange={setBook} placeholder={t('home.attachBook')} />
        <div className="flex flex-wrap items-center gap-2">
          <VisibilitySelect value={visibility} onChange={setVisibility} className="w-auto" />
          <button type="submit" className="btn-primary ml-auto" disabled={busy || !content.trim()}>
            {busy ? t('home.posting') : t('common.post')}
          </button>
        </div>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      {feed === null ? <Spinner /> : feed.posts.length === 0 ? (
        <p className="py-10 text-center text-stone-500">
          {t('home.empty')} <Link to="/friends" className="text-amber-800 underline">{t('home.addFriends')}</Link> {t('home.orWrite')}
        </p>
      ) : (
        <div className="space-y-4">
          {feed.posts.map((p) => (
            <PostCard key={p.id} post={p} liked={feed.liked.has(p.id)} onDeleted={(id) => setFeed((f) => f && { ...f, posts: f.posts.filter((x) => x.id !== id) })} />
          ))}
        </div>
      )}
    </div>

    <aside className="hidden space-y-4 lg:block">
      <section className="card">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-500 uppercase">{t('shelf.reading')}</h2>
        {reading.length === 0 ? (
          <p className="text-sm text-stone-500"><Link to="/search" className="text-amber-800 underline">{t('bookshelf.searchLink')}</Link> {t('bookshelf.emptyTail')}</p>
        ) : (
          <ul className="space-y-3">
            {reading.map((i) => {
              const pct = i.progress ? Math.round(Number(i.progress.percentage)) : 0
              return (
                <li key={i.id}>
                  <Link to={`/books/${i.book.id}`} className="flex gap-3 rounded-lg p-1 hover:bg-stone-50">
                    <BookCover url={i.book.cover_url} title={i.book.title} className="h-16 w-11 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{i.book.title}</div>
                      <div className="truncate text-xs text-stone-500">{i.book.author}</div>
                      {i.progress && (
                        <>
                          <div className="mt-1 text-xs text-stone-600">{i.progress.current_page} / {i.progress.total_pages} ({pct}%)</div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-200"><div className="h-full bg-amber-600" style={{ width: `${pct}%` }} /></div>
                        </>
                      )}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link to="/bookshelf" className="btn-secondary mt-3 w-full">{t('bookshelf.title')}</Link>
      </section>
      <section className="card space-y-2">
        <Link to="/friends" className="btn-secondary w-full justify-between">
          <span>{t('friends.requests')}</span>
          {requests > 0 && <span className="rounded-full bg-amber-700 px-2 text-xs font-semibold text-white">{requests}</span>}
        </Link>
        <Link to="/search" className="btn-primary w-full">{t('reader.readable')}</Link>
        <Link to="/clubs" className="btn-secondary w-full">{t('clubs.title')}</Link>
      </section>
    </aside>
    </div>
  )
}
