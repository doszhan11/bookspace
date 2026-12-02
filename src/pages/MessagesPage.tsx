import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Conversation, PrivateMessage, Profile } from '../lib/types'
import { displayName, formatDateTime, timeAgo } from '../lib/format'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

type ProfileLite = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
interface Thread extends Conversation {
  other: ProfileLite | null
  last: PrivateMessage | null
  unread: number
}

/** US-10: private, text-only messages between friends. */
export function MessagesPage() {
  const { conversationId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [messages, setMessages] = useState<PrivateMessage[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const loadThreads = useCallback(async () => {
    if (!user) return
    const { data: convs } = await supabase.from('conversations').select('*').order('updated_at', { ascending: false })
    const list = (convs ?? []) as Conversation[]
    if (list.length === 0) { setThreads([]); return }
    const ids = list.map((c) => c.id)
    const [{ data: members }, { data: msgs }] = await Promise.all([
      supabase.from('conversation_members').select('conversation_id, profile:profiles(id,username,display_name,avatar_url)').in('conversation_id', ids).neq('user_id', user.id),
      supabase.from('private_messages').select('*').in('conversation_id', ids).order('created_at', { ascending: false }),
    ])
    const otherBy: Record<string, ProfileLite> = {}
    for (const m of (members ?? []) as unknown as { conversation_id: string; profile: ProfileLite }[]) otherBy[m.conversation_id] = m.profile
    const lastBy: Record<string, PrivateMessage> = {}
    const unreadBy: Record<string, number> = {}
    for (const m of (msgs ?? []) as PrivateMessage[]) {
      if (!lastBy[m.conversation_id]) lastBy[m.conversation_id] = m
      if (m.sender_id !== user.id && !m.read_at) unreadBy[m.conversation_id] = (unreadBy[m.conversation_id] ?? 0) + 1
    }
    setThreads(list.map((c) => ({ ...c, other: otherBy[c.id] ?? null, last: lastBy[c.id] ?? null, unread: unreadBy[c.id] ?? 0 })))
  }, [user])

  const loadMessages = useCallback(async () => {
    if (!user || !conversationId) return
    const { data, error } = await supabase.from('private_messages').select('*').eq('conversation_id', conversationId).order('created_at')
    if (error) { setError(error.message); return }
    const list = (data ?? []) as PrivateMessage[]
    setMessages(list)
    // mark the other side's messages as read
    const unread = list.filter((m) => m.sender_id !== user.id && !m.read_at).map((m) => m.id)
    if (unread.length) {
      await supabase.from('private_messages').update({ read_at: new Date().toISOString() }).in('id', unread)
      setThreads((t) => t && t.map((x) => (x.id === conversationId ? { ...x, unread: 0 } : x)))
    }
  }, [user, conversationId])

  useEffect(() => { void loadThreads() }, [loadThreads])
  useEffect(() => {
    setMessages(null)
    void loadMessages()
    if (!conversationId) return
    // refresh while the chat is open (no realtime required for the MVP)
    const t = setInterval(() => void loadMessages(), 5000)
    return () => clearInterval(t)
  }, [loadMessages, conversationId])
  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }) }, [messages])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!user || !conversationId || !text.trim()) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase
      .from('private_messages')
      .insert({ conversation_id: conversationId, sender_id: user.id, content: text.trim() })
      .select('*')
      .single()
    setBusy(false)
    if (error) { setError(error.message); return }
    setMessages((m) => [...(m ?? []), data as PrivateMessage])
    setText('')
    void loadThreads()
  }

  if (!user || threads === null) return <Spinner />
  const current = threads.find((t) => t.id === conversationId) ?? null

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <aside className={`card p-2 ${conversationId ? 'hidden md:block' : ''}`}>
        <h1 className="px-2 py-1 text-lg font-bold">Messages</h1>
        {threads.length === 0 ? (
          <p className="px-2 py-4 text-sm text-stone-500">No conversations yet. Open a friend's profile and press <b>Message</b>.</p>
        ) : (
          <ul>
            {threads.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/messages/${t.id}`)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-stone-100 ${t.id === conversationId ? 'bg-amber-50' : ''}`}
                >
                  <Avatar url={t.other?.avatar_url} name={displayName(t.other)} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{displayName(t.other)}</span>
                      {t.unread > 0 && <span className="rounded-full bg-amber-700 px-1.5 text-[11px] font-semibold text-white">{t.unread}</span>}
                    </span>
                    <span className="block truncate text-xs text-stone-500">{t.last ? t.last.content : 'No messages yet'}</span>
                  </span>
                  {t.last && <span className="text-[11px] text-stone-400">{timeAgo(t.last.created_at)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className={`card flex min-h-[60vh] flex-col p-0 ${conversationId ? '' : 'hidden md:flex'}`}>
        {!conversationId ? (
          <div className="flex flex-1 items-center justify-center text-sm text-stone-500">Select a conversation</div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-stone-200 px-4 py-3">
              <Link to="/messages" className="btn-secondary px-2 py-1 md:hidden">←</Link>
              {current?.other ? (
                <Link to={`/u/${current.other.username}`} className="flex items-center gap-2 font-semibold hover:underline">
                  <Avatar url={current.other.avatar_url} name={displayName(current.other)} size={32} />
                  {displayName(current.other)}
                </Link>
              ) : (
                <span className="font-semibold">Conversation</span>
              )}
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {error && <Alert kind="error">{error}</Alert>}
              {messages === null && <Spinner />}
              {messages?.length === 0 && <p className="text-center text-sm text-stone-500">Say hello 👋</p>}
              {messages?.map((m) => {
                const mine = m.sender_id === user.id
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-amber-700 text-white' : 'bg-stone-100 text-stone-900'}`}>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <div className={`mt-1 text-[10px] ${mine ? 'text-amber-100' : 'text-stone-500'}`}>
                        {formatDateTime(m.created_at)}{mine && m.read_at ? ' · read' : ''}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-stone-200 p-3">
              <input className="input" placeholder="Write a message…" value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} />
              <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>Send</button>
            </form>
          </>
        )}
      </section>
    </div>
  )
}
