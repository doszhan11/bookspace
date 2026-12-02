import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { BookClub } from '../lib/types'
import { BadgeIcon } from '../components/BadgeIcon'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'

type ClubRow = BookClub & { members: { count: number }[] }

/** US-12: list of clubs (public + mine) and club creation with a badge. */
export function ClubsPage() {
  const { user } = useAuth()
  const [clubs, setClubs] = useState<ClubRow[] | null>(null)
  const [myClubIds, setMyClubIds] = useState<Set<string>>(new Set())
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [badgeName, setBadgeName] = useState('')
  const [badgeDesc, setBadgeDesc] = useState('')
  const [badgeImage, setBadgeImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const [{ data }, { data: mine }] = await Promise.all([
      supabase.from('book_clubs').select('*, badge:badges(*), members:club_members(count)').order('created_at', { ascending: false }),
      supabase.from('club_members').select('club_id').eq('user_id', user!.id),
    ])
    setClubs((data ?? []) as ClubRow[])
    setMyClubIds(new Set(((mine ?? []) as { club_id: string }[]).map((m) => m.club_id)))
  }
  useEffect(() => { if (user) void load() }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    let badgeId: string | null = null
    if (badgeName.trim()) {
      const { data: badge, error: bErr } = await supabase
        .from('badges')
        .insert({ name: badgeName.trim(), description: badgeDesc.trim() || null, image_url: badgeImage.trim() || null })
        .select('id')
        .single()
      if (bErr) { setBusy(false); setError(bErr.message); return }
      badgeId = (badge as { id: string }).id
    }
    const { error } = await supabase.from('book_clubs').insert({ owner_id: user.id, name: name.trim(), visibility, badge_id: badgeId })
    setBusy(false)
    if (error) { setError(error.message); return }
    setShowForm(false)
    setName(''); setBadgeName(''); setBadgeDesc(''); setBadgeImage('')
    await load()
  }

  if (!user || clubs === null) return <Spinner />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Book clubs</h1>
        <button type="button" className="btn-primary" onClick={() => setShowForm((s) => !s)}>{showForm ? 'Close' : '+ Create club'}</button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}

      {showForm && (
        <form onSubmit={create} className="card grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">Club name</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder="e.g. Classics" />
          </div>
          <div>
            <label className="label" htmlFor="vis">Visibility</label>
            <select id="vis" className="input" value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
              <option value="public">Public - anyone can join</option>
              <option value="private">Private - members only</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="badge">Badge name</label>
            <input id="badge" className="input" value={badgeName} onChange={(e) => setBadgeName(e.target.value)} maxLength={50} placeholder="e.g. Classics" />
          </div>
          <div>
            <label className="label" htmlFor="badgeDesc">Badge description</label>
            <input id="badgeDesc" className="input" value={badgeDesc} onChange={(e) => setBadgeDesc(e.target.value)} maxLength={300} />
          </div>
          <div>
            <label className="label" htmlFor="badgeImage">Badge image URL (optional)</label>
            <input id="badgeImage" type="url" className="input" value={badgeImage} onChange={(e) => setBadgeImage(e.target.value)} placeholder="https://…" />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create club'}</button>
          </div>
        </form>
      )}

      {clubs.length === 0 ? (
        <p className="py-10 text-center text-stone-500">No clubs yet. Create the first one!</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clubs.map((c) => (
            <li key={c.id}>
              <Link to={`/clubs/${c.id}`} className="card flex items-center gap-3 hover:border-amber-300 hover:shadow">
                <BadgeIcon badge={c.badge} size={48} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{c.name}</div>
                  <div className="text-xs text-stone-500">
                    {c.visibility === 'private' ? '🔒 Private' : 'Public'} · {c.members?.[0]?.count ?? 0} member{(c.members?.[0]?.count ?? 0) === 1 ? '' : 's'}
                    {myClubIds.has(c.id) && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">Joined</span>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
