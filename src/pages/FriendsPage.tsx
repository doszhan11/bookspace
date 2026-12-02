import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Friendship, Profile } from '../lib/types'
import { acceptFriendRequest, rejectFriendRequest, removeFriendship, sendFriendRequest } from '../lib/friends'
import { displayName } from '../lib/format'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'
import { Alert } from '../components/Alert'
import { useT } from '../i18n'

type ProfileLite = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>
type Row = Friendship & { requester: ProfileLite; addressee: ProfileLite }

const SELECT = '*, requester:profiles!friendships_requester_id_fkey(id,username,display_name,avatar_url), addressee:profiles!friendships_addressee_id_fkey(id,username,display_name,avatar_url)'

/** US-06: friends list, incoming / outgoing requests, blocked users, people search. */
export function FriendsPage() {
  const { user } = useAuth()
  const { t } = useT()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ProfileLite[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase.from('friendships').select(SELECT).order('updated_at', { ascending: false })
    if (error) { setError(error.message); return }
    setRows((data ?? []) as Row[])
  }, [user])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const q = query.trim().toLowerCase()
    if (!q) { setResults(null); return }
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id,username,display_name,avatar_url')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .neq('id', user!.id)
        .limit(10)
      setResults((data ?? []) as ProfileLite[])
    }, 250)
    return () => clearTimeout(t)
  }, [query, user])

  if (!user || rows === null) return <Spinner />

  const other = (r: Row) => (r.requester_id === user.id ? r.addressee : r.requester)
  const friends = rows.filter((r) => r.status === 'accepted')
  const incoming = rows.filter((r) => r.status === 'pending' && r.addressee_id === user.id)
  const outgoing = rows.filter((r) => r.status === 'pending' && r.requester_id === user.id)
  const blocked = rows.filter((r) => r.status === 'blocked' && r.requester_id === user.id)
  const relatedIds = new Set(rows.map((r) => other(r).id))

  async function run(fn: () => Promise<{ error: unknown }>) {
    setError(null)
    const { error } = await fn()
    if (error) setError((error as { message?: string }).message ?? t('friends.actionFailed'))
    await load()
  }

  const Person = ({ p, children }: { p: ProfileLite; children?: React.ReactNode }) => (
    <li className="flex items-center gap-3 py-2">
      <Link to={`/u/${p.username}`}><Avatar url={p.avatar_url} name={displayName(p)} size={40} /></Link>
      <div className="min-w-0 flex-1">
        <Link to={`/u/${p.username}`} className="font-medium hover:underline">{displayName(p)}</Link>
        <div className="truncate text-xs text-stone-500">@{p.username}</div>
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  )

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">{t('friends.title')}</h1>
      {error && <Alert kind="error">{error}</Alert>}

      <section className="card">
        <label className="label" htmlFor="people">{t('friends.find')}</label>
        <input id="people" className="input" placeholder={t('friends.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        {results && (
          <ul className="mt-2 divide-y divide-stone-100">
            {results.length === 0 && <li className="py-2 text-sm text-stone-500">{t('friends.noUsers')}</li>}
            {results.map((p) => (
              <Person key={p.id} p={p}>
                {relatedIds.has(p.id) ? (
                  <Link to={`/u/${p.username}`} className="btn-secondary">{t('friends.view')}</Link>
                ) : (
                  <button type="button" className="btn-primary" onClick={() => run(() => sendFriendRequest(user.id, p.id))}>{t('profile.addFriend')}</button>
                )}
              </Person>
            ))}
          </ul>
        )}
      </section>

      {incoming.length > 0 && (
        <section className="card">
          <h2 className="font-semibold">{t('friends.requests')} <span className="text-stone-400">({incoming.length})</span></h2>
          <ul className="divide-y divide-stone-100">
            {incoming.map((r) => (
              <Person key={r.id} p={other(r)}>
                <button type="button" className="btn-primary" onClick={() => run(() => acceptFriendRequest(r.id))}>{t('friends.accept')}</button>
                <button type="button" className="btn-secondary" onClick={() => run(() => rejectFriendRequest(r.id))}>{t('friends.reject')}</button>
              </Person>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="font-semibold">{t('friends.mine')} <span className="text-stone-400">({friends.length})</span></h2>
        {friends.length === 0 ? (
          <p className="py-2 text-sm text-stone-500">{t('friends.none')}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {friends.map((r) => (
              <Person key={r.id} p={other(r)}>
                <Link to={`/u/${other(r).username}`} className="btn-secondary">{t('friends.profile')}</Link>
                <button type="button" className="btn-danger" onClick={() => { if (confirm(t('friends.unfriendConfirm'))) void run(() => removeFriendship(r.id)) }}>{t('profile.unfriend')}</button>
              </Person>
            ))}
          </ul>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="card">
          <h2 className="font-semibold">{t('friends.sent')}</h2>
          <ul className="divide-y divide-stone-100">
            {outgoing.map((r) => (
              <Person key={r.id} p={other(r)}>
                <button type="button" className="btn-secondary" onClick={() => run(() => removeFriendship(r.id))}>{t('common.cancel')}</button>
              </Person>
            ))}
          </ul>
        </section>
      )}

      {blocked.length > 0 && (
        <section className="card">
          <h2 className="font-semibold">{t('friends.blocked')}</h2>
          <ul className="divide-y divide-stone-100">
            {blocked.map((r) => (
              <Person key={r.id} p={other(r)}>
                <button type="button" className="btn-secondary" onClick={() => run(() => removeFriendship(r.id))}>{t('profile.unblock')}</button>
              </Person>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
