import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookshelfItem, Post, Profile, ProfileTheme, ReadingProgress, Review } from '../lib/types'
import { SHELF_STATUSES } from '../lib/types'
import { displayName, useFormat } from '../lib/format'
import { useT } from '../i18n'
import { fetchPosts } from '../lib/posts'
import {
  acceptFriendRequest, blockUser, friendState, getFriendship, rejectFriendRequest,
  removeFriendship, resendFriendRequest, sendFriendRequest, type FriendState,
} from '../lib/friends'
import { colorFromImage, colorFromString, isValidHex, readableText } from '../lib/theme'
import { Avatar } from '../components/Avatar'
import { BookCover } from '../components/BookCover'
import { PostCard } from '../components/PostCard'
import { ReportButton } from '../components/ReportButton'
import { Spinner } from '../components/Spinner'
import { StarRating } from '../components/StarRating'
import { Alert } from '../components/Alert'

type Tab = 'posts' | 'shelf' | 'reviews'

/** US-02 (own / other profile), US-06 (friend actions), US-10 (message), US-11 (theme). */
export function ProfilePage() {
  const { username } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const { date } = useFormat()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [currentBook, setCurrentBook] = useState<Book | null>(null)
  const [theme, setTheme] = useState<ProfileTheme | null>(null)
  const [accent, setAccent] = useState<string | null>(null)
  const [friend, setFriend] = useState<FriendState>({ kind: 'none' })
  const [friendCount, setFriendCount] = useState(0)
  const [tab, setTab] = useState<Tab>('posts')
  const [posts, setPosts] = useState<{ posts: Post[]; liked: Set<string> } | null>(null)
  const [shelf, setShelf] = useState<(BookshelfItem & { book: Book })[] | null>(null)
  const [progress, setProgress] = useState<Record<string, ReadingProgress>>({})
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isMe = !!profile && profile.id === user?.id

  const loadFriendship = useCallback(async (other: string) => {
    if (!user || other === user.id) return
    const row = await getFriendship(user.id, other)
    setFriend(friendState(row, user.id))
  }, [user])

  useEffect(() => {
    let active = true
    setProfile(undefined)
    setPosts(null); setShelf(null); setReviews(null); setTheme(null); setCurrentBook(null); setAccent(null)
    ;(async () => {
      const { data } = await supabase.from('profiles').select('*').eq('username', username ?? '').maybeSingle()
      if (!active) return
      const p = (data as Profile | null) ?? null
      setProfile(p)
      if (!p) return
      void loadFriendship(p.id)
      const { count } = await supabase
        .from('friendships')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'accepted')
        .or(`requester_id.eq.${p.id},addressee_id.eq.${p.id}`)
      if (active) setFriendCount(count ?? 0)

      // US-11: current book + theme
      if (p.current_book_id && p.show_current_book) {
        const { data: book } = await supabase.from('books').select('*').eq('id', p.current_book_id).maybeSingle()
        if (!active) return
        const b = (book as Book | null) ?? null
        setCurrentBook(b)
        let t: ProfileTheme | null = null
        if (p.active_theme_id) {
          const { data: th } = await supabase.from('profile_themes').select('*').eq('id', p.active_theme_id).maybeSingle()
          t = (th as ProfileTheme | null) ?? null
          if (t && !t.is_visible) t = null
        }
        setTheme(t)
        if (t && isValidHex(t.color_scheme)) {
          setAccent(t.color_scheme)
        } else if (b) {
          const fromCover = b.cover_url ? await colorFromImage(b.cover_url) : null
          if (active) setAccent(fromCover ?? colorFromString(b.id))
        }
      }
    })()
    return () => { active = false }
  }, [username, loadFriendship])

  useEffect(() => {
    if (!profile || !user) return
    let active = true
    if (tab === 'posts' && posts === null) {
      fetchPosts(user.id, { userId: profile.id }).then((r) => active && setPosts(r)).catch((e) => setError(String(e.message ?? e)))
    }
    if (tab === 'shelf' && shelf === null) {
      ;(async () => {
        const { data } = await supabase
          .from('bookshelf_items')
          .select('*, book:books(*)')
          .eq('user_id', profile.id)
          .order('updated_at', { ascending: false })
        const { data: prog } = await supabase.from('reading_progress').select('*').eq('user_id', profile.id)
        if (!active) return
        setShelf(((data ?? []) as (BookshelfItem & { book: Book })[]).filter((i) => i.book))
        const map: Record<string, ReadingProgress> = {}
        for (const r of (prog ?? []) as ReadingProgress[]) map[r.book_id] = r
        setProgress(map)
      })()
    }
    if (tab === 'reviews' && reviews === null) {
      supabase
        .from('reviews')
        .select('*, book:books(id,title,author,cover_url)')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .then(({ data }) => active && setReviews((data ?? []) as Review[]))
    }
    return () => { active = false }
  }, [tab, profile, user, posts, shelf, reviews])

  if (profile === undefined) return <Spinner />
  if (profile === null) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-bold">{t('profile.notFound')}</h1>
        <Link to="/friends" className="btn-secondary mt-4">{t('profile.findPeople')}</Link>
      </div>
    )
  }

  async function act(fn: () => Promise<{ error: unknown }>) {
    setError(null)
    const { error } = await fn()
    if (error) { setError((error as { message?: string }).message ?? t('friends.actionFailed')); return }
    await loadFriendship(profile!.id)
    // friend count may change
    const { count } = await supabase
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .or(`requester_id.eq.${profile!.id},addressee_id.eq.${profile!.id}`)
    setFriendCount(count ?? 0)
  }

  async function openChat() {
    setError(null)
    const { data, error } = await supabase.rpc('get_or_create_direct_conversation', { other_user: profile!.id })
    if (error) { setError(error.message); return }
    navigate(`/messages/${data as string}`)
  }

  const themed = !!accent && !!currentBook
  const textColor = accent ? readableText(accent) : '#1c1917'
  const headerStyle = themed
    ? {
        background: theme?.background_image_url
          ? `linear-gradient(135deg, ${accent}ee 0%, ${accent}cc 60%, ${accent}ee 100%), url(${theme.background_image_url}) center/cover`
          : `linear-gradient(135deg, ${accent}, ${accent}aa)`,
        color: textColor,
      }
    : undefined

  const friendButtons = (() => {
    if (!user || isMe) return null
    switch (friend.kind) {
      case 'none':
        return <button type="button" className="btn-primary" onClick={() => act(() => sendFriendRequest(user.id, profile.id))}>{t('profile.addFriend')}</button>
      case 'pending_out':
        return (
          <>
            <span className="btn-secondary cursor-default">{t('profile.requestSent')}</span>
            <button type="button" className="btn-secondary" onClick={() => act(() => removeFriendship(friend.row.id))}>{t('common.cancel')}</button>
          </>
        )
      case 'pending_in':
      case 'rejected_in':
        return (
          <>
            <button type="button" className="btn-primary" onClick={() => act(() => acceptFriendRequest(friend.row.id))}>{t('profile.accept')}</button>
            {friend.kind === 'pending_in' && (
              <button type="button" className="btn-secondary" onClick={() => act(() => rejectFriendRequest(friend.row.id))}>{t('profile.reject')}</button>
            )}
          </>
        )
      case 'rejected_out':
        return <button type="button" className="btn-secondary" onClick={() => act(() => resendFriendRequest(friend.row.id))}>{t('profile.resend')}</button>
      case 'friends':
        return (
          <>
            <button type="button" className="btn-primary" onClick={openChat}>{t('profile.message')}</button>
            <button type="button" className="btn-secondary" onClick={() => act(() => removeFriendship(friend.row.id))}>{t('profile.unfriend')}</button>
          </>
        )
      case 'blocked_by_me':
        return <button type="button" className="btn-secondary" onClick={() => act(() => removeFriendship(friend.row.id))}>{t('profile.unblock')}</button>
    }
  })()

  return (
    <div className="space-y-5">
      <header className="card overflow-hidden p-0">
        <div className="p-6" style={headerStyle}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar url={profile.avatar_url} name={displayName(profile)} size={88} className={themed ? 'ring-4 ring-white/70' : ''} />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold">{displayName(profile)}</h1>
              <div className={themed ? 'opacity-90' : 'text-stone-500'}>@{profile.username}</div>
              {profile.bio && <p className="mt-2 max-w-xl whitespace-pre-wrap text-sm">{profile.bio}</p>}
              <div className={`mt-2 text-sm ${themed ? 'opacity-90' : 'text-stone-500'}`}>
                {t('profile.friends', { n: friendCount })} · {t('profile.joined', { date: date(profile.created_at) })}
              </div>
            </div>
            {currentBook && (
              <Link to={`/books/${currentBook.id}`} className="flex items-center gap-3 rounded-lg bg-white/20 p-2 backdrop-blur hover:bg-white/30" style={!themed ? { background: '#f5f5f4' } : undefined}>
                <BookCover url={currentBook.cover_url} title={currentBook.title} className="h-16 w-11" />
                <div className="text-sm">
                  <div className={themed ? 'opacity-80' : 'text-stone-500'}>{t('profile.currentlyReading')}</div>
                  <div className="font-semibold">{currentBook.title}</div>
                  <div className={themed ? 'opacity-80' : 'text-stone-500'}>{currentBook.author}</div>
                </div>
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 px-6 py-3">
          {isMe ? (
            <>
              <Link to="/profile/edit" className="btn-primary">{t('profile.edit')}</Link>
              <Link to="/settings" className="btn-secondary">{t('profile.settings')}</Link>
            </>
          ) : (
            <>
              {friendButtons}
              {friend.kind !== 'blocked_by_me' && user && (
                <button type="button" className="btn-danger" onClick={() => { if (confirm(t('profile.blockConfirm', { name: displayName(profile) }))) void act(() => blockUser(user.id, profile.id, 'row' in friend ? friend.row : null)) }}>
                  {t('profile.block')}
                </button>
              )}
              <ReportButton target={{ type: 'user', reportedUserId: profile.id }} className="ml-auto" />
            </>
          )}
        </div>
      </header>

      {error && <Alert kind="error">{error}</Alert>}

      <nav className="flex gap-1 border-b border-stone-200">
        {(['posts', 'shelf', 'reviews'] as Tab[]).map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            className={`px-4 py-2 text-sm font-medium ${tab === tb ? 'border-b-2 border-amber-700 text-amber-900' : 'text-stone-500 hover:text-stone-800'}`}
          >
            {t(`profile.tab.${tb}`)}
          </button>
        ))}
      </nav>

      {tab === 'posts' && (
        posts === null ? <Spinner /> : posts.posts.length === 0 ? (
          <p className="py-8 text-center text-stone-500">{t('profile.noPosts')}</p>
        ) : (
          <div className="space-y-4">
            {posts.posts.map((p) => (
              <PostCard key={p.id} post={p} liked={posts.liked.has(p.id)} onDeleted={(id) => setPosts((s) => s && { ...s, posts: s.posts.filter((x) => x.id !== id) })} />
            ))}
          </div>
        )
      )}

      {tab === 'shelf' && (
        shelf === null ? <Spinner /> : shelf.length === 0 ? (
          <p className="py-8 text-center text-stone-500">{isMe ? t('profile.shelfEmptyMine') : t('profile.shelfEmpty')}</p>
        ) : (
          <div className="space-y-6">
            {SHELF_STATUSES.map((status) => {
              const items = shelf.filter((i) => i.status === status)
              if (items.length === 0) return null
              return (
                <section key={status}>
                  <h2 className="mb-2 font-semibold">{t(`shelf.${status}`)} <span className="text-stone-400">({items.length})</span></h2>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {items.map((i) => {
                      const pr = progress[i.book_id]
                      return (
                        <li key={i.id}>
                          <Link to={`/books/${i.book.id}`} className="block">
                            <BookCover url={i.book.cover_url} title={i.book.title} className="aspect-[2/3] w-full" />
                            <div className="mt-1 truncate text-sm font-medium">{i.book.title}</div>
                            <div className="truncate text-xs text-stone-500">{i.book.author}</div>
                            {pr && (
                              <div className="mt-1 text-xs text-stone-600">
                                {pr.current_page} / {pr.total_pages} ({Math.round(Number(pr.percentage))}%)
                              </div>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        )
      )}

      {tab === 'reviews' && (
        reviews === null ? <Spinner /> : reviews.length === 0 ? (
          <p className="py-8 text-center text-stone-500">{t('profile.noReviews')}</p>
        ) : (
          <ul className="space-y-3">
            {reviews.map((r) => (
              <li key={r.id} className="card flex gap-3">
                {r.book && <Link to={`/books/${r.book.id}`}><BookCover url={r.book.cover_url} title={r.book.title} className="h-20 w-14" /></Link>}
                <div className="min-w-0 flex-1">
                  {r.book && <Link to={`/books/${r.book.id}`} className="font-semibold hover:underline">{r.book.title}</Link>}
                  <div><StarRating value={r.rating} size="sm" /> <span className="text-xs text-stone-500">{date(r.created_at)}</span></div>
                  {r.review_text && <p className="mt-1 whitespace-pre-wrap text-sm">{r.review_text}</p>}
                </div>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}
