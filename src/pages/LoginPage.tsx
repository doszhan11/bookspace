import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/Alert'
import { AuthShell } from '../components/AuthShell'
import { GoogleButton } from '../components/GoogleButton'
import { useT } from '../i18n'

/** US-01: log in with email and password. */
export function LoginPage() {
  const { user, loading } = useAuth()
  const { t } = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && user) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(error.message === 'Invalid login credentials' ? t('login.wrong') : error.message)
      return
    }
    const from = (location.state as { from?: string } | null)?.from
    navigate(from && from !== '/login' ? from : '/', { replace: true })
  }

  return (
    <AuthShell title={t('login.title')} subtitle={t('login.subtitle')}>
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div>
          <label className="label" htmlFor="email">{t('auth.email')}</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">{t('auth.password')}</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? t('login.busy') : t('login.button')}
        </button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />{t('common.or')}<span className="h-px flex-1 bg-stone-200" />
      </div>
      <GoogleButton label={t('login.google')} />
      <p className="mt-4 text-center text-sm text-stone-600">
        {t('login.newHere')}{' '}
        <Link to="/signup" className="font-medium text-amber-800 hover:underline">{t('login.createAccount')}</Link>
      </p>
    </AuthShell>
  )
}
