import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Review, ReviewComment } from '../lib/types'
import { displayName, useFormat } from '../lib/format'
import { useT } from '../i18n'
import { Avatar } from './Avatar'
import { ReportButton } from './ReportButton'
import { StarRating } from './StarRating'

interface Props {
  review: Review
  liked: boolean
  onDeleted?: (id: string) => void
  onEdit?: () => void
}

/** US-09: a review with rating, likes and comments. */
export function ReviewCard({ review, liked: initialLiked, onDeleted, onEdit }: Props) {
  const { user } = useAuth()
  const { t } = useT()
  const { ago } = useFormat()
  const me = user!.id
  const isOwner = review.user_id === me
  const [liked, setLiked] = useState(initialLiked)
  const [likes, setLikes] = useState(review.likes_count)
  const [commentCount, setCommentCount] = useState(review.comments_count)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<ReviewComment[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  async function toggleLike() {
    if (busy) return
    setBusy(true)
    if (liked) {
      const { error } = await supabase.from('review_likes').delete().eq('review_id', review.id).eq('user_id', me)
      if (!error) { setLiked(false); setLikes((n) => Math.max(0, n - 1)) }
    } else {
      const { error } = await supabase.from('review_likes').insert({ review_id: review.id, user_id: me })
      if (!error) { setLiked(true); setLikes((n) => n + 1) }
    }
    setBusy(false)
  }

  async function loadComments() {
    const { data } = await supabase
      .from('review_comments')
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .eq('review_id', review.id)
      .order('created_at')
    setComments((data ?? []) as ReviewComment[])
  }

  function toggleComments() {
    const next = !showComments
    setShowComments(next)
    if (next && comments === null) void loadComments()
  }

  async function addComment(e: FormEvent) {
    e.preventDefault()
    const content = text.trim()
    if (!content) return
    setBusy(true)
    const { data, error } = await supabase
      .from('review_comments')
      .insert({ review_id: review.id, user_id: me, content })
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .single()
    setBusy(false)
    if (!error && data) {
      setComments((c) => [...(c ?? []), data as ReviewComment])
      setCommentCount((n) => n + 1)
      setText('')
    }
  }

  async function deleteComment(id: string) {
    const { error } = await supabase.from('review_comments').delete().eq('id', id)
    if (!error) {
      setComments((c) => (c ?? []).filter((x) => x.id !== id))
      setCommentCount((n) => Math.max(0, n - 1))
    }
  }

  async function deleteReview() {
    if (!confirm(t('review.deleteConfirm'))) return
    const { error } = await supabase.from('reviews').delete().eq('id', review.id)
    if (!error) onDeleted?.(review.id)
  }

  return (
    <article className="card">
      <header className="flex items-start gap-3">
        <Link to={`/u/${review.author?.username ?? ''}`}>
          <Avatar url={review.author?.avatar_url} name={displayName(review.author)} size={36} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/u/${review.author?.username ?? ''}`} className="font-semibold hover:underline">{displayName(review.author)}</Link>
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <StarRating value={review.rating} size="sm" />
            {ago(review.updated_at)}
          </div>
        </div>
        {isOwner ? (
          <span className="flex gap-2 text-xs">
            {onEdit && <button type="button" className="text-stone-400 hover:text-stone-800" onClick={onEdit}>{t('common.edit')}</button>}
            <button type="button" className="text-stone-400 hover:text-red-700" onClick={deleteReview}>{t('common.delete')}</button>
          </span>
        ) : (
          <ReportButton target={{ type: 'review', id: review.id, reportedUserId: review.user_id }} />
        )}
      </header>
      {review.review_text && <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{review.review_text}</p>}
      <footer className="mt-3 flex items-center gap-4 text-sm">
        <button type="button" onClick={toggleLike} className={`flex items-center gap-1 ${liked ? 'text-red-600' : 'text-stone-500 hover:text-red-600'}`} aria-pressed={liked}>
          <span>{liked ? '♥' : '♡'}</span> {likes}
        </button>
        <button type="button" onClick={toggleComments} className="text-stone-500 hover:text-stone-800">💬 {commentCount}</button>
      </footer>
      {showComments && (
        <div className="mt-3 border-t border-stone-100 pt-3">
          {comments === null && <p className="text-sm text-stone-500">{t('common.loading')}</p>}
          {comments?.length === 0 && <p className="text-sm text-stone-500">{t('comments.none')}</p>}
          <ul className="space-y-3">
            {comments?.map((c) => (
              <li key={c.id} className="flex gap-2">
                <Avatar url={c.author?.avatar_url} name={displayName(c.author)} size={28} />
                <div className="min-w-0 flex-1 rounded-lg bg-stone-50 px-3 py-2">
                  <div className="flex items-center gap-2 text-xs text-stone-500">
                    <Link to={`/u/${c.author?.username ?? ''}`} className="font-semibold text-stone-800 hover:underline">{displayName(c.author)}</Link>
                    {ago(c.created_at)}
                    {c.user_id === me && (
                      <button type="button" className="ml-auto hover:text-red-700" onClick={() => deleteComment(c.id)}>{t('common.delete')}</button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{c.content}</p>
                </div>
              </li>
            ))}
          </ul>
          <form onSubmit={addComment} className="mt-3 flex gap-2">
            <input className="input" placeholder={t('comments.placeholder')} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
            <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>{t('common.send')}</button>
          </form>
        </div>
      )}
    </article>
  )
}
