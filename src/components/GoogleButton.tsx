import { useState } from 'react'
import { supabase } from '../lib/supabase'

/** Sign in / sign up through Google (Supabase OAuth). The profile row is created by the same trigger as for email. */
export function GoogleButton({ label = 'Continue with Google' }: { label?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function go() {
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/`, skipBrowserRedirect: true },
    })
    if (error || !data.url) {
      setBusy(false)
      setError(error?.message ?? 'Could not start Google sign-in')
      return
    }
    // Supabase answers 400 when the provider is switched off; check before leaving the page
    try {
      const probe = await fetch(data.url, { redirect: 'manual' })
      if (probe.status === 400) {
        let detail = ''
        try { detail = ((await probe.json()) as { msg?: string }).msg ?? '' } catch { /* not json */ }
        setBusy(false)
        setError(`Google sign-in is not configured yet (${detail || 'provider is not enabled'}). Ask the admin to set up the Google provider in Supabase.`)
        return
      }
    } catch {
      // network / CORS issues: fall through and let the browser try the redirect
    }
    window.location.assign(data.url)
  }

  return (
    <div>
      <button type="button" onClick={go} disabled={busy} className="btn-secondary w-full">
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
        </svg>
        {busy ? 'Redirecting…' : label}
      </button>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  )
}
