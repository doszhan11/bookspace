import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/Alert'
import { AuthShell } from '../components/AuthShell'
import { GoogleButton } from '../components/GoogleButton'
import { useT } from '../i18n'

const USERNAME_RE = /^[a-z0-9_]{3,30}$/

/** US-01: register with email + password. Duplicate email shows a clear error. */
export function SignupPage() {
  const { user, loading } = useAuth()
  const { t } = useT()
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
      setError(t('signup.usernameRule'))
      return
    }
    if (password.length < 8) {
      setError(t('signup.passwordRule'))
      return
    }
    setBusy(true)
    const { data: taken } = await supabase.from('profiles').select('id').eq('username', uname).maybeSingle()
    if (taken) {
      setBusy(false)
      setError(t('signup.usernameTaken'))
      return
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: uname, display_name: displayName.trim() || uname } },
    })
    setBusy(false)
    if (error) {
      setError(/already|registered|exists/i.test(error.message) ? t('signup.emailTaken') : error.message)
      return
    }
    // With email confirmation enabled Supabase returns a user with no identities for duplicates.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      setError(t('signup.emailTaken'))
      return
    }
    if (!data.session) {
      setInfo(t('signup.checkEmail'))
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <AuthShell title={t('signup.title')} subtitle={t('signup.subtitle')}>
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}
        <div>
          <label className="label" htmlFor="email">{t('auth.email')}</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="username">{t('auth.username')}</label>
          <input id="username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} required placeholder={t('auth.usernamePlaceholder')} autoComplete="username" />
        </div>
        <div>
          <label className="label" htmlFor="displayName">{t('auth.displayName')}</label>
          <input id="displayName" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('auth.displayNamePlaceholder')} />
        </div>
        <div>
          <label className="label" htmlFor="password">{t('auth.password')}</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? t('signup.busy') : t('signup.button')}
        </button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />{t('common.or')}<span className="h-px flex-1 bg-stone-200" />
      </div>
      <GoogleButton label={t('signup.google')} />
      <p className="mt-4 text-center text-sm text-stone-600">
        {t('signup.haveAccount')}{' '}
        <Link to="/login" className="font-medium text-amber-800 hover:underline">{t('signup.login')}</Link>
      </p>
    </AuthShell>
  )
}
