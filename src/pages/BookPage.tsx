import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookshelfItem, Post, ReadingProgress, Review } from '../lib/types'
import { averageRating } from '../lib/books'
import { fetchPosts } from '../lib/posts'
import { BookCover } from '../components/BookCover'
import { ShelfControls } from '../components/ShelfControls'
import { ProgressEditor } from '../components/ProgressEditor'
import { ReviewCard } from '../components/ReviewCard'
import { PostCard } from '../components/PostCard'
import { StarRating } from '../components/StarRating'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'
import { TextUpload } from '../components/TextUpload'
import { useT } from '../i18n'

const REVIEW_SELECT = '*, author:profiles(id,username,display_name,avatar_url)'

/** US-03 (book page), US-04 (shelf), US-05 (progress), US-09 (reviews + average rating). */
export function BookPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const [book, setBook] = useState<Book | null | undefined>(undefined)
  const [shelfItem, setShelfItem] = useState<BookshelfItem | null>(null)
  const [progress, setProgress] = useState<ReadingProgress | null>(null)
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [likedReviews, setLikedReviews] = useState<Set<string>>(new Set())
  const [posts, setPosts] = useState<{ posts: Post[]; liked: Set<string> } | null>(null)
  const [rating, setRating] = useState(0)
  const [reviewText, setReviewText] = useState('')
  const [editingReview, setEditingReview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [descOpen, setDescOpen] = useState(false)
  const [noteCount, setNoteCount] = useState(0)

  const loadReviews = useCallback(async () => {
    if (!id || !user) return
    const { data } = await supabase.from('reviews').select(REVIEW_SELECT).eq('book_id', id).order('created_at', { ascending: false })
    const list = (data ?? []) as Review[]
    setReviews(list)
    if (list.length) {
      const { data: likes } = await supabase.from('review_likes').select('review_id').eq('user_id', user.id).in('review_id', list.map((r) => r.id))
      setLikedReviews(new Set(((likes ?? []) as { review_id: string }[]).map((l) => l.review_id)))
    }
    const mine = list.find((r) => r.user_id === user.id)
    if (mine) { setRating(mine.rating); setReviewText(mine.review_text ?? '') }
  }, [id, user])

  useEffect(() => {
    if (!id || !user) return
    let active = true
    setBook(undefined)
    ;(async () => {
      const { data } = await supabase.from('books').select('*').eq('id', id).maybeSingle()
      if (!active) return
      setBook((data as Book | null) ?? null)
      if (!data) return
      const [{ data: shelf }, { data: prog }, { count }] = await Promise.all([
        supabase.from('bookshelf_items').select('*').eq('user_id', user.id).eq('book_id', id).maybeSingle(),
        supabase.from('reading_progress').select('*').eq('user_id', user.id).eq('book_id', id).maybeSingle(),
        supabase.from('reading_notes').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('book_id', id),
      ])
      if (!active) return
      setShelfItem((shelf as BookshelfItem | null) ?? null)
      setProgress((prog as ReadingProgress | null) ?? null)
      setNoteCount(count ?? 0)
      await loadReviews()
      const p = await fetchPosts(user.id, { bookId: id, limit: 20 })
      if (active) setPosts(p)
    })()
    return () => { active = false }
  }, [id, user, loadReviews])

  if (book === undefined) return <Spinner />
  if (book === null) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-bold">{t('book.notFound')}</h1>
        <Link to="/search" className="btn-secondary mt-4">{t('book.backToSearch')}</Link>
      </div>
    )
  }

  const myReview = reviews?.find((r) => r.user_id === user!.id) ?? null
  const avg = averageRating((reviews ?? []).map((r) => r.rating))

  async function submitReview(e: FormEvent) {
    e.preventDefault()
    if (!user || !book) return
    if (rating < 1) { setError(t('book.pickRating')); return }
    setBusy(true)
    setError(null)
    // one review per user per book: a new review replaces the old one (US-09)
    const { error } = await supabase
      .from('reviews')
      .upsert({ user_id: user.id, book_id: book.id, rating, review_text: reviewText.trim() || null }, { onConflict: 'user_id,book_id' })
    setBusy(false)
    if (error) { setError(error.message); return }
    setEditingReview(false)
    await loadReviews()
  }

  return (
    <div className="space-y-6">
      {error && <Alert kind="error">{error}</Alert>}
      <section className="card flex flex-col gap-5 sm:flex-row">
        <BookCover url={book.cover_url} title={book.title} className="h-64 w-44 shrink-0 self-center sm:self-start" />
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h1 className="text-2xl font-bold">{book.title}</h1>
            <p className="text-stone-600">{book.author ?? t('common.unknownAuthor')}</p>
            <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-stone-500">
              {book.page_count ? <span>{t('common.pages', { n: book.page_count })}</span> : null}
              {book.genre && <span>{book.genre}</span>}
              {book.isbn && <span>ISBN {book.isbn}</span>}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {avg !== null ? (
                <>
                  <StarRating value={Math.round(avg)} size="sm" />
                  <span className="font-semibold">{avg.toFixed(1)}</span>
                  <span className="text-sm text-stone-500">{t('book.reviewsCount', { n: reviews?.length ?? 0 })}</span>
                </>
              ) : (
                <span className="text-sm text-stone-500">{t('book.noRatings')}</span>
              )}
            </div>
          </div>
          {book.description && (
            <p className={`text-sm leading-relaxed text-stone-700 ${descOpen ? '' : 'line-clamp-4'}`} onClick={() => setDescOpen((o) => !o)}>
              {book.description}
            </p>
          )}
          <div className="border-t border-stone-100 pt-3">
            <h2 className="label">{t('reader.read')}</h2>
            {book.text_pages > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/read/${book.id}`} className="btn-primary">
                  <BookIcon />
                  {progress && progress.total_pages === book.text_pages && progress.current_page > 0
                    ? t('reader.continue', { n: progress.current_page })
                    : t('reader.startReading')}
                </Link>
                <Link to={`/read/${book.id}?notes=1`} className="btn-secondary">{t('reader.myNotes', { n: noteCount })}</Link>
                <span className="text-xs text-stone-500">{t('reader.pagesInfo', { n: book.text_pages, source: book.text_source ?? '' })}</span>
              </div>
            ) : (
              <TextUpload book={book} />
            )}
          </div>
          <div className="border-t border-stone-100 pt-3">
            <h2 className="label">{t('book.myShelf')}</h2>
            <ShelfControls bookId={book.id} item={shelfItem} onChange={setShelfItem} />
          </div>
          {(shelfItem?.status === 'reading' || progress) && (
            <div className="border-t border-stone-100 pt-3">
              <h2 className="label">{t('book.progress')}</h2>
              <ProgressEditor bookId={book.id} pageCount={book.page_count} progress={progress} onChange={setProgress} compact />
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">{t('book.reviews')}</h2>
        {(!myReview || editingReview) && (
          <form onSubmit={submitReview} className="card space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">{myReview ? t('book.updateRating') : t('book.yourRating')}</span>
              <StarRating value={rating} onChange={setRating} />
            </div>
            <textarea className="input" rows={3} placeholder={t('book.reviewPlaceholder')} value={reviewText} onChange={(e) => setReviewText(e.target.value)} maxLength={5000} />
            <div className="flex justify-end gap-2">
              {myReview && <button type="button" className="btn-secondary" onClick={() => setEditingReview(false)}>{t('common.cancel')}</button>}
              <button type="submit" className="btn-primary" disabled={busy || rating < 1}>{myReview ? t('book.saveReview') : t('book.postReview')}</button>
            </div>
          </form>
        )}
        {reviews === null ? <Spinner /> : reviews.length === 0 ? (
          <p className="text-sm text-stone-500">{t('book.firstReview')}</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <ReviewCard
                key={r.id}
                review={r}
                liked={likedReviews.has(r.id)}
                onEdit={r.user_id === user!.id ? () => setEditingReview(true) : undefined}
                onDeleted={() => { setRating(0); setReviewText(''); void loadReviews() }}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">{t('book.posts')}</h2>
        {posts === null ? <Spinner /> : posts.posts.length === 0 ? (
          <p className="text-sm text-stone-500">{t('book.noPosts')} <Link to="/" className="text-amber-800 underline">{t('book.writeOne')}</Link>.</p>
        ) : (
          <div className="space-y-4">
            {posts.posts.map((p) => (
              <PostCard key={p.id} post={p} liked={posts.liked.has(p.id)} onDeleted={(pid) => setPosts((s) => s && { ...s, posts: s.posts.filter((x) => x.id !== pid) })} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2zM12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
    </svg>
  )
}
