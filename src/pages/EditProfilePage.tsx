import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, ProfileTheme } from '../lib/types'
import { Alert } from '../components/Alert'
import { Avatar } from '../components/Avatar'
import { BookPicker } from '../components/BookPicker'
import { Spinner } from '../components/Spinner'
import { colorFromImage, colorFromString, isValidHex } from '../lib/theme'
import { useT } from '../i18n'

type BookLite = Pick<Book, 'id' | 'title' | 'author' | 'cover_url'>
const USERNAME_RE = /^[a-z0-9_]{3,30}$/

/** US-02 (profile editing, avatar upload) and US-11 (book-themed profile settings). */
export function EditProfilePage() {
  const { user, profile, refreshProfile } = useAuth()
  const { t } = useT()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [currentBook, setCurrentBook] = useState<BookLite | null>(null)
  const [showCurrentBook, setShowCurrentBook] = useState(true)
  const [themeColor, setThemeColor] = useState<string>('')
  const [themeId, setThemeId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!profile) return
    setDisplayName(profile.display_name ?? '')
    setUsername(profile.username)
    setBio(profile.bio ?? '')
    setAvatarUrl(profile.avatar_url)
    setShowCurrentBook(profile.show_current_book)
    setThemeId(profile.active_theme_id)
    if (profile.current_book_id) {
      supabase.from('books').select('id,title,author,cover_url').eq('id', profile.current_book_id).maybeSingle()
        .then(({ data }) => setCurrentBook((data as BookLite | null) ?? null))
    }
    if (profile.active_theme_id) {
      supabase.from('profile_themes').select('*').eq('id', profile.active_theme_id).maybeSingle()
        .then(({ data }) => setThemeColor((data as ProfileTheme | null)?.color_scheme ?? ''))
    }
  }, [profile])

  if (!profile || !user) return <Spinner />

  async function onAvatarChange(file: File | undefined) {
    if (!file) return
    setError(null)
    if (file.size > 2 * 1024 * 1024) { setError(t('editProfile.avatarTooBig')); return }
    setUploading(true)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${user!.id}/${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type })
    if (upErr) { setUploading(false); setError(upErr.message); return }
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    setAvatarUrl(data.publicUrl)
    setUploading(false)
  }

  async function pickCoverColor() {
    if (!currentBook) return
    const fromCover = currentBook.cover_url ? await colorFromImage(currentBook.cover_url) : null
    setThemeColor(fromCover ?? colorFromString(currentBook.id))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaved(false)
    const uname = username.trim().toLowerCase()
    if (!USERNAME_RE.test(uname)) {
      setError(t('signup.usernameRule'))
      return
    }
    setSaving(true)

    // US-11: a theme row belongs to a book; create one when the colour changed
    let activeThemeId: string | null = themeId
    if (currentBook && isValidHex(themeColor)) {
      const { data: existing } = await supabase
        .from('profile_themes')
        .select('id,color_scheme')
        .eq('book_id', currentBook.id)
        .eq('color_scheme', themeColor)
        .limit(1)
        .maybeSingle()
      if (existing) {
        activeThemeId = (existing as { id: string }).id
      } else {
        const { data: created, error: themeErr } = await supabase
          .from('profile_themes')
          .insert({ book_id: currentBook.id, color_scheme: themeColor, background_image_url: currentBook.cover_url, is_visible: true })
          .select('id')
          .single()
        if (themeErr) { setSaving(false); setError(themeErr.message); return }
        activeThemeId = (created as { id: string }).id
      }
    } else if (!currentBook || !themeColor) {
      activeThemeId = null
    }

    const { error: updErr } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim() || null,
        username: uname,
        bio: bio.trim() || null,
        avatar_url: avatarUrl,
        current_book_id: currentBook?.id ?? null,
        show_current_book: showCurrentBook,
        active_theme_id: activeThemeId,
      })
      .eq('id', user!.id)
    setSaving(false)
    if (updErr) {
      setError(updErr.code === '23505' ? t('signup.usernameTaken') : updErr.message)
      return
    }
    await refreshProfile()
    setSaved(true)
    navigate(`/u/${uname}`)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-2xl font-bold">{t('editProfile.title')}</h1>
      <form onSubmit={onSubmit} className="card space-y-5">
        {error && <Alert kind="error">{error}</Alert>}
        {saved && <Alert kind="success">{t('editProfile.saved')}</Alert>}

        <div className="flex items-center gap-4">
          <Avatar url={avatarUrl} name={displayName || username} size={72} />
          <div>
            <label className="btn-secondary cursor-pointer">
              {uploading ? t('editProfile.uploading') : t('editProfile.upload')}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => onAvatarChange(e.target.files?.[0])} disabled={uploading} />
            </label>
            {avatarUrl && (
              <button type="button" className="ml-2 text-sm text-stone-500 hover:text-red-700" onClick={() => setAvatarUrl(null)}>{t('common.remove')}</button>
            )}
            <p className="mt-1 text-xs text-stone-500">{t('editProfile.avatarHint')}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="displayName">{t('auth.displayName')}</label>
            <input id="displayName" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="username">{t('auth.username')}</label>
            <input id="username" className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="bio">{t('editProfile.bio')}</label>
          <textarea id="bio" className="input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} />
        </div>

        <fieldset className="space-y-3 rounded-lg border border-stone-200 p-4">
          <legend className="px-1 text-sm font-semibold">{t('editProfile.themeLegend')}</legend>
          <p className="text-xs text-stone-500">{t('editProfile.themeHint')}</p>
          <BookPicker value={currentBook} onChange={(b) => { setCurrentBook(b); if (!b) setThemeColor('') }} shelfOf={user.id} placeholder={t('editProfile.searchShelf')} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showCurrentBook} onChange={(e) => setShowCurrentBook(e.target.checked)} />
            {t('editProfile.showCurrent')}
          </label>
          {currentBook && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                {t('editProfile.accent')}
                <input type="color" value={isValidHex(themeColor) ? themeColor : '#b45309'} onChange={(e) => setThemeColor(e.target.value)} />
              </label>
              <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={pickCoverColor}>{t('editProfile.useCover')}</button>
              {themeColor && (
                <button type="button" className="text-xs text-stone-500 hover:text-red-700" onClick={() => setThemeColor('')}>{t('editProfile.resetAuto')}</button>
              )}
            </div>
          )}
        </fieldset>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>{t('common.cancel')}</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? t('common.saving') : t('common.save')}</button>
        </div>
      </form>
    </div>
  )
}
