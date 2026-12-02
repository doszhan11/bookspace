import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Comment, Post } from '../lib/types'
import { displayName, useFormat } from '../lib/format'
import { useT } from '../i18n'
import { Avatar } from './Avatar'
import { BookCover } from './BookCover'
import { ReportButton } from './ReportButton'

interface Props {
  post: Post
  liked: boolean
  onDeleted?: (id: string) => void
}

/** US-07 / US-08: a post with its book, like button and comments. */
export function PostCard({ post, liked: initialLiked, onDeleted }: Props) {
  const { user } = useAuth()
  const { t } = useT()
  const { ago } = useFormat()
  const me = user!.id
  const [liked, setLiked] = useState(initialLiked)
  const [likes, setLikes] = useState(post.likes_count)
  const [commentCount, setCommentCount] = useState(post.comments_count)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [newComment, setNewComment] = useState('')
  const [busy, setBusy] = useState(false)
  const isOwner = post.user_id === me

  async function toggleLike() {
    if (busy) return
    setBusy(true)
    if (liked) {
      const { error } = await supabase.from('post_likes').delete().eq('post_id', post.id).eq('user_id', me)
      if (!error) { setLiked(false); setLikes((n) => Math.max(0, n - 1)) }
    } else {
      const { error } = await supabase.from('post_likes').insert({ post_id: post.id, user_id: me })
      if (!error) { setLiked(true); setLikes((n) => n + 1) }
    }
    setBusy(false)
  }

  async function loadComments() {
    const { data } = await supabase
      .from('comments')
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .eq('post_id', post.id)
      .order('created_at')
    setComments((data ?? []) as Comment[])
  }

  function toggleComments() {
    const next = !showComments
    setShowComments(next)
    if (next && comments === null) void loadComments()
  }

  async function addComment(e: FormEvent) {
    e.preventDefault()
    const content = newComment.trim()
    if (!content) return
    setBusy(true)
    const { data, error } = await supabase
      .from('comments')
      .insert({ post_id: post.id, user_id: me, content })
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .single()
    setBusy(false)
    if (!error && data) {
      setComments((c) => [...(c ?? []), data as Comment])
      setCommentCount((n) => n + 1)
      setNewComment('')
    }
  }

  async function deleteComment(id: string) {
    const { error } = await supabase.from('comments').delete().eq('id', id)
    if (!error) {
      setComments((c) => (c ?? []).filter((x) => x.id !== id))
      setCommentCount((n) => Math.max(0, n - 1))
    }
  }

  async function deletePost() {
    if (!confirm(t('post.deleteConfirm'))) return
    const { error } = await supabase.from('posts').delete().eq('id', post.id)
    if (!error) onDeleted?.(post.id)
  }

  return (
    <article className="card">
      <header className="flex items-start gap-3">
        <Link to={`/u/${post.author?.username ?? ''}`}>
          <Avatar url={post.author?.avatar_url} name={displayName(post.author)} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/u/${post.author?.username ?? ''}`} className="font-semibold hover:underline">
            {displayName(post.author)}
          </Link>
          <div className="text-xs text-stone-500">
            {ago(post.created_at)}
            {isOwner && <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5">{t(`visibility.${post.visibility}`)}</span>}
          </div>
        </div>
        {isOwner ? (
          <button type="button" className="text-xs text-stone-400 hover:text-red-700" onClick={deletePost}>{t('common.delete')}</button>
        ) : (
          <ReportButton target={{ type: 'post', id: post.id, reportedUserId: post.user_id }} />
        )}
      </header>

      <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{post.content}</p>

      {post.book && (
        <Link to={`/books/${post.book.id}`} className="mt-3 flex items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 p-2 hover:bg-stone-100">
          <BookCover url={post.book.cover_url} title={post.book.title} className="h-14 w-10" />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{post.book.title}</div>
            <div className="truncate text-xs text-stone-500">{post.book.author}</div>
          </div>
        </Link>
      )}

      <footer className="mt-3 flex items-center gap-4 text-sm">
        <button
          type="button"
          onClick={toggleLike}
          className={`flex items-center gap-1 ${liked ? 'text-red-600' : 'text-stone-500 hover:text-red-600'}`}
          aria-pressed={liked}
        >
          <span>{liked ? '♥' : '♡'}</span> {likes}
        </button>
        <button type="button" onClick={toggleComments} className="text-stone-500 hover:text-stone-800">
          💬 {commentCount}
        </button>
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
                    <Link to={`/u/${c.author?.username ?? ''}`} className="font-semibold text-stone-800 hover:underline">
                      {displayName(c.author)}
                    </Link>
                    {ago(c.created_at)}
                    <span className="ml-auto">
                      {c.user_id === me ? (
                        <button type="button" className="hover:text-red-700" onClick={() => deleteComment(c.id)}>{t('common.delete')}</button>
                      ) : (
                        <ReportButton target={{ type: 'comment', id: c.id, reportedUserId: c.user_id }} />
                      )}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{c.content}</p>
                </div>
              </li>
            ))}
          </ul>
          <form onSubmit={addComment} className="mt-3 flex gap-2">
            <input
              className="input"
              placeholder={t('comments.placeholder')}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              maxLength={2000}
            />
            <button type="submit" className="btn-primary" disabled={busy || !newComment.trim()}>{t('common.send')}</button>
          </form>
        </div>
      )}
    </article>
  )
}
