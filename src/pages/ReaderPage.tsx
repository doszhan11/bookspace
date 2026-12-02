import { useCallback, useEffect, useRef, useState, type JSX, type TouchEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Book, BookPage, Bookmark, BookshelfItem, NoteColor, ReadingNote, ReadingProgress } from '../lib/types'
import { fetchHeadings, fetchPage, NOTE_COLORS } from '../lib/reader'
import { Spinner } from '../components/Spinner'
import { useT } from '../i18n'

type Theme = 'light' | 'sepia' | 'dark'
type Panel = 'contents' | 'notes' | 'settings' | null
interface Prefs { theme: Theme; size: number }

const PREFS_KEY = 'bookspace.reader'
const SIZES = [16, 18, 20, 22, 24]
const THEMES: Theme[] = ['light', 'sepia', 'dark']

// colours per theme: page background, bars, secondary text, side panel
const THEME: Record<Theme, { page: string; bar: string; muted: string; panel: string; btn: string }> = {
  light: {
    page: 'bg-[#fdfbf7] text-stone-900',
    bar: 'border-stone-200 bg-white/95 text-stone-700',
    muted: 'text-stone-500',
    panel: 'border-stone-200 bg-white text-stone-900',
    btn: 'border-stone-300 hover:bg-stone-100',
  },
  sepia: {
    page: 'bg-[#f3e9d2] text-[#43361f]',
    bar: 'border-[#d8c9a3] bg-[#ebdfc3]/95 text-[#5a4a2c]',
    muted: 'text-[#8b7a55]',
    panel: 'border-[#d8c9a3] bg-[#f7efdc] text-[#43361f]',
    btn: 'border-[#c9b88f] hover:bg-[#e3d5b3]',
  },
  dark: {
    page: 'bg-stone-900 text-stone-200',
    bar: 'border-stone-700 bg-stone-900/95 text-stone-300',
    muted: 'text-stone-500',
    panel: 'border-stone-700 bg-stone-800 text-stone-100',
    btn: 'border-stone-600 hover:bg-stone-700',
  },
}
const NOTE_STYLE: Record<NoteColor, string> = {
  amber: 'border-amber-300 bg-amber-50',
  green: 'border-green-300 bg-green-50',
  blue: 'border-sky-300 bg-sky-50',
  pink: 'border-pink-300 bg-pink-50',
}
const MARK: Record<NoteColor, string> = {
  amber: 'rgba(251, 191, 36, 0.45)',
  green: 'rgba(74, 222, 128, 0.45)',
  blue: 'rgba(56, 189, 248, 0.45)',
  pink: 'rgba(244, 114, 182, 0.45)',
}
const DOT: Record<NoteColor, string> = { amber: 'bg-amber-400', green: 'bg-green-400', blue: 'bg-sky-400', pink: 'bg-pink-400' }

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>
      if (p.theme && THEMES.includes(p.theme) && typeof p.size === 'number') return { theme: p.theme, size: p.size }
    }
  } catch { /* ignore broken prefs */ }
  return { theme: 'light', size: 18 }
}

interface Draft { content: string; quote: string | null; color: NoteColor; editingId: string | null }

/**
 * Online reader (MyBook style): one stored page at a time, previous/next,
 * slider, contents, bookmarks, notes with quotes, font size and theme.
 * The current page is saved to reading_progress (US-05).
 */
export function ReaderPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useT()
  const [params, setParams] = useSearchParams()

  const [book, setBook] = useState<Book | null | undefined>(undefined)
  const [page, setPage] = useState(1)
  const [row, setRow] = useState<BookPage | null>(null)
  const [pageLoading, setPageLoading] = useState(false)
  const [headings, setHeadings] = useState<{ page_number: number; heading: string }[]>([])
  const [notes, setNotes] = useState<ReadingNote[]>([])
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([])
  const [panel, setPanel] = useState<Panel>(params.get('notes') ? 'notes' : null)
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs)
  const [selection, setSelection] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [markedRead, setMarkedRead] = useState(false)
  const [focusNote, setFocusNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const progressRef = useRef<ReadingProgress | null>(null)
  const shelfRef = useRef<BookshelfItem | null>(null)
  const cache = useRef(new Map<number, BookPage>())
  const saveTimer = useRef<number | null>(null)
  const touchX = useRef<number | null>(null)
  const mainRef = useRef<HTMLElement>(null)
  const total = book?.text_pages ?? 0

  // ---- initial load -------------------------------------------------------
  useEffect(() => {
    if (!id || !user) return
    let active = true
    ;(async () => {
      const { data } = await supabase.from('books').select('*').eq('id', id).maybeSingle()
      if (!active) return
      const b = (data as Book | null) ?? null
      setBook(b)
      if (!b || b.text_pages === 0) return
      const [{ data: prog }, { data: shelf }, hs, { data: ns }, { data: bms }] = await Promise.all([
        supabase.from('reading_progress').select('*').eq('user_id', user.id).eq('book_id', id).maybeSingle(),
        supabase.from('bookshelf_items').select('*').eq('user_id', user.id).eq('book_id', id).maybeSingle(),
        fetchHeadings(id),
        supabase.from('reading_notes').select('*').eq('user_id', user.id).eq('book_id', id).order('page_number').order('created_at'),
        supabase.from('bookmarks').select('*').eq('user_id', user.id).eq('book_id', id).order('page_number'),
      ])
      if (!active) return
      progressRef.current = (prog as ReadingProgress | null) ?? null
      shelfRef.current = (shelf as BookshelfItem | null) ?? null
      setHeadings(hs)
      setNotes((ns ?? []) as ReadingNote[])
      setBookmarks((bms ?? []) as Bookmark[])

      // where to open: ?page= wins, then the saved position (only if it was tracked in online pages)
      const fromUrl = parseInt(params.get('page') ?? '', 10)
      const saved = progressRef.current
      let start = 1
      if (Number.isFinite(fromUrl) && fromUrl >= 1) start = fromUrl
      else if (saved && saved.total_pages === b.text_pages && saved.current_page >= 1) start = saved.current_page
      setPage(Math.min(Math.max(start, 1), b.text_pages))

      // opening a book puts it on the shelf as "Reading" unless it is already there
      if (!shelfRef.current) {
        const { data: created } = await supabase
          .from('bookshelf_items')
          .insert({ user_id: user.id, book_id: id, status: 'reading' })
          .select('*')
          .single()
        if (created) shelfRef.current = created as BookshelfItem
      }
    })()
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user])

  // ---- progress -----------------------------------------------------------
  const saveProgress = useCallback(async (p: number) => {
    if (!user || !book || book.text_pages === 0) return
    const existing = progressRef.current
    if (existing) {
      if (existing.current_page === p && existing.total_pages === book.text_pages) return
      const { data } = await supabase
        .from('reading_progress')
        .update({ current_page: p, total_pages: book.text_pages })
        .eq('id', existing.id)
        .select('*')
        .single()
      if (data) progressRef.current = data as ReadingProgress
    } else {
      const { data } = await supabase
        .from('reading_progress')
        .insert({ user_id: user.id, book_id: book.id, current_page: p, total_pages: book.text_pages, visibility: 'public' })
        .select('*')
        .single()
      if (data) progressRef.current = data as ReadingProgress
    }
  }, [user, book])

  // ---- page loading -------------------------------------------------------
  useEffect(() => {
    if (!book || total === 0) return
    let active = true
    const cached = cache.current.get(page)
    if (cached) setRow(cached)
    else {
      setPageLoading(true)
      fetchPage(book.id, page)
        .then((r) => {
          if (!active) return
          if (r) cache.current.set(page, r)
          setRow(r)
        })
        .catch((e: Error) => active && setError(e.message))
        .finally(() => active && setPageLoading(false))
    }
    // the next page is fetched ahead so turning feels instant
    if (page < total && !cache.current.has(page + 1)) {
      fetchPage(book.id, page + 1).then((r) => { if (r) cache.current.set(page + 1, r) }).catch(() => undefined)
    }
    window.scrollTo({ top: 0 })
    setSelection('')
    setParams((prev) => { const n = new URLSearchParams(prev); n.set('page', String(page)); return n }, { replace: true })
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { void saveProgress(page) }, 800)
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, book, total])

  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  }, [prefs])

  // a click on a highlight opens the panel and scrolls to its note
  useEffect(() => {
    if (panel === 'notes' && focusNote) {
      document.getElementById(`note-${focusNote}`)?.scrollIntoView({ block: 'center' })
    }
  }, [panel, focusNote])

  const go = useCallback((p: number) => {
    if (total === 0) return
    setPage(Math.min(Math.max(p, 1), total))
  }, [total])

  // arrow keys turn pages when no field is focused
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toLowerCase()
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') go(page + 1)
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(page - 1)
      if (e.key === 'Escape') setPanel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, page])

  function captureSelection() {
    const s = window.getSelection()?.toString().trim() ?? ''
    setSelection(s.slice(0, 2000))
  }

  // keyboard (shift + arrows) and drag-extended selections never fire mouseup on the text,
  // so the current selection inside the page is tracked here as well
  useEffect(() => {
    const onChange = () => {
      const sel = window.getSelection()
      const text = sel?.toString().trim() ?? ''
      if (!text || !sel?.anchorNode || !mainRef.current?.contains(sel.anchorNode)) return
      setSelection(text.slice(0, 2000))
    }
    document.addEventListener('selectionchange', onChange)
    return () => document.removeEventListener('selectionchange', onChange)
  }, [])
  function onTouchStart(e: TouchEvent) { touchX.current = e.touches[0]?.clientX ?? null }
  function onTouchEnd(e: TouchEvent) {
    captureSelection()
    if (touchX.current === null) return
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current
    touchX.current = null
    if (window.getSelection()?.toString().trim()) return
    if (dx < -70) go(page + 1)
    if (dx > 70) go(page - 1)
  }

  // ---- notes & bookmarks --------------------------------------------------
  function startNote(quote: string | null) {
    setDraft({ content: '', quote, color: 'amber', editingId: null })
    setPanel('notes')
  }
  function editNote(n: ReadingNote) {
    setDraft({ content: n.content, quote: n.quote, color: n.color, editingId: n.id })
    setPanel('notes')
  }
  async function saveNote() {
    if (!user || !book || !draft || (!draft.content.trim() && !draft.quote)) return
    setBusy(true)
    setError(null)
    const res = draft.editingId
      ? await supabase.from('reading_notes').update({ content: draft.content.trim(), quote: draft.quote, color: draft.color }).eq('id', draft.editingId).select('*').single()
      : await supabase.from('reading_notes').insert({ user_id: user.id, book_id: book.id, page_number: page, quote: draft.quote, content: draft.content.trim(), color: draft.color }).select('*').single()
    setBusy(false)
    if (res.error) { setError(res.error.message); return }
    const saved = res.data as ReadingNote
    setNotes((list) => {
      const next = draft.editingId ? list.map((n) => (n.id === saved.id ? saved : n)) : [...list, saved]
      return next.sort((a, b) => a.page_number - b.page_number || a.created_at.localeCompare(b.created_at))
    })
    setDraft(null)
    setSelection('')
  }
  async function deleteNote(n: ReadingNote) {
    if (!window.confirm(t('reader.deleteNoteConfirm'))) return
    const { error } = await supabase.from('reading_notes').delete().eq('id', n.id)
    if (error) { setError(error.message); return }
    setNotes((list) => list.filter((x) => x.id !== n.id))
  }
  async function toggleBookmark() {
    if (!user || !book) return
    const existing = bookmarks.find((b) => b.page_number === page)
    if (existing) {
      const { error } = await supabase.from('bookmarks').delete().eq('id', existing.id)
      if (error) { setError(error.message); return }
      setBookmarks((list) => list.filter((b) => b.id !== existing.id))
    } else {
      const { data, error } = await supabase
        .from('bookmarks')
        .insert({ user_id: user.id, book_id: book.id, page_number: page, label: row?.heading ?? null })
        .select('*')
        .single()
      if (error) { setError(error.message); return }
      setBookmarks((list) => [...list, data as Bookmark].sort((a, b) => a.page_number - b.page_number))
    }
  }
  async function markRead() {
    if (!user || !book) return
    setBusy(true)
    const shelf = shelfRef.current
    const res = shelf
      ? await supabase.from('bookshelf_items').update({ status: 'read' }).eq('id', shelf.id).select('*').single()
      : await supabase.from('bookshelf_items').insert({ user_id: user.id, book_id: book.id, status: 'read' }).select('*').single()
    if (res.data) shelfRef.current = res.data as BookshelfItem
    await saveProgress(total)
    setBusy(false)
    if (res.error) { setError(res.error.message); return }
    setMarkedRead(true)
  }

  // ---- render -------------------------------------------------------------
  if (book === undefined) return <div className="flex min-h-screen items-center justify-center"><Spinner /></div>
  if (book === null || total === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold">{book ? t('reader.noText') : t('book.notFound')}</h1>
        <Link to={book ? `/books/${book.id}` : '/search'} className="btn-secondary">{book ? t('reader.back') : t('book.backToSearch')}</Link>
      </div>
    )
  }

  const th = THEME[prefs.theme]
  const paragraphs = row ? row.content.split('\n\n') : []
  const bookmarked = bookmarks.some((b) => b.page_number === page)
  const pageNotes = notes.filter((n) => n.page_number === page)
  const marks: Mark[] = pageNotes
    .filter((n) => n.quote)
    .flatMap((n) => n.quote!.split(/\n+/).map((seg) => seg.trim()).filter((seg) => seg.length >= 3).map((segment) => ({ segment, color: n.color, id: n.id })))
  const openNote = (id: string) => { setFocusNote(id); setPanel('notes') }
  const pct = Math.round((page / total) * 100)
  const iconBtn = `rounded-lg p-2 transition hover:bg-black/5 ${prefs.theme === 'dark' ? 'hover:bg-white/10' : ''}`
  const navBtn = `rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${th.btn}`

  return (
    <div className={`min-h-screen ${th.page}`}>
      <header className={`fixed inset-x-0 top-0 z-20 border-b backdrop-blur ${th.bar}`}>
        <div className="mx-auto flex max-w-3xl items-center gap-1 px-2 py-2 sm:px-4">
          <Link to={`/books/${book.id}`} className={iconBtn} title={t('reader.back')} aria-label={t('reader.back')}>
            <Svg d="M15 18l-6-6 6-6" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{book.title}</div>
            <div className={`truncate text-xs ${th.muted}`}>{book.author}</div>
          </div>
          <button type="button" onClick={toggleBookmark} className={`${iconBtn} ${bookmarked ? 'text-amber-600' : ''}`} title={bookmarked ? t('reader.bookmarkRemove') : t('reader.bookmarkAdd')} aria-pressed={bookmarked}>
            <Svg d="M6 3h12v18l-6-4-6 4z" fill={bookmarked} />
          </button>
          <button type="button" onClick={() => setPanel(panel === 'contents' ? null : 'contents')} className={iconBtn} title={t('reader.contents')}>
            <Svg d="M4 6h16M4 12h16M4 18h10" />
          </button>
          <button type="button" onClick={() => setPanel(panel === 'notes' ? null : 'notes')} className={`${iconBtn} relative`} title={t('reader.notes')}>
            <Svg d="M4 4h16v12H8l-4 4z" />
            {notes.length > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-amber-600 px-1.5 text-[10px] font-bold text-white">{notes.length}</span>}
          </button>
          <button type="button" onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className={`${iconBtn} text-sm font-semibold`} title={t('reader.settings')}>
            Aa
          </button>
        </div>
      </header>

      <main
        ref={mainRef}
        className="mx-auto max-w-3xl px-5 pt-20 pb-32 sm:px-10"
        onMouseUp={captureSelection}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ fontSize: prefs.size, lineHeight: 1.75, fontFamily: 'Georgia, "Times New Roman", serif' }}
      >
        {error && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {!row && pageLoading ? (
          <Spinner />
        ) : row ? (
          <article>
            {paragraphs.map((p, i) =>
              row.heading && i === 0 && p === row.heading ? (
                <h2 key={i} className="mt-6 mb-8 text-center text-[1.3em] font-bold tracking-wide">{renderHighlighted(p, marks, openNote)}</h2>
              ) : (
                <p key={i} className={`mb-4 whitespace-pre-line ${p.includes('\n') ? 'pl-6' : 'text-justify indent-6'}`}>{renderHighlighted(p, marks, openNote)}</p>
              ),
            )}
            {pageNotes.length > 0 && (
              <div className="mt-10 space-y-2 border-t border-current/10 pt-4 text-[0.8em] leading-snug">
                {pageNotes.map((n) => (
                  <button type="button" key={n.id} onClick={() => openNote(n.id)} className={`block w-full rounded-lg border px-3 py-2 text-left text-stone-800 ${NOTE_STYLE[n.color]}`}>
                    {n.quote && <div className={`italic opacity-70 ${n.content ? 'mb-1' : ''}`}>«{n.quote}»</div>}
                    {n.content && <div>{n.content}</div>}
                  </button>
                ))}
              </div>
            )}
            {page === total && (
              <div className="mt-12 rounded-xl border border-current/15 p-6 text-center text-[0.9em]">
                <p className="font-semibold">{t('reader.finished')}</p>
                {markedRead ? (
                  <p className={`mt-2 ${th.muted}`}>{t('reader.markedRead')}</p>
                ) : (
                  <button type="button" onClick={markRead} disabled={busy} className="btn-primary mt-3">{t('reader.markRead')}</button>
                )}
                <div className="mt-3"><Link to={`/books/${book.id}`} className="underline">{t('reader.back')}</Link></div>
              </div>
            )}
          </article>
        ) : (
          <p className={th.muted}>{t('reader.pageMissing')}</p>
        )}
      </main>

      {selection && !draft && (
        <div className="fixed inset-x-0 bottom-20 z-20 flex justify-center px-4">
          <button type="button" className="btn-primary shadow-lg" onClick={() => startNote(selection)}>
            <Svg d="M12 5v14M5 12h14" /> {t('reader.noteFromSelection')}
          </button>
        </div>
      )}

      <footer className={`fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur ${th.bar}`}>
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-3 py-2 sm:px-4">
          <button type="button" className={navBtn} disabled={page <= 1} onClick={() => go(page - 1)}>‹ {t('reader.prev')}</button>
          <div className="min-w-0 flex-1">
            <input
              type="range"
              min={1}
              max={total}
              value={page}
              onChange={(e) => go(Number(e.target.value))}
              className="w-full accent-amber-700"
              aria-label={t('reader.pageOf', { n: page, total })}
            />
            <div className={`flex items-center justify-center gap-2 text-xs ${th.muted}`}>
              <span>{t('reader.pageOf', { n: page, total })}</span>
              <span>·</span>
              <span>{pct}%</span>
            </div>
          </div>
          <button type="button" className={navBtn} disabled={page >= total} onClick={() => go(page + 1)}>{t('reader.next')} ›</button>
        </div>
      </footer>

      {panel && (
        <div className="fixed inset-0 z-30 flex" onClick={() => setPanel(null)}>
          <div className="hidden flex-1 bg-black/30 sm:block" />
          <aside
            className={`flex h-full w-full flex-col border-l shadow-xl sm:max-w-md ${th.panel}`}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={t(`reader.${panel}`)}
          >
            <div className="flex items-center justify-between border-b border-current/10 px-4 py-3">
              <h2 className="font-semibold">{t(`reader.${panel}`)}</h2>
              <button type="button" className={iconBtn} onClick={() => setPanel(null)} aria-label={t('common.close')}><Svg d="M6 6l12 12M18 6L6 18" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 text-sm">
              {panel === 'contents' && (
                <div className="space-y-6">
                  <section>
                    {headings.length === 0 ? (
                      <p className={th.muted}>{t('reader.noContents')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {headings.map((h) => (
                          <li key={h.page_number}>
                            <button
                              type="button"
                              onClick={() => { go(h.page_number); setPanel(null) }}
                              className={`flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-black/5 ${h.page_number <= page && (headings.find((x) => x.page_number > page)?.page_number ?? Infinity) > page && page >= h.page_number ? '' : ''}`}
                            >
                              <span className="line-clamp-2">{h.heading}</span>
                              <span className={`shrink-0 text-xs ${th.muted}`}>{t('reader.page', { n: h.page_number })}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section>
                    <h3 className={`mb-2 text-xs font-semibold tracking-wide uppercase ${th.muted}`}>{t('reader.bookmarks')}</h3>
                    {bookmarks.length === 0 ? (
                      <p className={th.muted}>{t('reader.noBookmarks')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {bookmarks.map((b) => (
                          <li key={b.id} className="flex items-center gap-2">
                            <button type="button" onClick={() => { go(b.page_number); setPanel(null) }} className="flex flex-1 items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-black/5">
                              <span className="truncate">{b.label ?? t('reader.page', { n: b.page_number })}</span>
                              <span className={`shrink-0 text-xs ${th.muted}`}>{t('reader.page', { n: b.page_number })}</span>
                            </button>
                            <button
                              type="button"
                              className={iconBtn}
                              aria-label={t('reader.bookmarkRemove')}
                              onClick={async () => {
                                const { error } = await supabase.from('bookmarks').delete().eq('id', b.id)
                                if (!error) setBookmarks((list) => list.filter((x) => x.id !== b.id))
                              }}
                            >
                              <Svg d="M6 6l12 12M18 6L6 18" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {panel === 'notes' && (
                <div className="space-y-4">
                  {draft ? (
                    <form
                      className="space-y-3 rounded-xl border border-current/15 p-3"
                      onSubmit={(e) => { e.preventDefault(); void saveNote() }}
                    >
                      <div className={`text-xs ${th.muted}`}>{t('reader.page', { n: draft.editingId ? notes.find((n) => n.id === draft.editingId)?.page_number ?? page : page })}</div>
                      {draft.quote ? (
                        <div className="flex items-start gap-2 rounded-lg bg-black/5 px-3 py-2 text-xs italic">
                          <span className="flex-1">«{draft.quote}»</span>
                          <button type="button" className="opacity-60 hover:opacity-100" onClick={() => setDraft({ ...draft, quote: null })} aria-label={t('common.remove')}>×</button>
                        </div>
                      ) : selection ? (
                        <button type="button" className="text-xs underline" onClick={() => setDraft({ ...draft, quote: selection })}>{t('reader.noteFromSelection')}</button>
                      ) : null}
                      <textarea
                        className="input text-stone-900"
                        rows={4}
                        autoFocus
                        maxLength={5000}
                        placeholder={draft.quote ? t('reader.noteOptional') : t('reader.notePlaceholder')}
                        value={draft.content}
                        onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                      />
                      <div className="flex items-center gap-2">
                        <span className={`text-xs ${th.muted}`}>{t('reader.color')}</span>
                        {NOTE_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setDraft({ ...draft, color: c })}
                            className={`h-6 w-6 rounded-full ${DOT[c]} ${draft.color === c ? 'ring-2 ring-offset-1 ring-stone-500' : ''}`}
                            aria-label={c}
                            aria-pressed={draft.color === c}
                          />
                        ))}
                        <div className="ml-auto flex gap-2">
                          <button type="button" className={navBtn} onClick={() => setDraft(null)}>{t('common.cancel')}</button>
                          <button type="submit" className="btn-primary" disabled={busy || (!draft.content.trim() && !draft.quote)}>{draft.quote && !draft.content.trim() ? t('reader.saveHighlight') : t('reader.saveNote')}</button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="btn-primary w-full" onClick={() => startNote(selection || null)}>
                      <Svg d="M12 5v14M5 12h14" /> {t('reader.addNote')}
                    </button>
                  )}
                  {notes.length === 0 && !draft ? (
                    <p className={th.muted}>{t('reader.noNotes')}</p>
                  ) : (
                    <ul className="space-y-2">
                      {notes.map((n) => (
                        <li key={n.id} id={`note-${n.id}`} className={`rounded-xl border p-3 text-stone-800 ${NOTE_STYLE[n.color]} ${focusNote === n.id ? 'ring-2 ring-amber-500' : ''}`}>
                          <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                            <button type="button" className="font-semibold text-amber-800 hover:underline" onClick={() => { go(n.page_number); setPanel(null) }}>
                              {t('reader.page', { n: n.page_number })}
                            </button>
                            <div className="flex gap-1">
                              <button type="button" className="rounded px-1.5 py-0.5 hover:bg-black/5" onClick={() => editNote(n)}>{t('common.edit')}</button>
                              <button type="button" className="rounded px-1.5 py-0.5 text-red-700 hover:bg-black/5" onClick={() => deleteNote(n)}>{t('common.delete')}</button>
                            </div>
                          </div>
                          {n.quote && <p className="mt-1 text-xs italic text-stone-600">«{n.quote}»</p>}
                          {n.content && <p className="mt-1 whitespace-pre-line">{n.content}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {panel === 'settings' && (
                <div className="space-y-6">
                  <section>
                    <h3 className={`mb-2 text-xs font-semibold tracking-wide uppercase ${th.muted}`}>{t('reader.fontSize')}</h3>
                    <div className="flex items-center gap-3">
                      <button type="button" className={navBtn} disabled={prefs.size <= SIZES[0]} onClick={() => setPrefs((p) => ({ ...p, size: SIZES[Math.max(0, SIZES.indexOf(p.size) - 1)] }))}>A−</button>
                      <span className="w-12 text-center font-semibold" style={{ fontSize: prefs.size }}>Aa</span>
                      <button type="button" className={navBtn} disabled={prefs.size >= SIZES[SIZES.length - 1]} onClick={() => setPrefs((p) => ({ ...p, size: SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(p.size) + 1)] }))}>A+</button>
                    </div>
                  </section>
                  <section>
                    <h3 className={`mb-2 text-xs font-semibold tracking-wide uppercase ${th.muted}`}>{t('reader.theme')}</h3>
                    <div className="grid grid-cols-3 gap-2">
                      {THEMES.map((th2) => (
                        <button
                          key={th2}
                          type="button"
                          onClick={() => setPrefs((p) => ({ ...p, theme: th2 }))}
                          className={`rounded-xl border px-3 py-3 text-center text-sm ${THEME[th2].page} ${prefs.theme === th2 ? 'ring-2 ring-amber-600' : 'border-current/20'}`}
                          aria-pressed={prefs.theme === th2}
                        >
                          {t(`reader.theme.${th2}`)}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

interface Mark { segment: string; color: NoteColor; id: string }

/** Wraps every quoted passage of the page in a coloured <mark>, like a highlighter in a paper book. */
function renderHighlighted(text: string, marks: Mark[], onClick: (id: string) => void) {
  if (marks.length === 0) return text
  const hits: { start: number; end: number; color: NoteColor; id: string }[] = []
  for (const m of marks) {
    const start = text.indexOf(m.segment)
    if (start >= 0) hits.push({ start, end: start + m.segment.length, color: m.color, id: m.id })
  }
  if (hits.length === 0) return text
  hits.sort((a, b) => a.start - b.start)
  const nodes: (string | JSX.Element)[] = []
  let pos = 0
  for (const h of hits) {
    if (h.start < pos) continue   // overlapping quotes: the first one wins
    if (h.start > pos) nodes.push(text.slice(pos, h.start))
    nodes.push(
      <mark
        key={`${h.id}-${h.start}`}
        style={{ backgroundColor: MARK[h.color], color: 'inherit' }}
        className="cursor-pointer rounded-sm px-0.5"
        onClick={() => onClick(h.id)}
      >
        {text.slice(h.start, h.end)}
      </mark>,
    )
    pos = h.end
  }
  if (pos < text.length) nodes.push(text.slice(pos))
  return nodes
}

function Svg({ d, fill = false }: { d: string; fill?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
