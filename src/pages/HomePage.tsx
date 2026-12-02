import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, Post, Visibility } from '../lib/types'
import { fetchPosts, POST_SELECT } from '../lib/posts'
import { displayName } from '../lib/format'
import { PostCard } from '../components/PostCard'
import { BookPicker } from '../components/BookPicker'
import { VisibilitySelect } from '../components/VisibilitySelect'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

type BookLite = Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>

/** US-07: home feed (own + friends + public posts) with a composer. */
export function HomePage() {
  const { user, profile } = useAuth()
  const [feed, setFeed] = useState<{ posts: Post[]; liked: Set<string> } | null>(null)
  const [content, setContent] = useState('')
  const [book, setBook] = useState<BookLite | null>(null)
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    fetchPosts(user.id).then((r) => active && setFeed(r)).catch((e) => setError(String(e.message ?? e)))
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
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Hello, {displayName(profile)} 👋</h1>

      <form onSubmit={publish} className="card space-y-3">
        <textarea
          className="input"
          rows={3}
          placeholder="What are you reading? Share a thought…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={5000}
        />
        <BookPicker value={book} onChange={setBook} placeholder="Attach a book (optional)…" />
        <div className="flex flex-wrap items-center gap-2">
          <VisibilitySelect value={visibility} onChange={setVisibility} className="w-auto" />
          <button type="submit" className="btn-primary ml-auto" disabled={busy || !content.trim()}>
            {busy ? 'Posting…' : 'Post'}
          </button>
        </div>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      {feed === null ? <Spinner /> : feed.posts.length === 0 ? (
        <p className="py-10 text-center text-stone-500">
          Your feed is empty. <Link to="/friends" className="text-amber-800 underline">Add friends</Link> or write the first post.
        </p>
      ) : (
        <div className="space-y-4">
          {feed.posts.map((p) => (
            <PostCard key={p.id} post={p} liked={feed.liked.has(p.id)} onDeleted={(id) => setFeed((f) => f && { ...f, posts: f.posts.filter((x) => x.id !== id) })} />
          ))}
        </div>
      )}
    </div>
  )
}
