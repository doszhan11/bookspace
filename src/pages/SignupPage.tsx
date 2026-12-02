import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/Alert'
import { AuthShell } from '../components/AuthShell'
import { GoogleButton } from '../components/GoogleButton'

const USERNAME_RE = /^[a-z0-9_]{3,30}$/

/** US-01: register with email + password. Duplicate email shows a clear error. */
export function SignupPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && user) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setInfo(null)
    const uname = username.trim().toLowerCase()
    if (!USERNAME_RE.test(uname)) {
      setError('Username must be 3-30 characters: lowercase letters, digits or underscore.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setBusy(true)
    const { data: taken } = await supabase.from('profiles').select('id').eq('username', uname).maybeSingle()
    if (taken) {
      setBusy(false)
      setError('This username is already taken.')
      return
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: uname, display_name: displayName.trim() || uname } },
    })
    setBusy(false)
    if (error) {
      setError(/already|registered|exists/i.test(error.message) ? 'Email is already registered.' : error.message)
      return
    }
    // With email confirmation enabled Supabase returns a user with no identities for duplicates.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      setError('Email is already registered.')
      return
    }
    if (!data.session) {
      setInfo('Account created. Check your email to confirm it, then log in.')
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <AuthShell title="Create your account" subtitle="Join BookSpace and start your shelf">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="username">Username</label>
          <input id="username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} required placeholder="e.g. abai_reader" autoComplete="username" />
        </div>
        <div>
          <label className="label" htmlFor="displayName">Display name</label>
          <input id="displayName" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="How friends see you" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? 'Creating…' : 'Sign up'}
        </button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />or<span className="h-px flex-1 bg-stone-200" />
      </div>
      <GoogleButton label="Sign up with Google" />
      <p className="mt-4 text-center text-sm text-stone-600">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-amber-800 hover:underline">Log in</Link>
      </p>
    </AuthShell>
  )
}
