import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Visibility } from '../lib/types'
import { VisibilitySelect } from '../components/VisibilitySelect'
import { Alert } from '../components/Alert'
import { Spinner } from '../components/Spinner'
import { useT, LANGS, type Lang } from '../i18n'

/** Privacy settings: who can see my bookshelf / activity. */
export function SettingsPage() {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const { t, lang, setLang } = useT()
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
      <h1 className="text-2xl font-bold">{t('settings.title')}</h1>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('settings.privacy')}</h2>
        <div>
          <label className="label" htmlFor="activity">{t('settings.activity')}</label>
          <VisibilitySelect id="activity" value={visibility} onChange={save} />
          <p className="mt-1 text-xs text-stone-500">
            {t('settings.activityHint')}
          </p>
        </div>
        {status === 'saved' && <Alert kind="success">{t('settings.saved')}</Alert>}
        {status === 'error' && <Alert kind="error">{t('settings.saveFailed')}</Alert>}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('settings.language')}</h2>
        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <button key={l.code} type="button" className={lang === l.code ? 'btn-primary' : 'btn-secondary'} onClick={() => setLang(l.code as Lang)}>
              {l.label}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">{t('settings.account')}</h2>
        <p className="text-sm text-stone-600">{t('settings.signedInAs')} <span className="font-medium">{user.email}</span></p>
        <div className="flex gap-2">
          <Link to="/profile/edit" className="btn-secondary">{t('profile.edit')}</Link>
          <button type="button" className="btn-danger" onClick={signOut}>{t('common.logout')}</button>
        </div>
      </section>
    </div>
  )
}
