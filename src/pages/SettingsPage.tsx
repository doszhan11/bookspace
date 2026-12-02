import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Visibility } from '../lib/types'
import { VisibilitySelect } from '../components/VisibilitySelect'
import { Alert } from '../components/Alert'
import { Spinner } from '../components/Spinner'

/** Privacy settings: who can see my bookshelf / activity. */
export function SettingsPage() {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  useEffect(() => {
    if (profile) setVisibility(profile.activity_visibility)
  }, [profile])

  if (!profile || !user) return <Spinner />

  async function save(v: Visibility) {
    setVisibility(v)
    setStatus('saving')
    const { error } = await supabase.from('profiles').update({ activity_visibility: v }).eq('id', user!.id)
    if (error) { setStatus('error'); return }
    await refreshProfile()
    setStatus('saved')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      <section className="card space-y-3">
        <h2 className="font-semibold">Privacy</h2>
        <div>
          <label className="label" htmlFor="activity">Who can see my bookshelf and activity</label>
          <VisibilitySelect id="activity" value={visibility} onChange={save} />
          <p className="mt-1 text-xs text-stone-500">
            Reading progress and posts have their own visibility, set when you add them.
          </p>
        </div>
        {status === 'saved' && <Alert kind="success">Saved.</Alert>}
        {status === 'error' && <Alert kind="error">Could not save.</Alert>}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Account</h2>
        <p className="text-sm text-stone-600">Signed in as <span className="font-medium">{user.email}</span></p>
        <div className="flex gap-2">
          <Link to="/profile/edit" className="btn-secondary">Edit profile</Link>
          <button type="button" className="btn-danger" onClick={signOut}>Log out</button>
        </div>
      </section>
    </div>
  )
}
