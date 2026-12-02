import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookClub, ClubDiscussion, ClubMember, ClubRole } from '../lib/types'
import { displayName, formatDate } from '../lib/format'
import { Avatar } from '../components/Avatar'
import { BadgeIcon } from '../components/BadgeIcon'
import { BookCover } from '../components/BookCover'
import { BookPicker } from '../components/BookPicker'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

type BookLite = Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>

/** US-12: club page - badge, members and roles, join / leave, discussions. */
export function ClubPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [club, setClub] = useState<BookClub | null | undefined>(undefined)
  const [members, setMembers] = useState<ClubMember[]>([])
  const [discussions, setDiscussions] = useState<ClubDiscussion[]>([])
  const [title, setTitle] = useState('')
  const [book, setBook] = useState<BookLite | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editName, setEditName] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    const { data } = await supabase.from('book_clubs').select('*, badge:badges(*)').eq('id', id).maybeSingle()
    const c = (data as BookClub | null) ?? null
    setClub(c)
    if (!c) return
    const [{ data: m }, { data: d }] = await Promise.all([
      supabase.from('club_members').select('*, profile:profiles(id,username,display_name,avatar_url)').eq('club_id', id).order('joined_at'),
      supabase.from('club_discussions').select('*, book:books(id,title,author,cover_url)').eq('club_id', id).order('created_at', { ascending: false }),
    ])
    setMembers((m ?? []) as ClubMember[])
    setDiscussions((d ?? []) as ClubDiscussion[])
  }, [id])

  useEffect(() => { setClub(undefined); void load() }, [load])

  if (!user || club === undefined) return <Spinner />
  if (club === null) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-xl font-bold">Club not found or private</h1>
        <Link to="/clubs" className="btn-secondary mt-4">All clubs</Link>
      </div>
    )
  }

  const me = members.find((m) => m.user_id === user.id) ?? null
  const myRole: ClubRole | null = me?.role ?? null
  const canManage = myRole === 'owner' || myRole === 'mod'

  async function run(fn: () => PromiseLike<{ error: unknown }>) {
    setError(null)
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) setError((error as { message?: string }).message ?? 'Action failed')
    await load()
  }

  const join = () => run(() => supabase.from('club_members').insert({ club_id: club!.id, user_id: user!.id, role: 'member' }))
  const leave = () => { if (confirm('Leave this club?')) void run(() => supabase.from('club_members').delete().eq('id', me!.id)) }
  const setRole = (m: ClubMember, role: ClubRole) => run(() => supabase.from('club_members').update({ role }).eq('id', m.id))
  const kick = (m: ClubMember) => { if (confirm(`Remove ${displayName(m.profile)} from the club?`)) void run(() => supabase.from('club_members').delete().eq('id', m.id)) }
  const toggleVisibility = () => run(() => supabase.from('book_clubs').update({ visibility: club!.visibility === 'public' ? 'private' : 'public' }).eq('id', club!.id))
  const saveName = () => run(async () => {
    const r = await supabase.from('book_clubs').update({ name: (editName ?? '').trim() }).eq('id', club!.id)
    setEditName(null)
    return r
  })
  async function deleteClub() {
    if (!confirm('Delete this club and all its discussions?')) return
    const { error } = await supabase.from('book_clubs').delete().eq('id', club!.id)
    if (error) { setError(error.message); return }
    navigate('/clubs')
  }

  async function createDiscussion(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    await run(() => supabase.from('club_discussions').insert({ club_id: club!.id, created_by: user!.id, book_id: book?.id ?? null, title: title.trim() }))
    setTitle(''); setBook(null)
  }

  return (
    <div className="space-y-5">
      <header className="card flex flex-col gap-4 sm:flex-row sm:items-center">
        <BadgeIcon badge={club.badge} size={72} />
        <div className="min-w-0 flex-1">
          {editName !== null ? (
            <div className="flex gap-2">
              <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={100} />
              <button type="button" className="btn-primary" onClick={saveName} disabled={busy || !editName.trim()}>Save</button>
              <button type="button" className="btn-secondary" onClick={() => setEditName(null)}>Cancel</button>
            </div>
          ) : (
            <h1 className="text-2xl font-bold">{club.name}</h1>
          )}
          <div className="text-sm text-stone-500">
            {club.visibility === 'private' ? '🔒 Private club' : 'Public club'} · {members.length} member{members.length === 1 ? '' : 's'} · created {formatDate(club.created_at)}
            {club.badge && <span> · badge: <b>{club.badge.name}</b>{club.badge.description ? ` - ${club.badge.description}` : ''}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!me && club.visibility === 'public' && <button type="button" className="btn-primary" disabled={busy} onClick={join}>Join club</button>}
          {me && myRole !== 'owner' && <button type="button" className="btn-secondary" disabled={busy} onClick={leave}>Leave</button>}
          {canManage && editName === null && <button type="button" className="btn-secondary" onClick={() => setEditName(club.name)}>Rename</button>}
          {canManage && <button type="button" className="btn-secondary" disabled={busy} onClick={toggleVisibility}>Make {club.visibility === 'public' ? 'private' : 'public'}</button>}
          {myRole === 'owner' && <button type="button" className="btn-danger" onClick={deleteClub}>Delete</button>}
        </div>
      </header>
      {error && <Alert kind="error">{error}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Discussions</h2>
          {me ? (
            <form onSubmit={createDiscussion} className="card space-y-2">
              <input className="input" placeholder="Start a discussion…" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
              <BookPicker value={book} onChange={setBook} placeholder="About a book (optional)…" />
              <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy || !title.trim()}>Create</button></div>
            </form>
          ) : (
            <p className="text-sm text-stone-500">{club.visibility === 'public' ? 'Join the club to start or reply to discussions.' : 'Only members can post here.'}</p>
          )}
          {discussions.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">No discussions yet.</p>
          ) : (
            <ul className="space-y-2">
              {discussions.map((d) => (
                <li key={d.id}>
                  <Link to={`/clubs/${club.id}/discussions/${d.id}`} className="card flex items-center gap-3 hover:border-amber-300 hover:shadow">
                    {d.book ? <BookCover url={d.book.cover_url} title={d.book.title} className="h-14 w-10" /> : <span className="flex h-14 w-10 items-center justify-center rounded bg-stone-100 text-xl">💬</span>}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{d.title}</div>
                      <div className="truncate text-xs text-stone-500">{d.book ? `${d.book.title} · ` : ''}{formatDate(d.created_at)}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="card self-start">
          <h2 className="mb-2 font-semibold">Members</h2>
          <ul className="divide-y divide-stone-100">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2">
                <Link to={`/u/${m.profile?.username ?? ''}`}><Avatar url={m.profile?.avatar_url} name={displayName(m.profile)} size={32} /></Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${m.profile?.username ?? ''}`} className="block truncate text-sm font-medium hover:underline">{displayName(m.profile)}</Link>
                  <span className="text-xs text-stone-500 capitalize">{m.role}</span>
                </div>
                {canManage && m.role !== 'owner' && m.user_id !== user.id && (
                  <div className="flex gap-1">
                    <button type="button" className="btn-secondary px-2 py-1 text-xs" disabled={busy} onClick={() => setRole(m, m.role === 'mod' ? 'member' : 'mod')}>
                      {m.role === 'mod' ? 'Demote' : 'Make mod'}
                    </button>
                    <button type="button" className="btn-danger px-2 py-1 text-xs" disabled={busy} onClick={() => kick(m)}>Remove</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}
