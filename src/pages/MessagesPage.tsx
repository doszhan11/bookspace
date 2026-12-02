import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Conversation, Friendship, PrivateMessage, Profile } from '../lib/types'
import { displayName, useFormat } from '../lib/format'
import { useT } from '../i18n'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

type ProfileLite = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
interface Thread extends Conversation {
  other: ProfileLite | null
  last: PrivateMessage | null
  unread: number
}
type FriendRow = Friendship & { requester: ProfileLite; addressee: ProfileLite }

const FRIEND_SELECT = '*, requester:profiles!friendships_requester_id_fkey(id,username,display_name,avatar_url), addressee:profiles!friendships_addressee_id_fkey(id,username,display_name,avatar_url)'

/** US-10: private, text-only messages between friends. Friends without a chat yet are listed below the threads. */
export function MessagesPage() {
  const { conversationId } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const { ago, dateTime } = useFormat()
  const navigate = useNavigate()
  const [threads, setThreads] = useState<Thread[] | null>(null)
  const [friends, setFriends] = useState<ProfileLite[]>([])
  const [messages, setMessages] = useState<PrivateMessage[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const loadThreads = useCallback(async () => {
    if (!user) return
    const [{ data: convs }, { data: fr }] = await Promise.all([
      supabase.from('conversations').select('*').order('updated_at', { ascending: false }),
      supabase.from('friendships').select(FRIEND_SELECT).eq('status', 'accepted'),
    ])
    setFriends(
      ((fr ?? []) as FriendRow[]).map((r) => (r.requester_id === user.id ? r.addressee : r.requester)).filter(Boolean),
    )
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
    const unread = list.filter((m) => m.sender_id !== user.id && !m.read_at).map((m) => m.id)
    if (unread.length) {
      await supabase.from('private_messages').update({ read_at: new Date().toISOString() }).in('id', unread)
      setThreads((th) => th && th.map((x) => (x.id === conversationId ? { ...x, unread: 0 } : x)))
    }
  }, [user, conversationId])

  useEffect(() => { void loadThreads() }, [loadThreads])
  useEffect(() => {
    setMessages(null)
    void loadMessages()
    if (!conversationId) return
    const timer = setInterval(() => void loadMessages(), 5000)
    return () => clearInterval(timer)
  }, [loadMessages, conversationId])
  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }) }, [messages])

  async function openChatWith(friendId: string) {
    setError(null)
    const { data, error } = await supabase.rpc('get_or_create_direct_conversation', { other_user: friendId })
    if (error) { setError(error.message); return }
    await loadThreads()
    navigate(`/messages/${data as string}`)
  }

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
  const current = threads.find((th) => th.id === conversationId) ?? null
  const chattedIds = new Set(threads.map((th) => th.other?.id).filter(Boolean))
  const friendsWithoutChat = friends.filter((f) => !chattedIds.has(f.id))

  return (
    <div className="grid gap-4 md:grid-cols-[300px_1fr]">
      <aside className={`card space-y-3 p-2 ${conversationId ? 'hidden md:block' : ''}`}>
        <h1 className="px-2 pt-1 text-lg font-bold">{t('messages.title')}</h1>
        {threads.length === 0 ? (
          <p className="px-2 text-sm text-stone-500">{t('messages.none')}</p>
        ) : (
          <ul>
            {threads.map((th) => (
              <li key={th.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/messages/${th.id}`)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-stone-100 ${th.id === conversationId ? 'bg-amber-50' : ''}`}
                >
                  <Avatar url={th.other?.avatar_url} name={displayName(th.other)} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{displayName(th.other)}</span>
                      {th.unread > 0 && <span className="rounded-full bg-amber-700 px-1.5 text-[11px] font-semibold text-white">{th.unread}</span>}
                    </span>
                    <span className="block truncate text-xs text-stone-500">{th.last ? th.last.content : t('messages.noMessages')}</span>
                  </span>
                  {th.last && <span className="text-[11px] text-stone-400">{ago(th.last.created_at)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-stone-100 pt-2">
          <h2 className="px-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">{t('messages.friends')}</h2>
          {friends.length === 0 ? (
            <p className="px-2 py-2 text-sm text-stone-500">
              <Link to="/friends" className="text-amber-800 underline">{t('messages.noFriends')}</Link>
            </p>
          ) : friendsWithoutChat.length === 0 ? null : (
            <ul>
              {friendsWithoutChat.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => openChatWith(f.id)}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-stone-100"
                  >
                    <Avatar url={f.avatar_url} name={displayName(f)} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{displayName(f)}</span>
                      <span className="block truncate text-xs text-stone-500">@{f.username}</span>
                    </span>
                    <span className="text-xs text-amber-800">{t('messages.newChat')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className={`card flex min-h-[60vh] flex-col p-0 ${conversationId ? '' : 'hidden md:flex'}`}>
        {!conversationId ? (
          <div className="flex flex-1 items-center justify-center text-sm text-stone-500">{t('messages.select')}</div>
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
                <span className="font-semibold">{t('messages.conversation')}</span>
              )}
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {error && <Alert kind="error">{error}</Alert>}
              {messages === null && <Spinner />}
              {messages?.length === 0 && <p className="text-center text-sm text-stone-500">{t('messages.sayHello')}</p>}
              {messages?.map((m) => {
                const mine = m.sender_id === user.id
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-amber-700 text-white' : 'bg-stone-100 text-stone-900'}`}>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                      <div className={`mt-1 text-[10px] ${mine ? 'text-amber-100' : 'text-stone-500'}`}>
                        {dateTime(m.created_at)}{mine && m.read_at ? ` · ${t('messages.read')}` : ''}
                      </div>
                    </div>
                  </div>
                )
              })}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-stone-200 p-3">
              <input className="input" placeholder={t('messages.placeholder')} value={text} onChange={(e) => setText(e.target.value)} maxLength={5000} />
              <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>{t('common.send')}</button>
            </form>
          </>
        )}
        {error && !conversationId && <div className="p-3"><Alert kind="error">{error}</Alert></div>}
      </section>
    </div>
  )
}
