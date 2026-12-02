import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { ClubDiscussion, ClubMessage, ClubRole } from '../lib/types'
import { displayName, useFormat } from '../lib/format'
import { useT } from '../i18n'
import { Avatar } from '../components/Avatar'
import { BookCover } from '../components/BookCover'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

/** US-12: messages inside a club discussion (members write, club visibility applies to reading). */
export function DiscussionPage() {
  const { id: clubId, discussionId } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const { dateTime } = useFormat()
  const [discussion, setDiscussion] = useState<(ClubDiscussion & { club: { id: string; name: string } }) | null | undefined>(undefined)
  const [messages, setMessages] = useState<ClubMessage[] | null>(null)
  const [myRole, setMyRole] = useState<ClubRole | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const loadMessages = useCallback(async () => {
    if (!discussionId) return
    const { data } = await supabase
      .from('club_messages')
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .eq('discussion_id', discussionId)
      .order('created_at')
    setMessages((data ?? []) as ClubMessage[])
  }, [discussionId])

  useEffect(() => {
    if (!discussionId || !clubId || !user) return
    let active = true
    ;(async () => {
      const [{ data: d }, { data: m }] = await Promise.all([
        supabase.from('club_discussions').select('*, book:books(id,title,author,cover_url), club:book_clubs(id,name)').eq('id', discussionId).maybeSingle(),
        supabase.from('club_members').select('role').eq('club_id', clubId).eq('user_id', user.id).maybeSingle(),
      ])
      if (!active) return
      setDiscussion((d as typeof discussion) ?? null)
      setMyRole(((m as { role: ClubRole } | null)?.role) ?? null)
      await loadMessages()
    })()
    const t = setInterval(() => void loadMessages(), 8000)
    return () => { active = false; clearInterval(t) }
  }, [discussionId, clubId, user, loadMessages])
  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }) }, [messages])

  if (discussion === undefined) return <Spinner />
  if (discussion === null) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-bold">{t('discussion.notFound')}</h1>
        <Link to="/clubs" className="btn-secondary mt-4">{t('club.all')}</Link>
      </div>
    )
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!user || !text.trim()) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase
      .from('club_messages')
      .insert({ discussion_id: discussion!.id, user_id: user.id, content: text.trim() })
      .select('*, author:profiles(id,username,display_name,avatar_url)')
      .single()
    setBusy(false)
    if (error) { setError(error.message); return }
    setMessages((m) => [...(m ?? []), data as ClubMessage])
    setText('')
  }

  async function remove(m: ClubMessage) {
    const { error } = await supabase.from('club_messages').delete().eq('id', m.id)
    if (!error) setMessages((list) => (list ?? []).filter((x) => x.id !== m.id))
  }

  const canDelete = (m: ClubMessage) => m.user_id === user!.id || myRole === 'owner' || myRole === 'mod'

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <nav className="text-sm text-stone-500">
        <Link to="/clubs" className="hover:underline">{t('nav.clubs')}</Link> / <Link to={`/clubs/${discussion.club?.id ?? clubId}`} className="hover:underline">{discussion.club?.name ?? ''}</Link>
      </nav>
      <header className="card flex items-center gap-3">
        {discussion.book && (
          <Link to={`/books/${discussion.book.id}`}><BookCover url={discussion.book.cover_url} title={discussion.book.title} className="h-16 w-11" /></Link>
        )}
        <div>
          <h1 className="text-xl font-bold">{discussion.title}</h1>
          {discussion.book && <Link to={`/books/${discussion.book.id}`} className="text-sm text-stone-600 hover:underline">{discussion.book.title} · {discussion.book.author}</Link>}
        </div>
      </header>
      {error && <Alert kind="error">{error}</Alert>}

      <section className="card space-y-3">
        {messages === null && <Spinner />}
        {messages?.length === 0 && <p className="text-center text-sm text-stone-500">{t('discussion.noMessages')}</p>}
        {messages?.map((m) => (
          <div key={m.id} className="flex gap-3">
            <Link to={`/u/${m.author?.username ?? ''}`}><Avatar url={m.author?.avatar_url} name={displayName(m.author)} size={32} /></Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Link to={`/u/${m.author?.username ?? ''}`} className="font-semibold text-stone-800 hover:underline">{displayName(m.author)}</Link>
                {dateTime(m.created_at)}
                {canDelete(m) && <button type="button" className="ml-auto hover:text-red-700" onClick={() => remove(m)}>{t('common.delete')}</button>}
              </div>
              <p className="whitespace-pre-wrap text-sm">{m.content}</p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </section>

      {myRole ? (
        <form onSubmit={send} className="flex gap-2">
          <input className="input" placeholder={t('messages.placeholder')} value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} />
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>{t('common.send')}</button>
        </form>
      ) : (
        <p className="text-center text-sm text-stone-500">{t('discussion.joinToTakePart')}</p>
      )}
    </div>
  )
}
